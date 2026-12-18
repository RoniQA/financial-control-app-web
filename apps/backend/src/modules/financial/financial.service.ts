import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { userSummarySelect } from '../../common/selects';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { UpdatePaymentDto } from './dto/update-payment.dto';
import { ApproveNotificationDto } from './dto/approve-notification.dto';

const paymentInclude = {
  partner: true,
  user: { select: userSummarySelect },
  invoice: true,
  bankAccount: true,
} satisfies Prisma.PaymentInclude;

export interface PaymentFilters {
  type?: string;
  method?: string;
  status?: 'PAID' | 'OPEN';
  search?: string;
}

@Injectable()
export class FinancialService {
  constructor(private readonly prisma: PrismaService) {}

  async createPayment(
    dto: CreatePaymentDto,
    companyId: string,
    userId: string
  ) {
    await this.assertReferencesBelongToCompany(companyId, dto);
    return this.prisma.payment.create({
      data: {
        ...this.toPaymentData(dto),
        companyId,
        userId,
      } as Prisma.PaymentUncheckedCreateInput,
      include: paymentInclude,
    });
  }

  async findAllPayments(companyId: string, filters: PaymentFilters = {}) {
    return this.prisma.payment.findMany({
      where: {
        companyId,
        ...(filters.type && { type: filters.type }),
        ...(filters.method && { method: filters.method }),
        ...(filters.status === 'PAID' && { paidAt: { not: null } }),
        ...(filters.status === 'OPEN' && { paidAt: null }),
        ...(filters.search && {
          description: { contains: filters.search, mode: 'insensitive' },
        }),
      },
      include: paymentInclude,
      orderBy: { createdAt: 'desc' },
    });
  }

  async findPaymentById(id: string, companyId: string) {
    const payment = await this.prisma.payment.findFirst({
      where: { id, companyId },
      include: paymentInclude,
    });
    if (!payment) throw new NotFoundException('Pagamento não encontrado');
    return payment;
  }

  async updatePayment(id: string, dto: UpdatePaymentDto, companyId: string) {
    await this.findPaymentById(id, companyId);
    await this.assertReferencesBelongToCompany(companyId, dto);
    return this.prisma.payment.update({
      where: { id },
      data: this.toPaymentData(dto),
      include: paymentInclude,
    });
  }

  async removePayment(id: string, companyId: string) {
    await this.findPaymentById(id, companyId);
    await this.prisma.payment.delete({ where: { id } });
    return { id };
  }

  async getCashFlow(companyId: string, startDate?: Date, endDate?: Date) {
    return this.prisma.payment.groupBy({
      by: ['type', 'method'],
      where: { companyId, ...dateRange(startDate, endDate) },
      _sum: { amount: true },
      _count: { id: true },
    });
  }

  async getFinancialNotifications(companyId: string) {
    return this.prisma.financialNotification.findMany({
      where: { companyId, status: 'PENDING' },
      include: {
        order: {
          include: { partner: true, user: { select: userSummarySelect } },
        },
        partner: true,
        user: { select: userSummarySelect },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async approveFinancialNotification(
    notificationId: string,
    companyId: string,
    dto: ApproveNotificationDto = {}
  ) {
    return this.prisma.$transaction(async (tx) => {
      const notification = await tx.financialNotification.findFirst({
        where: { id: notificationId, companyId, status: 'PENDING' },
        include: { order: true },
      });
      if (!notification)
        throw new NotFoundException('Notificação financeira não encontrada');

      const payment = await tx.payment.create({
        data: {
          type: notification.type,
          method: dto.method ?? 'DINHEIRO',
          amount: notification.amount,
          description: notification.description,
          reference: 'ORDER',
          referenceId: notification.orderId,
          companyId,
          partnerId: notification.partnerId,
          userId: notification.userId,
          paidAt: dto.paidAt ? new Date(dto.paidAt) : new Date(),
        },
      });
      await tx.financialNotification.update({
        where: { id: notificationId },
        data: { status: 'APPROVED' },
      });
      return payment;
    });
  }

  async rejectFinancialNotification(notificationId: string, companyId: string) {
    const notification = await this.prisma.financialNotification.findFirst({
      where: { id: notificationId, companyId, status: 'PENDING' },
    });
    if (!notification)
      throw new NotFoundException('Notificação financeira não encontrada');

    return this.prisma.financialNotification.update({
      where: { id: notificationId },
      data: { status: 'REJECTED' },
    });
  }

  /** Balance counts only settled payments; open ones are reported separately. */
  async getCompanyBalance(companyId: string) {
    const sum = (type: string, paid: boolean) =>
      this.prisma.payment
        .aggregate({
          where: { companyId, type, paidAt: paid ? { not: null } : null },
          _sum: { amount: true },
        })
        .then((r) => r._sum.amount ?? 0);

    const [totalInbound, totalOutbound, openInbound, openOutbound] =
      await Promise.all([
        sum('INBOUND', true),
        sum('OUTBOUND', true),
        sum('INBOUND', false),
        sum('OUTBOUND', false),
      ]);

    return {
      totalInbound,
      totalOutbound,
      balance: totalInbound - totalOutbound,
      openInbound,
      openOutbound,
    };
  }

  private toPaymentData(dto: UpdatePaymentDto) {
    const { dueDate, paidAt, ...rest } = dto;
    return {
      ...rest,
      ...(dueDate !== undefined && {
        dueDate: dueDate ? new Date(dueDate) : null,
      }),
      // paidAt: null explicitly reopens a payment; undefined leaves it unchanged.
      ...(paidAt !== undefined && { paidAt: paidAt ? new Date(paidAt) : null }),
    };
  }

  private async assertReferencesBelongToCompany(
    companyId: string,
    dto: UpdatePaymentDto
  ) {
    const checks: Promise<void>[] = [];
    if (dto.partnerId) {
      checks.push(
        this.assertExists(
          this.prisma.partner.count({
            where: { id: dto.partnerId, companyId },
          }),
          'Parceiro'
        )
      );
    }
    if (dto.invoiceId) {
      checks.push(
        this.assertExists(
          this.prisma.invoice.count({
            where: { id: dto.invoiceId, companyId },
          }),
          'Nota fiscal'
        )
      );
    }
    if (dto.bankAccountId) {
      checks.push(
        this.assertExists(
          this.prisma.bankAccount.count({
            where: { id: dto.bankAccountId, companyId },
          }),
          'Conta bancária'
        )
      );
    }
    await Promise.all(checks);
  }

  private async assertExists(count: Promise<number>, label: string) {
    if ((await count) === 0)
      throw new NotFoundException(`${label} não encontrado(a)`);
  }
}

function dateRange(startDate?: Date, endDate?: Date) {
  if (!startDate && !endDate) return {};
  return {
    createdAt: {
      ...(startDate && { gte: startDate }),
      ...(endDate && { lte: endDate }),
    },
  };
}
