import { Prisma } from '@prisma/client';

/** User fields safe to return from the API: never password, mfaSecret or lock counters. */
export const publicUserSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  phone: true,
  isActive: true,
  lastLogin: true,
  companyId: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

/** Minimal author info embedded in orders, invoices and payments. */
export const userSummarySelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
} satisfies Prisma.UserSelect;
