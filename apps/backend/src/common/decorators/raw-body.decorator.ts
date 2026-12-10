import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/**
 * The parsed JSON body, bypassing the global ValidationPipe (which only runs on @Body()).
 * Use only where the service validates the payload itself, e.g. backup files.
 */
export const RawBody = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) =>
    ctx.switchToHttp().getRequest().body
);
