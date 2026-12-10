import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomBytes } from 'crypto';

import { PrismaService } from '../../database/prisma.service';
import { InventoryService } from '../inventory/inventory.service';
import { userSummarySelect } from '../../common/selects';
import {
  ORDER_PAYMENT_REFERENCE,
  ORDER_STATUSES_CREATING_PAYMENT,
  ORDER_STATUSES_MOVING_STOCK,
  OrderStatus,
} from '../../common/domain';
import { CreateOrderDto, CreateOrderItemDto } from './dto/create-order.dto';
import { UpdateOrderDto } from './dto/update-order.dto';

type Tx = Prisma.TransactionClient;

const orderInclude = {
  partner: true,
  user: { select: userSummarySelect },
  items: { include: { product: true } },
} satisfies Prisma.OrderInclude;

type OrderWithItems = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

export interface OrderFilters {
  type?: string;
  status?: string;
}

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryService: InventoryService
  ) {}

  async create(dto: CreateOrderDto, companyId: string, userId: string) {
    const { items, warehouseId, ...data } = dto;
    const number = dto.number || this.generateNumber();

    return this.prisma.$transaction(async (tx) => {
      await this.assertReferencesBelongToCompany(
        tx,
        companyId,
        dto.partnerId,
        items
      );
      await this.assertNumberFree(tx, companyId, number);

      const order = await tx.order.create({
        data: {
          ...data,
          number,
          total: dto.total ?? 0,
          discount: dto.discount ?? 0,
          tax: dto.tax ?? 0,
          orderDate: dto.orderDate ? new Date(dto.orderDate) : new Date(),
          validUntil: dto.validUntil ? new Date(dto.validUntil) : null,
          companyId,
          userId,
          items: { create: items.map(toItemData) },
        },
        include: orderInclude,
      });

      await this.applyStatusEffects(tx, order, companyId, warehouseId);
      return order;
    });
  }

  async findAll(companyId: string, filters: OrderFilters = {}) {
    return this.prisma.order.findMany({
      where: {
        companyId,
        deletedAt: null,
        ...(filters.type && { type: filters.type }),
        ...(filters.status && { status: filters.status }),
      },
      include: orderInclude,
      orderBy: { createdAt: 'desc' },
    });
  }

  async findById(id: string, companyId: string, tx: Tx = this.prisma) {
    const order = await tx.order.findFirst({
      where: { id, companyId, deletedAt: null },
      include: orderInclude,
    });
    if (!order) throw new NotFoundException('Pedido não encontrado');
    return order;
  }

  async update(id: string, dto: UpdateOrderDto, companyId: string) {
    const { items, warehouseId, ...data } = dto;

    return this.prisma.$transaction(async (tx) => {
      const existing = await this.findById(id, companyId, tx);

      if (items && (await this.hasStockMoves(tx, id))) {
        throw new BadRequestException(
          'Os itens não podem ser alterados depois que o estoque foi movimentado. Cancele o pedido e crie outro.'
        );
      }
      await this.assertReferencesBelongToCompany(
        tx,
        companyId,
        dto.partnerId,
        items
      );
      if (dto.number && dto.number !== existing.number)
        await this.assertNumberFree(tx, companyId, dto.number);

      if (items) await tx.orderItem.deleteMany({ where: { orderId: id } });

      const updated = await tx.order.update({
        where: { id },
        data: {
          ...data,
          ...(dto.orderDate && { orderDate: new Date(dto.orderDate) }),
          ...(dto.validUntil && { validUntil: new Date(dto.validUntil) }),
          ...(items && { items: { create: items.map(toItemData) } }),
        },
        include: orderInclude,
      });

      if (updated.status !== existing.status) {
        await this.applyStatusEffects(tx, updated, companyId, warehouseId);
      }
      return updated;
    });
  }

  /** Soft delete. Stock and open payments are reverted exactly as on cancellation. */
  async remove(id: string, companyId: string) {
    return this.prisma.$transaction(async (tx) => {
      const order = await this.findById(id, companyId, tx);
      await this.revertOrderEffects(tx, order, companyId);
      await tx.order.update({ where: { id }, data: { deletedAt: new Date() } });
      return { id };
    });
  }

  /**
   * Side effects of an order's status. Each effect is idempotent: it checks whether
   * it already happened for this order, so moving back and forth between statuses
   * never moves stock or creates a payment twice.
   */
  private async applyStatusEffects(
    tx: Tx,
    order: OrderWithItems,
    companyId: string,
    warehouseId?: string
  ) {
    const status = order.status as OrderStatus;

    if (status === 'CANCELLED') {
      await this.revertOrderEffects(tx, order, companyId);
      return;
    }

    const stockStatuses =
      ORDER_STATUSES_MOVING_STOCK[order.type as 'SALE' | 'PURCHASE'];
    if (
      stockStatuses?.includes(status) &&
      !(await this.hasStockMoves(tx, order.id))
    ) {
      const targetWarehouseId =
        warehouseId ?? (await this.getDefaultWarehouseId(tx, companyId));
      for (const item of order.items) {
        await this.inventoryService.applyStockMove(
          tx,
          {
            productId: item.productId,
            warehouseId: targetWarehouseId,
            type: order.type === 'SALE' ? 'OUT' : 'IN',
            quantity: item.quantity,
            unitCost: order.type === 'PURCHASE' ? item.unitPrice : undefined,
            reason: `${order.type === 'SALE' ? 'Venda' : 'Compra'} - Pedido ${order.number}`,
            reference: ORDER_PAYMENT_REFERENCE,
            referenceId: order.id,
          },
          companyId
        );
      }
    }

    const isSaleOrPurchase = order.type === 'SALE' || order.type === 'PURCHASE';
    if (isSaleOrPurchase && ORDER_STATUSES_CREATING_PAYMENT.includes(status)) {
      const existing = await this.findOrderPayment(tx, order.id, companyId);
      if (!existing) {
        await tx.payment.create({
          data: {
            type: order.type === 'SALE' ? 'INBOUND' : 'OUTBOUND',
            method: 'PEDIDO',
            amount: order.total,
            description: `Pedido ${order.number} - ${order.type === 'SALE' ? 'Venda' : 'Compra'}`,
            reference: ORDER_PAYMENT_REFERENCE,
            referenceId: order.id,
            dueDate: new Date(),
            paidAt: null,
            companyId,
            partnerId: order.partnerId,
            userId: order.userId,
          },
        });
      }
    }
  }

  /** Returns stock moved by the order and drops its open payment. A settled payment blocks the operation. */
  private async revertOrderEffects(
    tx: Tx,
    order: OrderWithItems,
    companyId: string
  ) {
    const payment = await this.findOrderPayment(tx, order.id, companyId);
    if (payment?.paidAt) {
      throw new BadRequestException(
        'Este pedido já tem pagamento quitado. Estorne o pagamento no Financeiro antes de cancelar ou excluir o pedido.'
      );
    }
    if (payment) await tx.payment.delete({ where: { id: payment.id } });

    const moves = await tx.stockMove.findMany({
      where: { reference: ORDER_PAYMENT_REFERENCE, referenceId: order.id },
    });
    for (const move of moves) {
      await this.inventoryService.applyStockMove(
        tx,
        {
          productId: move.productId,
          warehouseId: move.warehouseId,
          type: move.type === 'OUT' ? 'IN' : 'OUT',
          quantity: move.quantity,
          batch: move.batch ?? undefined,
          serial: move.serial ?? undefined,
          reason: `Estorno - Pedido ${order.number}`,
          reference: 'ORDER_REVERSAL',
          referenceId: order.id,
        },
        companyId
      );
    }
    // Reversed moves no longer count as "stock already moved" for this order.
    await tx.stockMove.updateMany({
      where: { reference: ORDER_PAYMENT_REFERENCE, referenceId: order.id },
      data: { reference: 'ORDER_REVERTED' },
    });
  }

  private hasStockMoves(tx: Tx, orderId: string) {
    return tx.stockMove
      .count({
        where: { reference: ORDER_PAYMENT_REFERENCE, referenceId: orderId },
      })
      .then((n) => n > 0);
  }

  private findOrderPayment(tx: Tx, orderId: string, companyId: string) {
    return tx.payment.findFirst({
      where: {
        companyId,
        reference: ORDER_PAYMENT_REFERENCE,
        referenceId: orderId,
      },
    });
  }

  private async getDefaultWarehouseId(tx: Tx, companyId: string) {
    const warehouse =
      (await tx.warehouse.findFirst({
        where: { companyId, code: 'MAIN', isActive: true, deletedAt: null },
      })) ??
      (await tx.warehouse.findFirst({
        where: { companyId, isActive: true, deletedAt: null },
        orderBy: { createdAt: 'asc' },
      }));
    if (!warehouse)
      throw new BadRequestException(
        'Nenhum depósito ativo cadastrado para a empresa'
      );
    return warehouse.id;
  }

  private async assertReferencesBelongToCompany(
    tx: Tx,
    companyId: string,
    partnerId?: string,
    items?: CreateOrderItemDto[]
  ) {
    if (partnerId) {
      const partner = await tx.partner.findFirst({
        where: { id: partnerId, companyId, deletedAt: null },
        select: { id: true },
      });
      if (!partner) throw new NotFoundException('Parceiro não encontrado');
    }
    if (items?.length) {
      const productIds = [...new Set(items.map((i) => i.productId))];
      const found = await tx.product.count({
        where: { id: { in: productIds }, companyId, deletedAt: null },
      });
      if (found !== productIds.length)
        throw new NotFoundException('Produto não encontrado');
    }
  }

  private async assertNumberFree(tx: Tx, companyId: string, number: string) {
    const taken = await tx.order.findUnique({
      where: { companyId_number: { companyId, number } },
      select: { id: true },
    });
    if (taken)
      throw new ConflictException(`Já existe um pedido com o número ${number}`);
  }

  private generateNumber() {
    return `PED-${Date.now().toString().slice(-6)}${randomBytes(2).toString('hex').toUpperCase()}`;
  }
}

function toItemData(item: CreateOrderItemDto) {
  return {
    productId: item.productId,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    discount: item.discount ?? 0,
    tax: item.tax ?? 0,
    total: item.total,
    notes: item.notes,
  };
}
