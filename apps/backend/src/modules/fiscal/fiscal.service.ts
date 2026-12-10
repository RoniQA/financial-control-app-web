import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { CreateNfeDto } from './dto/create-nfe.dto';
import { UpdateNfeStatusDto } from './dto/update-nfe-status.dto';

@Injectable()
export class FiscalService {
  constructor(private readonly prisma: PrismaService) {}

  async createNfe(dto: CreateNfeDto, companyId: string) {
    const keyTaken = await this.prisma.nfeDocument.findUnique({
      where: { key: dto.key },
      select: { id: true },
    });
    if (keyTaken)
      throw new ConflictException('Já existe uma NF-e com esta chave');
    return this.prisma.nfeDocument.create({ data: { ...dto, companyId } });
  }

  async findAllNfe(companyId: string, status?: string) {
    return this.prisma.nfeDocument.findMany({
      where: { companyId, ...(status && { status }) },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findNfeById(id: string, companyId: string) {
    const nfe = await this.prisma.nfeDocument.findFirst({
      where: { id, companyId },
    });
    if (!nfe) throw new NotFoundException('NFe não encontrada');
    return nfe;
  }

  async updateNfeStatus(
    id: string,
    dto: UpdateNfeStatusDto,
    companyId: string
  ) {
    await this.findNfeById(id, companyId);

    const data: Prisma.NfeDocumentUpdateInput = { status: dto.status };
    if (dto.xmlContent) data.xmlContent = dto.xmlContent;
    if (dto.protocol) data.protocol = dto.protocol;
    if (dto.status === 'SENT') data.sentAt = new Date();
    if (dto.status === 'AUTHORIZED') data.authorizedAt = new Date();
    if (dto.status === 'CANCELLED') data.cancelledAt = new Date();

    return this.prisma.nfeDocument.update({ where: { id }, data });
  }
}
