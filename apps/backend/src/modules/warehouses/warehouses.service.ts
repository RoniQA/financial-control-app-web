import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class WarehousesService {
  constructor(private readonly prisma: PrismaService) {}

  /** The MAIN warehouse created at registration, or the oldest active one. */
  async getDefaultWarehouse(companyId: string) {
    const warehouse =
      (await this.prisma.warehouse.findFirst({
        where: { companyId, code: 'MAIN', isActive: true, deletedAt: null },
      })) ??
      (await this.prisma.warehouse.findFirst({
        where: { companyId, isActive: true, deletedAt: null },
        orderBy: { createdAt: 'asc' },
      }));

    if (!warehouse)
      throw new NotFoundException('Nenhum depósito ativo cadastrado');
    return warehouse;
  }

  async getAllWarehouses(companyId: string) {
    return this.prisma.warehouse.findMany({
      where: { companyId, isActive: true, deletedAt: null },
      orderBy: { name: 'asc' },
    });
  }
}
