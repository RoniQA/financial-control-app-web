import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MinLength } from 'class-validator';

export class ChangePasswordDto {
  @ApiProperty({ example: 'senha-atual-123' })
  @IsString()
  @IsNotEmpty({ message: 'Informe a senha atual' })
  currentPassword: string;

  @ApiProperty({ example: 'nova-senha-123', minLength: 8 })
  @IsString()
  @MinLength(8, { message: 'Nova senha deve ter pelo menos 8 caracteres' })
  newPassword: string;
}
