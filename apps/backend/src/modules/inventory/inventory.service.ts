import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { CreateStockMoveDto } from './dto/create-stock-move.dto';

type Tx = Prisma.TransactionClient;

export class InsufficientStockException extends BadRequestException {
  constructor(productName: string, available: number, requested: number) {
    super(
      `Estoque insuficiente para "${productName}": disponível ${available}, solicitado ${requested}`
    );
  }
}

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  /** Records a stock move and updates the balance atomically. */
  async createStockMove(dto: CreateStockMoveDto, companyId: string) {
    return this.prisma.$transaction((tx) =>
      this.applyStockMove(tx, dto, companyId)
    );
  }

  /**
   * Applies a stock move inside an existing transaction, so callers (e.g. orders)
   * can roll back the whole operation when any item fails.
   *
   * - IN adds, OUT subtracts and is rejected when the balance is insufficient,
   *   ADJUSTMENT sets the absolute balance.
   * - Product and warehouse must belong to the caller's company.
   */
  async applyStockMove(tx: Tx, dto: CreateStockMoveDto, companyId: string) {
    const [product, warehouse] = await Promise.all([
      tx.product.findFirst({
        where: { id: dto.productId, companyId, deletedAt: null },
        select: { id: true, name: true },
      }),
      tx.warehouse.findFirst({
        where: { id: dto.warehouseId, companyId, deletedAt: null },
        select: { id: true },
      }),
    ]);
    if (!product) throw new NotFoundException('Produto não encontrado');
    if (!warehouse) throw new NotFoundException('Depósito não encontrado');

    const stockKey = {
      productId: dto.productId,
      warehouseId: dto.warehouseId,
      batch: dto.batch ?? null,
      serial: dto.serial ?? null,
    };
    const stock = await tx.stock.findFirst({ where: stockKey });

    if (dto.type === 'OUT') {
      // Conditional decrement: the balance check and the update are a single statement,
      // so two concurrent sales cannot both take the last units.
      const updated = stock
        ? await tx.stock.updateMany({
            where: { id: stock.id, quantity: { gte: dto.quantity } },
            data: { quantity: { decrement: dto.quantity } },
          })
        : { count: 0 };
      if (updated.count === 0) {
        throw new InsufficientStockException(
          product.name,
          stock?.quantity ?? 0,
          dto.quantity
        );
      }
    } else if (stock) {
      await tx.stock.update({
        where: { id: stock.id },
        data: {
          quantity:
            dto.type === 'ADJUSTMENT'
              ? dto.quantity
              : { increment: dto.quantity },
        },
      });
    } else {
      await tx.stock.create({ data: { ...stockKey, quantity: dto.quantity } });
    }

    return tx.stockMove.create({
      data: {
        ...dto,
        totalCost:
          dto.totalCost ??
          (dto.unitCost !== undefined
            ? dto.unitCost * dto.quantity
            : undefined),
      },
      include: { product: true, warehouse: true },
    });
  }

  async getStockMoves(
    companyId: string,
    productId?: string,
    warehouseId?: string
  ) {
    return this.prisma.stockMove.findMany({
      where: {
        product: { companyId },
        ...(productId && { productId }),
        ...(warehouseId && { warehouseId }),
      },
      include: { product: true, warehouse: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getStockSummary(companyId: string) {
    return this.prisma.stock.findMany({
      where: { product: { companyId, deletedAt: null } },
      include: {
        product: { select: { id: true, sku: true, name: true, unit: true } },
        warehouse: { select: { id: true, name: true, code: true } },
      },
      orderBy: { product: { name: 'asc' } },
    });
  }
}
