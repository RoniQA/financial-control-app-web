import { BadRequestException } from '@nestjs/common';
import { BackupService } from './backup.service';

const COMPANY = 'company-a';
const ME = 'user-me';

function makePrisma() {
  const created: Record<string, any[]> = {};
  const model = (name: string) => ({
    deleteMany: jest.fn().mockResolvedValue({}),
    createMany: jest.fn(({ data }) => {
      created[name] = data;
      return Promise.resolve({ count: data.length });
    }),
  });
  const tx: any = {};
  for (const name of [
    'payment',
    'financialNotification',
    'invoiceItem',
    'invoice',
    'orderItem',
    'order',
    'stockMove',
    'stock',
    'productPrice',
    'product',
    'warehouse',
    'partner',
  ]) {
    tx[name] = model(name);
  }
  const prisma = {
    user: { findMany: jest.fn().mockResolvedValue([{ id: ME }]) },
    bankAccount: { findMany: jest.fn().mockResolvedValue([]) },
    $transaction: jest.fn((fn) => fn(tx)),
  };
  return { prisma, tx, created };
}

/** Shape of the frontend-only build's export (localStorage dump). */
const legacyBackup = {
  version: '1.0',
  timestamp: '2026-04-21T00:00:00.000Z',
  data: {
    'gestus-local-db-v1': {
      users: [{ id: 'u_local', email: 'x@y.z', password: 'plain' }],
      partners: [
        {
          id: 'partner_1',
          type: 'CUSTOMER',
          name: 'Cliente',
          document: '123',
          companyId: 'someone-else',
        },
      ],
      warehouses: [
        { id: 'wh_1', name: 'Depósito', code: 'MAIN', isDefault: true },
      ],
      products: [
        {
          id: 'product_1',
          sku: 'SKU1',
          name: 'Produto',
          unit: 'UN',
          companyId: 'someone-else',
          prices: [
            {
              costPrice: 50,
              markup: 50,
              salePrice: 75,
              createdAt: '2026-04-21T00:00:00.000Z',
            },
          ],
        },
      ],
      stocks: [
        { id: 's1', productId: 'product_1', warehouseId: 'wh_1', quantity: 20 },
        { id: 's2', productId: 'missing', warehouseId: 'wh_1', quantity: 1 },
      ],
      stockMoves: [],
      orders: [
        {
          id: 'order_1',
          number: 'PED-1',
          type: 'SALE',
          status: 'APPROVED',
          total: 75,
          partnerId: 'partner_1',
          userId: 'u_local',
          items: [
            { productId: 'product_1', quantity: 1, unitPrice: 75, total: 75 },
          ],
        },
      ],
      payments: [
        {
          id: 'pay_1',
          type: 'INBOUND',
          method: 'PIX',
          amount: 1500,
          description: 'Saldo inicial',
          paidAt: '2026-04-21T00:00:00.000Z',
        },
      ],
      financialNotifications: [],
    },
    'auth-storage-v1': { state: { accessToken: 'secret' } },
  },
};

describe('BackupService.import', () => {
  it('imports the legacy localStorage backup with remapped ids and the caller company', async () => {
    const { prisma, created } = makePrisma();
    const summary = await new BackupService(prisma as any).import(
      legacyBackup,
      COMPANY,
      ME
    );

    expect(summary.source).toBe('legacy-local');
    expect(summary.skipped).toBe(1); // stock pointing at a missing product

    const [partner] = created.partner;
    const [product] = created.product;
    const [order] = created.order;

    // Never trusts ids or companyId from the file.
    expect(partner.companyId).toBe(COMPANY);
    expect(product.companyId).toBe(COMPANY);
    expect(partner.id).not.toBe('partner_1');
    expect(product.id).not.toBe('product_1');

    // References follow the new ids.
    expect(order.partnerId).toBe(partner.id);
    expect(created.orderItem[0]).toMatchObject({
      orderId: order.id,
      productId: product.id,
      quantity: 1,
    });
    expect(created.productPrice[0]).toMatchObject({
      productId: product.id,
      salePrice: 75,
    });
    expect(created.stock).toHaveLength(1);

    // Unknown authors become the importing user; local users/passwords are ignored.
    expect(order.userId).toBe(ME);
    expect(created.payment[0]).toMatchObject({
      userId: ME,
      companyId: COMPANY,
      amount: 1500,
    });
    expect(created.payment[0].paidAt).toBeInstanceOf(Date);
  });

  it('replaces only the caller company data', async () => {
    const { prisma, tx } = makePrisma();
    await new BackupService(prisma as any).import(legacyBackup, COMPANY, ME);
    expect(tx.product.deleteMany).toHaveBeenCalledWith({
      where: { companyId: COMPANY },
    });
    expect(tx.stock.deleteMany).toHaveBeenCalledWith({
      where: { product: { companyId: COMPANY } },
    });
  });

  it('creates a MAIN warehouse when the backup has none', async () => {
    const { prisma, created } = makePrisma();
    await new BackupService(prisma as any).import(
      { version: '2.0', data: { products: [] } },
      COMPANY,
      ME
    );
    expect(created.warehouse).toEqual([
      expect.objectContaining({ code: 'MAIN', companyId: COMPANY }),
    ]);
  });

  it('rejects files that are not backups', async () => {
    const { prisma } = makePrisma();
    const service = new BackupService(prisma as any);
    await expect(service.import('nope', COMPANY, ME)).rejects.toBeInstanceOf(
      BadRequestException
    );
    await expect(
      service.import({ version: '9', data: {} }, COMPANY, ME)
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.import({ version: '2.0', data: { products: 'x' } }, COMPANY, ME)
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
