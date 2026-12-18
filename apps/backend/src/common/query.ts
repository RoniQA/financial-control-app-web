import { BadRequestException } from '@nestjs/common';

/**
 * Parses a date query parameter. Invalid dates become 400 instead of reaching Prisma.
 * With endOfDay, a plain "YYYY-MM-DD" end date includes that whole day.
 */
export function parseDateQuery(
  value?: string,
  endOfDay = false
): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime()))
    throw new BadRequestException(`Data inválida: ${value}`);
  if (endOfDay && /^\d{4}-\d{2}-\d{2}$/.test(value))
    date.setUTCHours(23, 59, 59, 999);
  return date;
}
