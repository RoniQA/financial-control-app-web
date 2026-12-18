import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { userSummarySelect } from '../../common/selects';
import {
  Area,
  hasLevel,
  Permissions,
} from '../../common/permissions/permissions';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async getSalesReport(companyId: string, startDate?: Date, endDate?: Date) {
    const where: any = {
      companyId,
      type: 'SALE',
      deletedAt: null,
      status: { not: 'CANCELLED' },
    };

    if (startDate || endDate) {
      where.createdAt = {
        ...(startDate && { gte: startDate }),
        ...(endDate && { lte: endDate }),
      };
    }

    const result = await this.prisma.order.findMany({
      where,
      select: {
        id: true,
        number: true,
        type: true,
        total: true,
        createdAt: true,
        partner: {
          select: {
            name: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return result;
  }

  async getInventoryReport(companyId: string) {
    return this.prisma.stock.findMany({
      where: {
        product: {
          companyId,
          deletedAt: null,
        },
      },
      include: {
        product: true,
        warehouse: true,
      },
      orderBy: {
        product: {
          name: 'asc',
        },
      },
    });
  }

  async getPurchaseReport(companyId: string, startDate?: Date, endDate?: Date) {
    const where: any = {
      companyId,
      type: 'PURCHASE',
      deletedAt: null,
      status: { not: 'CANCELLED' },
    };

    if (startDate || endDate) {
      where.createdAt = {
        ...(startDate && { gte: startDate }),
        ...(endDate && { lte: endDate }),
      };
    }

    const result = await this.prisma.order.findMany({
      where,
      select: {
        id: true,
        number: true,
        type: true,
        total: true,
        createdAt: true,
        partner: {
          select: {
            name: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    return result;
  }

  async getFinancialReport(
    companyId: string,
    startDate?: Date,
    endDate?: Date
  ) {
    const where: any = {
      companyId,
    };

    if (startDate || endDate) {
      where.createdAt = {
        ...(startDate && { gte: startDate }),
        ...(endDate && { lte: endDate }),
      };
    }

    return this.prisma.payment.groupBy({
      by: ['type', 'method'],
      where,
      _sum: {
        amount: true,
      },
      _count: {
        id: true,
      },
    });
  }

  /**
   * Only the sections the profile can see are queried and returned; a section
   * without permission is absent from the response (not zero).
   */
  async getDashboardData(companyId: string, perms: Permissions) {
    const can = (area: Area) => hasLevel(perms, area, 'view');
    const canProducts = can('produtos') || can('estoque');
    const where = { companyId, deletedAt: null };
    const none = Promise.resolve(undefined);

    const [
      totalProducts,
      totalPartners,
      totalOrders,
      totalInvoices,
      recentOrders,
      lowStockProducts,
    ] = await Promise.all([
      canProducts ? this.prisma.product.count({ where }) : none,
      can('parceiros') ? this.prisma.partner.count({ where }) : none,
      can('pedidos') ? this.prisma.order.count({ where }) : none,
      can('financeiro') ? this.prisma.invoice.count({ where }) : none,
      can('pedidos')
        ? this.prisma.order.findMany({
            where,
            include: {
              partner: true,
              user: { select: userSummarySelect },
            },
            orderBy: { createdAt: 'desc' },
            take: 5,
          })
        : none,
      canProducts
        ? this.prisma.stock.findMany({
            where: {
              product: {
                companyId,
                deletedAt: null,
              },
              quantity: {
                lte: 10, // Low stock threshold
              },
            },
            include: {
              product: true,
              warehouse: true,
            },
            take: 10,
          })
        : none,
    ]);

    const totals: Record<string, number> = {};
    if (totalProducts !== undefined) totals.products = totalProducts;
    if (totalPartners !== undefined) totals.partners = totalPartners;
    if (totalOrders !== undefined) totals.orders = totalOrders;
    if (totalInvoices !== undefined) totals.invoices = totalInvoices;

    return {
      totals,
      ...(recentOrders !== undefined && { recentOrders }),
      ...(lowStockProducts !== undefined && { lowStockProducts }),
    };
  }
}
