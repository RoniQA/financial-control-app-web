import { NotFoundException } from '@nestjs/common';
import {
  InventoryService,
  InsufficientStockException,
} from './inventory.service';

const COMPANY = 'company-a';

function makeTx(
  overrides: {
    product?: any;
    warehouse?: any;
    stock?: any;
    updateManyCount?: number;
  } = {}
) {
  return {
    product: {
      findFirst: jest
        .fn()
        .mockResolvedValue(
          'product' in overrides
            ? overrides.product
            : { id: 'p1', name: 'Bomba' }
        ),
    },
    warehouse: {
      findFirst: jest
        .fn()
        .mockResolvedValue(
          'warehouse' in overrides ? overrides.warehouse : { id: 'w1' }
        ),
    },
    stock: {
      findFirst: jest.fn().mockResolvedValue(overrides.stock ?? null),
      updateMany: jest
        .fn()
        .mockResolvedValue({ count: overrides.updateManyCount ?? 1 }),
      update: jest.fn().mockResolvedValue({}),
      create: jest.fn().mockResolvedValue({}),
    },
    stockMove: {
      create: jest
        .fn()
        .mockImplementation(({ data }) =>
          Promise.resolve({ id: 'move', ...data })
        ),
    },
  };
}

const move = (type: string, quantity: number) => ({
  type,
  quantity,
  productId: 'p1',
  warehouseId: 'w1',
});

describe('InventoryService.applyStockMove', () => {
  const service = new InventoryService({} as any);

  it('rejects a product from another company', async () => {
    const tx = makeTx({ product: null });
    await expect(
      service.applyStockMove(tx as any, move('IN', 1), COMPANY)
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(tx.product.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ companyId: COMPANY }),
      })
    );
    expect(tx.stockMove.create).not.toHaveBeenCalled();
  });

  it('rejects a warehouse from another company', async () => {
    const tx = makeTx({ warehouse: null });
    await expect(
      service.applyStockMove(tx as any, move('IN', 1), COMPANY)
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('OUT uses a conditional decrement and succeeds when stock is enough', async () => {
    const tx = makeTx({ stock: { id: 's1', quantity: 10 } });
    await service.applyStockMove(tx as any, move('OUT', 4), COMPANY);
    expect(tx.stock.updateMany).toHaveBeenCalledWith({
      where: { id: 's1', quantity: { gte: 4 } },
      data: { quantity: { decrement: 4 } },
    });
    expect(tx.stockMove.create).toHaveBeenCalled();
  });

  it('OUT throws InsufficientStock instead of silently clamping to zero', async () => {
    const tx = makeTx({ stock: { id: 's1', quantity: 2 }, updateManyCount: 0 });
    await expect(
      service.applyStockMove(tx as any, move('OUT', 5), COMPANY)
    ).rejects.toBeInstanceOf(InsufficientStockException);
    expect(tx.stockMove.create).not.toHaveBeenCalled();
  });

  it('OUT without any stock record is insufficient', async () => {
    const tx = makeTx({ stock: null });
    await expect(
      service.applyStockMove(tx as any, move('OUT', 1), COMPANY)
    ).rejects.toBeInstanceOf(InsufficientStockException);
  });

  it('IN increments an existing balance', async () => {
    const tx = makeTx({ stock: { id: 's1', quantity: 3 } });
    await service.applyStockMove(tx as any, move('IN', 2), COMPANY);
    expect(tx.stock.update).toHaveBeenCalledWith({
      where: { id: 's1' },
      data: { quantity: { increment: 2 } },
    });
  });

  it('IN creates the balance when none exists', async () => {
    const tx = makeTx({ stock: null });
    await service.applyStockMove(tx as any, move('IN', 2), COMPANY);
    expect(tx.stock.create).toHaveBeenCalledWith({
      data: {
        productId: 'p1',
        warehouseId: 'w1',
        batch: null,
        serial: null,
        quantity: 2,
      },
    });
  });

  it('ADJUSTMENT sets the absolute balance', async () => {
    const tx = makeTx({ stock: { id: 's1', quantity: 3 } });
    await service.applyStockMove(tx as any, move('ADJUSTMENT', 7), COMPANY);
    expect(tx.stock.update).toHaveBeenCalledWith({
      where: { id: 's1' },
      data: { quantity: 7 },
    });
  });
});
