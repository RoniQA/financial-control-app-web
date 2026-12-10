import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../database/prisma.service';

export const BACKUP_VERSION = '2.0';

/** Develop's frontend-only build stored everything under this localStorage key. */
const LEGACY_LOCAL_DB_KEY = 'gestus-local-db-v1';

type Row = Record<string, any>;

export interface BackupData {
  partners: Row[];
  warehouses: Row[];
  products: Row[];
  productPrices: Row[];
  stocks: Row[];
  stockMoves: Row[];
  orders: Row[];
  orderItems: Row[];
  invoices: Row[];
  invoiceItems: Row[];
  payments: Row[];
}

export interface BackupFile {
  version: string;
  exportedAt: string;
  company?: Row;
  data: BackupData;
}

export interface ImportSummary {
  source: 'backend' | 'legacy-local';
  imported: Record<keyof BackupData, number>;
  skipped: number;
}

const ENTITY_KEYS: (keyof BackupData)[] = [
  'partners',
  'warehouses',
  'products',
  'productPrices',
  'stocks',
  'stockMoves',
  'orders',
  'orderItems',
  'invoices',
  'invoiceItems',
  'payments',
];

/** Columns accepted from a backup file per table. Ids, companyId and deletedAt are never taken from the file. */
const FIELDS = {
  partners: [
    'type',
    'name',
    'document',
    'ie',
    'im',
    'email',
    'phone',
    'address',
    'isActive',
    'createdAt',
  ],
  warehouses: ['name', 'code', 'address', 'isActive', 'createdAt'],
  products: [
    'sku',
    'name',
    'description',
    'category',
    'brand',
    'model',
    'variations',
    'ncm',
    'cest',
    'unit',
    'weight',
    'dimensions',
    'isActive',
    'isService',
    'createdAt',
  ],
  productPrices: [
    'costPrice',
    'avgCost',
    'markup',
    'salePrice',
    'validFrom',
    'validTo',
    'createdAt',
  ],
  stocks: [
    'quantity',
    'reserved',
    'minStock',
    'maxStock',
    'location',
    'batch',
    'serial',
    'expiryDate',
    'createdAt',
  ],
  stockMoves: [
    'type',
    'quantity',
    'unitCost',
    'totalCost',
    'reference',
    'batch',
    'serial',
    'reason',
    'createdAt',
  ],
  orders: [
    'number',
    'type',
    'status',
    'total',
    'discount',
    'tax',
    'notes',
    'orderDate',
    'validUntil',
    'createdAt',
  ],
  orderItems: ['quantity', 'unitPrice', 'discount', 'tax', 'total', 'notes'],
  invoices: [
    'number',
    'type',
    'status',
    'total',
    'tax',
    'dueDate',
    'paidAt',
    'notes',
    'xmlContent',
    'xmlKey',
    'createdAt',
  ],
  invoiceItems: [
    'quantity',
    'unitPrice',
    'discount',
    'tax',
    'total',
    'cfop',
    'ncm',
    'cest',
    'csosn',
    'icms',
    'pis',
    'cofins',
    'ipi',
  ],
  payments: [
    'type',
    'method',
    'amount',
    'description',
    'reference',
    'dueDate',
    'paidAt',
    'fees',
    'createdAt',
  ],
} satisfies Record<keyof BackupData, string[]>;

const DATE_FIELDS = new Set([
  'createdAt',
  'validFrom',
  'validTo',
  'expiryDate',
  'orderDate',
  'validUntil',
  'dueDate',
  'paidAt',
]);

@Injectable()
export class BackupService {
  constructor(private readonly prisma: PrismaService) {}

  async export(companyId: string): Promise<BackupFile> {
    const notDeleted = { companyId, deletedAt: null };
    const [
      company,
      partners,
      warehouses,
      products,
      orders,
      invoices,
      payments,
    ] = await Promise.all([
      this.prisma.company.findUnique({
        where: { id: companyId },
        select: {
          name: true,
          cnpj: true,
          ie: true,
          email: true,
          phone: true,
          address: true,
        },
      }),
      this.prisma.partner.findMany({ where: notDeleted }),
      this.prisma.warehouse.findMany({ where: notDeleted }),
      this.prisma.product.findMany({ where: notDeleted }),
      this.prisma.order.findMany({ where: notDeleted }),
      this.prisma.invoice.findMany({ where: notDeleted }),
      this.prisma.payment.findMany({ where: { companyId } }),
    ]);

    const productIds = products.map((p) => p.id);
    const [productPrices, stocks, stockMoves, orderItems, invoiceItems] =
      await Promise.all([
        this.prisma.productPrice.findMany({
          where: { productId: { in: productIds } },
        }),
        this.prisma.stock.findMany({
          where: { productId: { in: productIds } },
        }),
        this.prisma.stockMove.findMany({
          where: { productId: { in: productIds } },
        }),
        this.prisma.orderItem.findMany({
          where: { orderId: { in: orders.map((o) => o.id) } },
        }),
        this.prisma.invoiceItem.findMany({
          where: { invoiceId: { in: invoices.map((i) => i.id) } },
        }),
      ]);

    return {
      version: BACKUP_VERSION,
      exportedAt: new Date().toISOString(),
      company: company ?? undefined,
      data: {
        partners,
        warehouses,
        products,
        productPrices,
        stocks,
        stockMoves,
        orders,
        orderItems,
        invoices,
        invoiceItems,
        payments,
      },
    };
  }

  /**
   * Replaces all business data of the company with the backup's content, in one transaction.
   * Every row gets a new id and every reference is remapped, so a file can never point at
   * (or overwrite) another company's records. Users, roles and bank accounts are kept.
   */
  async import(
    file: unknown,
    companyId: string,
    currentUserId: string
  ): Promise<ImportSummary> {
    const { data, source } = this.normalize(file);

    const companyUserIds = new Set(
      (
        await this.prisma.user.findMany({
          where: { companyId },
          select: { id: true },
        })
      ).map((u) => u.id)
    );
    const companyBankAccountIds = new Set(
      (
        await this.prisma.bankAccount.findMany({
          where: { companyId },
          select: { id: true },
        })
      ).map((b) => b.id)
    );
    const userFor = (id: unknown) =>
      typeof id === 'string' && companyUserIds.has(id) ? id : currentUserId;

    const ids = {
      partners: new Map<string, string>(),
      warehouses: new Map<string, string>(),
      products: new Map<string, string>(),
      orders: new Map<string, string>(),
      invoices: new Map<string, string>(),
    };
    const newId = (map: Map<string, string>, oldId: unknown) => {
      const id = randomUUID();
      if (typeof oldId === 'string') map.set(oldId, id);
      return id;
    };
    const ref = (map: Map<string, string>, oldId: unknown) =>
      typeof oldId === 'string' ? (map.get(oldId) ?? null) : null;

    let skipped = 0;
    /** Rows whose required parent did not survive the mapping are dropped and counted. */
    const keep = <T>(row: T | null): row is T =>
      row === null ? (skipped++, false) : true;

    const partners = data.partners.map((r) => ({
      ...pick(r, FIELDS.partners),
      id: newId(ids.partners, r.id),
      companyId,
    }));
    const warehouses = data.warehouses.map((r) => ({
      ...pick(r, FIELDS.warehouses),
      id: newId(ids.warehouses, r.id),
      companyId,
    }));
    const products = data.products.map((r) => ({
      ...pick(r, FIELDS.products),
      id: newId(ids.products, r.id),
      companyId,
    }));

    const productPrices = data.productPrices
      .map((r) => {
        const productId = ref(ids.products, r.productId);
        return productId
          ? { ...pick(r, FIELDS.productPrices), productId }
          : null;
      })
      .filter(keep);

    const stocks = data.stocks
      .map((r) => {
        const productId = ref(ids.products, r.productId);
        const warehouseId = ref(ids.warehouses, r.warehouseId);
        return productId && warehouseId
          ? { ...pick(r, FIELDS.stocks), productId, warehouseId }
          : null;
      })
      .filter(keep);

    const orders = data.orders.map((r) => ({
      ...pick(r, FIELDS.orders),
      id: newId(ids.orders, r.id),
      companyId,
      userId: userFor(r.userId),
      partnerId: ref(ids.partners, r.partnerId),
    }));

    const stockMoves = data.stockMoves
      .map((r) => {
        const productId = ref(ids.products, r.productId);
        const warehouseId = ref(ids.warehouses, r.warehouseId);
        if (!productId || !warehouseId) return null;
        return {
          ...pick(r, FIELDS.stockMoves),
          productId,
          warehouseId,
          referenceId: ref(ids.orders, r.referenceId),
        };
      })
      .filter(keep);

    const orderItems = data.orderItems
      .map((r) => {
        const orderId = ref(ids.orders, r.orderId);
        const productId = ref(ids.products, r.productId);
        return orderId && productId
          ? { ...pick(r, FIELDS.orderItems), orderId, productId }
          : null;
      })
      .filter(keep);

    const invoices = data.invoices.map((r) => ({
      ...pick(r, FIELDS.invoices),
      id: newId(ids.invoices, r.id),
      companyId,
      userId: userFor(r.userId),
      partnerId: ref(ids.partners, r.partnerId),
      orderId: ref(ids.orders, r.orderId),
    }));

    const invoiceItems = data.invoiceItems
      .map((r) => {
        const invoiceId = ref(ids.invoices, r.invoiceId);
        const productId = ref(ids.products, r.productId);
        return invoiceId && productId
          ? { ...pick(r, FIELDS.invoiceItems), invoiceId, productId }
          : null;
      })
      .filter(keep);

    const payments = data.payments.map((r) => ({
      ...pick(r, FIELDS.payments),
      companyId,
      userId: userFor(r.userId),
      partnerId: ref(ids.partners, r.partnerId),
      invoiceId: ref(ids.invoices, r.invoiceId),
      referenceId:
        ref(ids.orders, r.referenceId) ?? ref(ids.invoices, r.referenceId),
      bankAccountId:
        typeof r.bankAccountId === 'string' &&
        companyBankAccountIds.has(r.bankAccountId)
          ? r.bankAccountId
          : null,
    }));

    // Every company needs a warehouse (orders move stock in it).
    if (warehouses.length === 0) {
      warehouses.push({
        id: randomUUID(),
        name: 'Estoque Principal',
        code: 'MAIN',
        companyId,
      } as any);
    }

    await this.prisma.$transaction(
      async (tx) => {
        await this.deleteCompanyData(tx, companyId);
        await tx.partner.createMany({
          data: partners as Prisma.PartnerCreateManyInput[],
        });
        await tx.warehouse.createMany({
          data: warehouses as Prisma.WarehouseCreateManyInput[],
        });
        await tx.product.createMany({
          data: products as Prisma.ProductCreateManyInput[],
        });
        await tx.productPrice.createMany({
          data: productPrices as Prisma.ProductPriceCreateManyInput[],
        });
        await tx.stock.createMany({
          data: stocks as Prisma.StockCreateManyInput[],
        });
        await tx.order.createMany({
          data: orders as Prisma.OrderCreateManyInput[],
        });
        await tx.orderItem.createMany({
          data: orderItems as Prisma.OrderItemCreateManyInput[],
        });
        await tx.stockMove.createMany({
          data: stockMoves as Prisma.StockMoveCreateManyInput[],
        });
        await tx.invoice.createMany({
          data: invoices as Prisma.InvoiceCreateManyInput[],
        });
        await tx.invoiceItem.createMany({
          data: invoiceItems as Prisma.InvoiceItemCreateManyInput[],
        });
        await tx.payment.createMany({
          data: payments as Prisma.PaymentCreateManyInput[],
        });
      },
      { timeout: 60_000 }
    );

    return {
      source,
      skipped,
      imported: {
        partners: partners.length,
        warehouses: warehouses.length,
        products: products.length,
        productPrices: productPrices.length,
        stocks: stocks.length,
        stockMoves: stockMoves.length,
        orders: orders.length,
        orderItems: orderItems.length,
        invoices: invoices.length,
        invoiceItems: invoiceItems.length,
        payments: payments.length,
      },
    };
  }

  /** Children first, so no foreign key blocks a delete. */
  private async deleteCompanyData(
    tx: Prisma.TransactionClient,
    companyId: string
  ) {
    const product = { product: { companyId } };
    await tx.payment.deleteMany({ where: { companyId } });
    await tx.financialNotification.deleteMany({ where: { companyId } });
    await tx.invoiceItem.deleteMany({ where: { invoice: { companyId } } });
    await tx.invoice.deleteMany({ where: { companyId } });
    await tx.orderItem.deleteMany({ where: { order: { companyId } } });
    await tx.order.deleteMany({ where: { companyId } });
    await tx.stockMove.deleteMany({ where: product });
    await tx.stock.deleteMany({ where: product });
    await tx.productPrice.deleteMany({ where: product });
    await tx.product.deleteMany({ where: { companyId } });
    await tx.warehouse.deleteMany({ where: { companyId } });
    await tx.partner.deleteMany({ where: { companyId } });
  }

  /** Accepts this API's export (v2) and the frontend-only localStorage backup (v1). */
  private normalize(file: unknown): {
    data: BackupData;
    source: ImportSummary['source'];
  } {
    if (!isObject(file) || !isObject(file.data)) {
      throw new BadRequestException('Arquivo de backup inválido');
    }

    if (typeof file.version === 'string' && file.version.startsWith('2.')) {
      const data = {} as BackupData;
      for (const key of ENTITY_KEYS) {
        const rows = file.data[key];
        if (rows !== undefined && !Array.isArray(rows))
          throw new BadRequestException(
            `Backup inválido: "${key}" não é uma lista`
          );
        data[key] = (rows ?? []).filter(isObject);
      }
      return { data, source: 'backend' };
    }

    const legacy = file.data[LEGACY_LOCAL_DB_KEY];
    if (isObject(legacy))
      return { data: fromLegacyLocalDb(legacy), source: 'legacy-local' };

    throw new BadRequestException('Versão de backup não suportada');
  }
}

/**
 * Converts the frontend-only build's localStorage database: prices were embedded in
 * products and items in orders.
 */
function fromLegacyLocalDb(db: Row): BackupData {
  const list = (key: string) =>
    Array.isArray(db[key]) ? (db[key] as unknown[]).filter(isObject) : [];
  const products = list('products');
  const orders = list('orders');

  return {
    partners: list('partners'),
    warehouses: list('warehouses'),
    products,
    productPrices: products.flatMap((p) =>
      (Array.isArray(p.prices) ? p.prices : [])
        .filter(isObject)
        .map((price: Row) => ({ ...price, productId: p.id }))
    ),
    stocks: list('stocks'),
    stockMoves: list('stockMoves'),
    orders,
    orderItems: orders.flatMap((o) =>
      (Array.isArray(o.items) ? o.items : [])
        .filter(isObject)
        .map((item: Row) => ({ ...item, orderId: o.id }))
    ),
    invoices: [],
    invoiceItems: [],
    payments: list('payments'),
  };
}

function pick(row: Row, fields: string[]): Row {
  const out: Row = {};
  for (const field of fields) {
    const value = row[field];
    if (value === undefined) continue;
    if (DATE_FIELDS.has(field)) {
      const date = value === null ? null : new Date(value);
      out[field] = date && Number.isNaN(date.getTime()) ? null : date;
    } else {
      out[field] = value;
    }
  }
  return out;
}

function isObject(value: unknown): value is Row {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
