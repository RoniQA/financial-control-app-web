import { ApiProperty } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsNumber,
  IsDateString,
  IsArray,
  ValidateNested,
  IsIn,
  IsPositive,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ORDER_STATUSES, ORDER_TYPES } from '../../../common/domain';

export class CreateOrderItemDto {
  @ApiProperty({ example: 'product-id' })
  @IsString()
  productId: string;

  @ApiProperty({ example: 2 })
  @IsNumber()
  @IsPositive()
  quantity: number;

  @ApiProperty({ example: 50.0 })
  @IsNumber()
  @Min(0)
  unitPrice: number;

  @ApiProperty({ example: 0, default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  discount?: number;

  @ApiProperty({ example: 0, default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  tax?: number;

  @ApiProperty({ example: 100.0 })
  @IsNumber()
  @Min(0)
  total: number;

  @ApiProperty({ example: 'Observações do item', required: false })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreateOrderDto {
  @ApiProperty({
    example: 'PED-000123',
    required: false,
    description: 'Gerado automaticamente se omitido',
  })
  @IsOptional()
  @IsString()
  number?: string;

  @ApiProperty({ example: 'SALE', enum: ORDER_TYPES })
  @IsIn(ORDER_TYPES)
  type: string;

  @ApiProperty({ example: 'DRAFT', enum: ORDER_STATUSES })
  @IsIn(ORDER_STATUSES)
  status: string;

  @ApiProperty({ example: 'partner-id', required: false })
  @IsOptional()
  @IsString()
  partnerId?: string;

  @ApiProperty({
    example: 'warehouse-id',
    required: false,
    description:
      'Depósito usado nas movimentações de estoque. Padrão: depósito MAIN da empresa',
  })
  @IsOptional()
  @IsString()
  warehouseId?: string;

  @ApiProperty({ example: 100.0, default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  total?: number;

  @ApiProperty({ example: 0, default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  discount?: number;

  @ApiProperty({ example: 0, default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  tax?: number;

  @ApiProperty({ example: 'Observações do pedido', required: false })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiProperty({ example: '2024-12-31', required: false })
  @IsOptional()
  @IsDateString()
  validUntil?: string;

  @ApiProperty({ example: '2024-01-15', required: false })
  @IsOptional()
  @IsDateString()
  orderDate?: string;

  @ApiProperty({ type: [CreateOrderItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateOrderItemDto)
  items: CreateOrderItemDto[];
}
