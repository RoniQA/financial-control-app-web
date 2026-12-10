import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';

export const NFE_STATUSES = [
  'DRAFT',
  'SENT',
  'AUTHORIZED',
  'DENIED',
  'CANCELLED',
] as const;

export class UpdateNfeStatusDto {
  @ApiProperty({ enum: NFE_STATUSES })
  @IsIn(NFE_STATUSES)
  status: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  xmlContent?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  protocol?: string;
}
