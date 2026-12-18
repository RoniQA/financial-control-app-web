import { ArgumentsHost } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaExceptionFilter } from './prisma-exception.filter';

describe('PrismaExceptionFilter', () => {
  const run = (code: string) => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({ getResponse: () => ({ status }) }),
    } as unknown as ArgumentsHost;
    const err = new Prisma.PrismaClientKnownRequestError('x', {
      code,
      clientVersion: 'test',
    });
    new PrismaExceptionFilter().catch(err, host);
    return { status, json };
  };

  it('maps P2034 (serialization conflict) to 409', () => {
    const { status, json } = run('P2034');
    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith({
      statusCode: 409,
      message: 'Conflito com outra alteração simultânea. Tente novamente.',
    });
  });

  it('keeps unknown codes as 500', () => {
    expect(run('P9999').status).toHaveBeenCalledWith(500);
  });
});
