import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsString, MaxLength } from 'class-validator';

export class ApproveNotificationDto {
  @ApiProperty({
    example: 'PIX',
    required: false,
    description: 'Padrão: DINHEIRO',
  })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  method?: string;

  @ApiProperty({ required: false, description: 'Padrão: agora' })
  @IsOptional()
  @IsDateString()
  paidAt?: string;
}
