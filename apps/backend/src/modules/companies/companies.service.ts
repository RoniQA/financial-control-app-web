import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { UpdateCompanyDto } from './dto/update-company.dto';

@Injectable()
export class CompaniesService {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string) {
    const company = await this.prisma.company.findFirst({
      where: { id, deletedAt: null },
    });
    if (!company) throw new NotFoundException('Empresa não encontrada');
    return company;
  }

  async update(id: string, dto: UpdateCompanyDto) {
    const current = await this.findById(id);

    if (dto.cnpj && dto.cnpj !== current.cnpj) {
      const taken = await this.prisma.company.findUnique({
        where: { cnpj: dto.cnpj },
        select: { id: true },
      });
      if (taken) throw new BadRequestException('CNPJ já cadastrado');
    }

    return this.prisma.company.update({ where: { id }, data: dto });
  }
}
