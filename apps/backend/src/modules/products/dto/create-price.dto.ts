import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsDateString, Min } from 'class-validator';

export class CreatePriceDto {
  @ApiProperty({ example: 50.0, required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  costPrice?: number;

  @ApiProperty({ example: 50.0, required: false })
  @IsOptional()
  @IsNumber()
  @Min(0)
  avgCost?: number;

  @ApiProperty({ example: 50, required: false, description: 'Margem em %' })
  @IsOptional()
  @IsNumber()
  markup?: number;

  @ApiProperty({ example: 75.0 })
  @IsNumber()
  @Min(0)
  salePrice: number;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsDateString()
  validFrom?: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsDateString()
  validTo?: string;
}
