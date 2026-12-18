import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import { BackupService } from './backup.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/permissions/permissions.guard';
import { RequireAdmin } from '../../common/permissions/permissions.decorators';
import {
  AuthUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { RawBody } from '../../common/decorators/raw-body.decorator';

@ApiTags('Backup')
@Controller('backup')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequireAdmin()
@ApiBearerAuth()
export class BackupController {
  constructor(private readonly backupService: BackupService) {}

  @Get('export')
  @ApiOperation({ summary: 'Exportar todos os dados da empresa (JSON)' })
  async export(@CurrentUser() user: AuthUser) {
    return this.backupService.export(user.companyId);
  }

  @Post('import')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Substituir os dados da empresa pelo conteúdo do backup',
    description:
      'Aceita o export desta API (v2) e o backup da versão só-frontend (v1, localStorage).',
  })
  @ApiBody({ schema: { type: 'object' } })
  async import(@RawBody() file: unknown, @CurrentUser() user: AuthUser) {
    return this.backupService.import(file, user.companyId, user.id);
  }
}
