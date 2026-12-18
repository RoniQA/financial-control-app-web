import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { userSummarySelect } from '../../common/selects';
import {
  CreateInvoiceDto,
  CreateInvoiceItemDto,
} from './dto/create-invoice.dto';
import { UpdateInvoiceDto } from './dto/update-invoice.dto';

type Tx = Prisma.TransactionClient;

const invoiceInclude = {
  partner: true,
  user: { select: userSummarySelect },
  order: true,
  items: { include: { product: true } },
} satisfies Prisma.InvoiceInclude;

export interface InvoiceFilters {
  type?: string;
  status?: string;
}

@Injectable()
export class InvoicesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateInvoiceDto, companyId: string, userId: string) {
    const { items, dueDate, ...data } = dto;
    return this.prisma.$transaction(async (tx) => {
      await this.assertReferencesBelongToCompany(tx, companyId, dto);
      await this.assertNumberFree(tx, companyId, dto.number);
      return tx.invoice.create({
        data: {
          ...data,
          total: dto.total ?? 0,
          tax: dto.tax ?? 0,
          dueDate: dueDate ? new Date(dueDate) : null,
          companyId,
          userId,
          items: { create: (items ?? []).map(toItemData) },
        },
        include: invoiceInclude,
      });
    });
  }

  async findAll(companyId: string, filters: InvoiceFilters = {}) {
    return this.prisma.invoice.findMany({
      where: {
        companyId,
        deletedAt: null,
        ...(filters.type && { type: filters.type }),
        ...(filters.status && { status: filters.status }),
      },
      include: invoiceInclude,
      orderBy: { createdAt: 'desc' },
    });
  }

  async findById(id: string, companyId: string, tx: Tx = this.prisma) {
    const invoice = await tx.invoice.findFirst({
      where: { id, companyId, deletedAt: null },
      include: invoiceInclude,
    });
    if (!invoice) throw new NotFoundException('Nota fiscal não encontrada');
    return invoice;
  }

  async update(id: string, dto: UpdateInvoiceDto, companyId: string) {
    const { items, dueDate, ...data } = dto;
    return this.prisma.$transaction(async (tx) => {
      const current = await this.findById(id, companyId, tx);
      await this.assertReferencesBelongToCompany(tx, companyId, dto);
      if (dto.number && dto.number !== current.number)
        await this.assertNumberFree(tx, companyId, dto.number);

      if (items) await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });
      return tx.invoice.update({
        where: { id },
        data: {
          ...data,
          ...(dueDate && { dueDate: new Date(dueDate) }),
          ...(items && { items: { create: items.map(toItemData) } }),
        },
        include: invoiceInclude,
      });
    });
  }

  async remove(id: string, companyId: string) {
    await this.findById(id, companyId);
    await this.prisma.invoice.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    return { id };
  }

  private async assertReferencesBelongToCompany(
    tx: Tx,
    companyId: string,
    dto: UpdateInvoiceDto
  ) {
    if (
      dto.partnerId &&
      !(await tx.partner.count({ where: { id: dto.partnerId, companyId } }))
    ) {
      throw new NotFoundException('Parceiro não encontrado');
    }
    if (
      dto.orderId &&
      !(await tx.order.count({ where: { id: dto.orderId, companyId } }))
    ) {
      throw new NotFoundException('Pedido não encontrado');
    }
    if (dto.items?.length) {
      const ids = [...new Set(dto.items.map((i) => i.productId))];
      if (
        (await tx.product.count({ where: { id: { in: ids }, companyId } })) !==
        ids.length
      ) {
        throw new NotFoundException('Produto não encontrado');
      }
    }
  }

  private async assertNumberFree(tx: Tx, companyId: string, number: string) {
    const taken = await tx.invoice.findUnique({
      where: { companyId_number: { companyId, number } },
      select: { id: true },
    });
    if (taken)
      throw new ConflictException(`Já existe uma nota com o número ${number}`);
  }
}

function toItemData(item: CreateInvoiceItemDto) {
  return { ...item, discount: item.discount ?? 0, tax: item.tax ?? 0 };
}
