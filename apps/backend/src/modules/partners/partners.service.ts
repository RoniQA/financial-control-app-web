import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { CreatePartnerDto } from './dto/create-partner.dto';
import { UpdatePartnerDto } from './dto/update-partner.dto';

export interface PartnerFilters {
  type?: string;
  search?: string;
}

@Injectable()
export class PartnersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreatePartnerDto, companyId: string) {
    await this.assertDocumentFree(companyId, dto.document);
    return this.prisma.partner.create({ data: { ...dto, companyId } });
  }

  async findAll(companyId: string, filters: PartnerFilters = {}) {
    const where: Prisma.PartnerWhereInput = { companyId, deletedAt: null };

    // A partner of type BOTH is both a customer and a supplier.
    if (filters.type) where.type = { in: [filters.type, 'BOTH'] };

    if (filters.search) {
      where.OR = [
        { name: { contains: filters.search, mode: 'insensitive' } },
        { document: { contains: filters.search, mode: 'insensitive' } },
      ];
    }

    return this.prisma.partner.findMany({ where, orderBy: { name: 'asc' } });
  }

  async findById(id: string, companyId: string) {
    const partner = await this.prisma.partner.findFirst({
      where: { id, companyId, deletedAt: null },
    });
    if (!partner) throw new NotFoundException('Parceiro não encontrado');
    return partner;
  }

  async update(id: string, dto: UpdatePartnerDto, companyId: string) {
    const current = await this.findById(id, companyId);
    if (dto.document && dto.document !== current.document)
      await this.assertDocumentFree(companyId, dto.document);
    return this.prisma.partner.update({ where: { id }, data: dto });
  }

  async remove(id: string, companyId: string) {
    await this.findById(id, companyId);
    await this.prisma.partner.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    return { id };
  }

  private async assertDocumentFree(companyId: string, document: string) {
    const existing = await this.prisma.partner.findUnique({
      where: { companyId_document: { companyId, document } },
      select: { id: true },
    });
    if (existing)
      throw new ConflictException('Já existe um parceiro com este documento');
  }
}
