import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Response } from 'express';

/**
 * Maps Prisma errors that reach the controller to proper HTTP responses instead of 500,
 * without leaking query details to the client.
 */
@Catch(Prisma.PrismaClientKnownRequestError, Prisma.PrismaClientValidationError)
export class PrismaExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(PrismaExceptionFilter.name);

  catch(
    exception:
      | Prisma.PrismaClientKnownRequestError
      | Prisma.PrismaClientValidationError,
    host: ArgumentsHost
  ) {
    const res = host.switchToHttp().getResponse<Response>();

    if (exception instanceof Prisma.PrismaClientValidationError) {
      this.logger.warn(exception.message);
      return res
        .status(HttpStatus.BAD_REQUEST)
        .json({ statusCode: 400, message: 'Dados inválidos ou incompletos' });
    }

    switch (exception.code) {
      case 'P2002': {
        const target = (exception.meta?.target as string[] | undefined)?.join(
          ', '
        );
        return res.status(HttpStatus.CONFLICT).json({
          statusCode: 409,
          message: `Registro duplicado${target ? ` (${target})` : ''}`,
        });
      }
      case 'P2003':
        return res.status(HttpStatus.BAD_REQUEST).json({
          statusCode: 400,
          message: 'Referência a registro inexistente',
        });
      case 'P2025':
        return res
          .status(HttpStatus.NOT_FOUND)
          .json({ statusCode: 404, message: 'Registro não encontrado' });
      case 'P2034':
        return res.status(HttpStatus.CONFLICT).json({
          statusCode: 409,
          message: 'Conflito com outra alteração simultânea. Tente novamente.',
        });
      default:
        this.logger.error(`${exception.code}: ${exception.message}`);
        return res
          .status(HttpStatus.INTERNAL_SERVER_ERROR)
          .json({ statusCode: 500, message: 'Erro interno' });
    }
  }
}
