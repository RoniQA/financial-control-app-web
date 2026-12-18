import { BadRequestException, NotFoundException } from '@nestjs/common';
import { OrdersService } from './orders.service';

const COMPANY = 'company-a';

function makeOrder(overrides: Partial<Record<string, any>> = {}) {
  return {
    id: 'o1',
    number: 'PED-1',
    type: 'SALE',
    status: 'PENDING',
    total: 150,
    partnerId: null,
    userId: 'u1',
    companyId: COMPANY,
    items: [{ productId: 'p1', quantity: 3, unitPrice: 50 }],
    ...overrides,
  };
}

/**
 * Minimal in-memory transaction client: just enough state (orders, stock moves,
 * payments) to check that status changes are idempotent.
 */
function makeHarness(initial: {
  order: any;
  stockMoves?: any[];
  payment?: any;
}) {
  const state = {
    order: initial.order,
    stockMoves: [...(initial.stockMoves ?? [])],
    payment: initial.payment ?? null,
  };
  const tx = {
    order: {
      findFirst: jest.fn(({ where }) =>
        Promise.resolve(
          where.companyId === COMPANY && where.id === state.order.id
            ? state.order
            : null
        )
      ),
      update: jest.fn(({ data }) => {
        state.order = { ...state.order, ...data };
        return Promise.resolve(state.order);
      }),
    },
    orderItem: { deleteMany: jest.fn() },
    partner: { findFirst: jest.fn().mockResolvedValue({ id: 'partner' }) },
    product: { count: jest.fn().mockResolvedValue(1) },
    warehouse: { findFirst: jest.fn().mockResolvedValue({ id: 'w-main' }) },
    stockMove: {
      count: jest.fn(({ where }) =>
        Promise.resolve(
          state.stockMoves.filter(
            (m) =>
              m.reference === where.reference &&
              m.referenceId === where.referenceId
          ).length
        )
      ),
      findMany: jest.fn(({ where }) =>
        Promise.resolve(
          state.stockMoves.filter(
            (m) =>
              m.reference === where.reference &&
              m.referenceId === where.referenceId
          )
        )
      ),
      updateMany: jest.fn(({ where, data }) => {
        state.stockMoves
          .filter(
            (m) =>
              m.reference === where.reference &&
              m.referenceId === where.referenceId
          )
          .forEach((m) => Object.assign(m, data));
        return Promise.resolve({});
      }),
    },
    payment: {
      findFirst: jest.fn(() => Promise.resolve(state.payment)),
      create: jest.fn(({ data }) => {
        state.payment = { id: 'pay1', ...data };
        return Promise.resolve(state.payment);
      }),
      delete: jest.fn(() => {
        state.payment = null;
        return Promise.resolve({});
      }),
    },
  };
  const inventory = {
    applyStockMove: jest.fn((_tx, dto) => {
      state.stockMoves.push({ ...dto });
      return Promise.resolve(dto);
    }),
  };
  const prisma = { $transaction: (fn: any) => fn(tx) };
  const service = new OrdersService(prisma as any, inventory as any);
  return { service, state, tx, inventory };
}

describe('OrdersService status effects', () => {
  it('moves stock only once for a sale going IN_DELIVERY then COMPLETED', async () => {
    const h = makeHarness({ order: makeOrder() });

    await h.service.update('o1', { status: 'IN_DELIVERY' }, COMPANY);
    await h.service.update('o1', { status: 'COMPLETED' }, COMPANY);

    const outs = h.inventory.applyStockMove.mock.calls.filter(
      ([, dto]) => dto.type === 'OUT'
    );
    expect(outs).toHaveLength(1);
    expect(outs[0][1]).toMatchObject({
      productId: 'p1',
      quantity: 3,
      warehouseId: 'w-main',
      reference: 'ORDER',
    });
  });

  it('creates exactly one open payment when the order is confirmed', async () => {
    const h = makeHarness({ order: makeOrder() });

    await h.service.update('o1', { status: 'APPROVED' }, COMPANY);
    await h.service.update('o1', { status: 'IN_SEPARATION' }, COMPANY);

    expect(h.tx.payment.create).toHaveBeenCalledTimes(1);
    expect(h.state.payment).toMatchObject({
      type: 'INBOUND',
      amount: 150,
      paidAt: null,
      referenceId: 'o1',
      companyId: COMPANY,
    });
  });

  it('purchase payments are OUTBOUND and stock comes IN on completion', async () => {
    const h = makeHarness({ order: makeOrder({ type: 'PURCHASE' }) });
    await h.service.update('o1', { status: 'COMPLETED' }, COMPANY);

    expect(h.state.payment.type).toBe('OUTBOUND');
    expect(h.inventory.applyStockMove.mock.calls[0][1]).toMatchObject({
      type: 'IN',
      unitCost: 50,
    });
  });

  it('cancelling reverses stock and drops the open payment', async () => {
    const h = makeHarness({ order: makeOrder() });
    await h.service.update('o1', { status: 'IN_DELIVERY' }, COMPANY);
    await h.service.update('o1', { status: 'CANCELLED' }, COMPANY);

    const types = h.inventory.applyStockMove.mock.calls.map(
      ([, dto]) => dto.type
    );
    expect(types).toEqual(['OUT', 'IN']);
    expect(h.state.payment).toBeNull();

    // Re-confirming after a cancellation moves stock again (the reversed moves no longer count).
    await h.service.update('o1', { status: 'IN_DELIVERY' }, COMPANY);
    expect(h.inventory.applyStockMove).toHaveBeenCalledTimes(3);
  });

  it('refuses to cancel an order whose payment was already settled', async () => {
    const h = makeHarness({
      order: makeOrder({ status: 'COMPLETED' }),
      payment: { id: 'pay1', paidAt: new Date() },
    });
    await expect(
      h.service.update('o1', { status: 'CANCELLED' }, COMPANY)
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses to change items after stock was moved', async () => {
    const h = makeHarness({
      order: makeOrder({ status: 'COMPLETED' }),
      stockMoves: [{ reference: 'ORDER', referenceId: 'o1', type: 'OUT' }],
    });
    await expect(
      h.service.update(
        'o1',
        { items: [{ productId: 'p1', quantity: 1, unitPrice: 1, total: 1 }] },
        COMPANY
      )
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("does not find another company's order", async () => {
    const h = makeHarness({ order: makeOrder() });
    await expect(
      h.service.findById('o1', 'company-b', h.tx as any)
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
