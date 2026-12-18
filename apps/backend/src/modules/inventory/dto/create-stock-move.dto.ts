import { ApiProperty } from '@nestjs/swagger';
import {
  IsString,
  IsNumber,
  IsOptional,
  IsIn,
  IsPositive,
} from 'class-validator';
import { STOCK_MOVE_TYPES } from '../../../common/domain';

export class CreateStockMoveDto {
  @ApiProperty({
    example: 'IN',
    enum: STOCK_MOVE_TYPES,
    description:
      'IN soma, OUT subtrai, ADJUSTMENT define o saldo absoluto do depósito',
  })
  @IsIn(STOCK_MOVE_TYPES)
  type: string;

  @ApiProperty({ example: 'product-id' })
  @IsString()
  productId: string;

  @ApiProperty({ example: 'warehouse-id' })
  @IsString()
  warehouseId: string;

  @ApiProperty({ example: 10 })
  @IsNumber()
  @IsPositive()
  quantity: number;

  @ApiProperty({ example: 25.5, required: false })
  @IsOptional()
  @IsNumber()
  unitCost?: number;

  @ApiProperty({ example: 255.0, required: false })
  @IsOptional()
  @IsNumber()
  totalCost?: number;

  @ApiProperty({ example: 'PO-001', required: false })
  @IsOptional()
  @IsString()
  reference?: string;

  @ApiProperty({ example: 'order-id', required: false })
  @IsOptional()
  @IsString()
  referenceId?: string;

  @ApiProperty({ example: 'LOTE-2024-001', required: false })
  @IsOptional()
  @IsString()
  batch?: string;

  @ApiProperty({ example: 'SN-123456', required: false })
  @IsOptional()
  @IsString()
  serial?: string;

  @ApiProperty({ example: 'Entrada por compra', required: false })
  @IsOptional()
  @IsString()
  reason?: string;
}
