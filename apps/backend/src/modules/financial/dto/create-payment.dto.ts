import { ApiProperty } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsNumber,
  IsDateString,
  IsIn,
  IsPositive,
  Min,
  MaxLength,
} from 'class-validator';
import { PAYMENT_TYPES } from '../../../common/domain';

export class CreatePaymentDto {
  @ApiProperty({ example: 'OUTBOUND', enum: PAYMENT_TYPES })
  @IsIn(PAYMENT_TYPES)
  type: string;

  @ApiProperty({
    example: 'PIX',
    description:
      'PIX, DINHEIRO, BOLETO, CARTAO_CREDITO, CARTAO_DEBITO, TRANSFERENCIA, CHEQUE, PEDIDO...',
  })
  @IsString()
  @MaxLength(40)
  method: string;

  @ApiProperty({ example: 100.0 })
  @IsNumber()
  @IsPositive()
  amount: number;

  @ApiProperty({ example: 'Pagamento de fornecedor', required: false })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 'PO-001', required: false })
  @IsOptional()
  @IsString()
  reference?: string;

  @ApiProperty({ example: 'order-id', required: false })
  @IsOptional()
  @IsString()
  referenceId?: string;

  @ApiProperty({ example: '2024-12-31', required: false })
  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @ApiProperty({
    example: '2024-12-31',
    required: false,
    nullable: true,
    description: 'Vazio/null = em aberto',
  })
  @IsOptional()
  @IsDateString()
  paidAt?: string | null;

  @ApiProperty({ example: 0, default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  fees?: number;

  @ApiProperty({ example: 'partner-id', required: false })
  @IsOptional()
  @IsString()
  partnerId?: string;

  @ApiProperty({ example: 'invoice-id', required: false })
  @IsOptional()
  @IsString()
  invoiceId?: string;

  @ApiProperty({ example: 'bank-account-id', required: false })
  @IsOptional()
  @IsString()
  bankAccountId?: string;
}
