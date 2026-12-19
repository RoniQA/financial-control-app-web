import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Permissions } from '../../../common/permissions/permissions';
import { IsPermissionsMap } from './permissions-map.validator';

export class CreateRoleDto {
  @ApiProperty({ example: 'Conferente' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1, { message: 'Nome é obrigatório' })
  @MaxLength(50)
  name: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  description?: string;

  @ApiProperty({ required: false, description: 'ID do perfil usado como base' })
  @IsOptional()
  @IsString()
  basedOn?: string;

  @ApiProperty({
    required: false,
    description: 'Perfil de administrador: acesso total; ignora basedOn e permissions',
  })
  @IsOptional()
  @IsBoolean()
  isAdmin?: boolean;

  @ApiProperty({
    required: false,
    example: { produtos: 'view', financeiro: 'none' },
  })
  @IsOptional()
  @IsObject()
  @IsPermissionsMap()
  permissions?: Partial<Permissions>;
}
