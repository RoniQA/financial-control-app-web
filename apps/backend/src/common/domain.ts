/**
 * Allowed values for the string "enum" columns in the Prisma schema.
 * Kept here (instead of Prisma enums) until the Decimal/enum migration is done.
 */
export const ORDER_TYPES = ['SALE', 'PURCHASE', 'QUOTE', 'WORK_ORDER'] as const;

export const ORDER_STATUSES = [
  'DRAFT',
  'PENDING',
  'APPROVED',
  'IN_SEPARATION',
  'IN_PROGRESS',
  'IN_DELIVERY',
  'COMPLETED',
  'CANCELLED',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/**
 * Once an order reaches one of these statuses it is "confirmed": a pending
 * receivable/payable is created (once) for it. Same rule the develop frontend used.
 */
export const ORDER_STATUSES_CREATING_PAYMENT: readonly OrderStatus[] = [
  'APPROVED',
  'IN_SEPARATION',
  'IN_DELIVERY',
  'COMPLETED',
];

/** Stock leaves (SALE) or enters (PURCHASE) the warehouse when the order reaches one of these. */
export const ORDER_STATUSES_MOVING_STOCK: Record<
  'SALE' | 'PURCHASE',
  readonly OrderStatus[]
> = {
  SALE: ['IN_DELIVERY', 'COMPLETED'],
  PURCHASE: ['COMPLETED'],
};

export const PAYMENT_TYPES = ['INBOUND', 'OUTBOUND'] as const;

/** Reference written on payments generated from orders. */
export const ORDER_PAYMENT_REFERENCE = 'ORDER';

export const PARTNER_TYPES = ['CUSTOMER', 'SUPPLIER', 'BOTH'] as const;

export const STOCK_MOVE_TYPES = ['IN', 'OUT', 'ADJUSTMENT'] as const;
