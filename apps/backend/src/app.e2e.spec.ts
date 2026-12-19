/**
 * Boots the real AppModule (all modules, guards, pipes, filters and routes) with
 * the production HTTP setup, replacing only Prisma with an in-memory double.
 * Catches wiring errors that unit tests cannot: DI, route paths, guards, limits.
 */
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as bcrypt from 'bcryptjs';
import * as request from 'supertest';
import { DEFAULT_ROLES } from './common/permissions/permissions';

process.env.JWT_SECRET = 'a'.repeat(40);
process.env.JWT_REFRESH_SECRET = 'b'.repeat(40);
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test';
process.env.NODE_ENV = 'test';

// Imported after the env is set: ConfigModule validates it at import time.
/* eslint-disable @typescript-eslint/no-var-requires */
const { AppModule } = require('./app.module');
const { configureApp } = require('./app.setup');
const { PrismaService } = require('./database/prisma.service');
/* eslint-enable @typescript-eslint/no-var-requires */

const PASSWORD = 'senha-forte-123';

const roleOf = (name: string) => {
  const def = DEFAULT_ROLES.find((r) => r.name === name)!;
  return {
    id: `role-${name}`,
    name: def.name,
    isAdmin: def.isAdmin,
    permissions: { ...def.permissions },
  };
};

const users: Record<string, ReturnType<typeof makeUser>> = {
  adminA: {
    id: 'admin-a',
    email: 'admin@a.com',
    firstName: 'Ana',
    lastName: 'A',
    companyId: 'company-a',
    isActive: true,
    deletedAt: null,
    failedLogins: 0,
    lockedUntil: null,
    role: roleOf('Administrador'),
  },
  sellerA: {
    id: 'seller-a',
    email: 'seller@a.com',
    firstName: 'Beto',
    lastName: 'A',
    companyId: 'company-a',
    isActive: true,
    deletedAt: null,
    failedLogins: 0,
    lockedUntil: null,
    role: roleOf('Vendas'),
  },
};
const makeUser = (id: string, role: any) => ({
  id,
  email: `${id}@a.com`,
  firstName: id,
  lastName: 'A',
  companyId: 'company-a',
  isActive: true,
  deletedAt: null,
  failedLogins: 0,
  lockedUntil: null,
  role,
});
const customRole = (name: string, only: Record<string, string>) => ({
  id: `role-${name}`,
  name,
  isAdmin: false,
  permissions: {
    produtos: 'none',
    estoque: 'none',
    parceiros: 'none',
    pedidos: 'none',
    financeiro: 'none',
    relatorios: 'none',
    ...only,
  },
});
Object.assign(users, {
  viewerA: makeUser('viewer-a', roleOf('Somente consulta')),
  stockA: makeUser('stock-a', roleOf('Estoque')),
  financeA: makeUser('finance-a', roleOf('Financeiro')),
  ordersOnlyA: makeUser(
    'orders-only-a',
    customRole('So pedidos', { pedidos: 'view' })
  ),
  financeEditOnlyA: makeUser(
    'finance-edit-a',
    customRole('So financeiro', { financeiro: 'edit' })
  ),
});

const productOfB = {
  id: 'product-b',
  companyId: 'company-b',
  name: 'Produto da B',
  deletedAt: null,
};

function makePrisma(passwordHash: string) {
  const all = Object.values(users);
  const prisma: any = {
    user: {
      findFirst: jest.fn(({ where }) => {
        const user = all.find((u) =>
          where.id ? u.id === where.id : u.email === where.email
        );
        if (!user || (where.companyId && where.companyId !== user.companyId))
          return Promise.resolve(null);
        return Promise.resolve({
          ...user,
          password: passwordHash,
          mfaSecret: 'should-never-leak',
          roles: [{ role: user.role }],
        });
      }),
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(null),
      update: jest.fn().mockResolvedValue({}),
    },
    product: {
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(7),
      findFirst: jest.fn(({ where }) =>
        Promise.resolve(
          where.id === productOfB.id && where.companyId === productOfB.companyId
            ? productOfB
            : null
        )
      ),
    },
    payment: {
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
    },
    partner: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
      count: jest.fn().mockResolvedValue(0),
    },
    order: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
      count: jest.fn().mockResolvedValue(0),
    },
    invoice: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
      count: jest.fn().mockResolvedValue(3),
    },
    role: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn(({ data }) => Promise.resolve({ id: 'new', ...data })),
    },
    stock: { findMany: jest.fn().mockResolvedValue([]) },
    stockMove: { findMany: jest.fn().mockResolvedValue([]) },
    warehouse: { findMany: jest.fn().mockResolvedValue([]) },
    $transaction: jest.fn((fn) => fn(prisma)),
  };
  return prisma;
}

describe('API (e2e, Prisma mocked)', () => {
  let app: NestExpressApplication;
  let prisma: any;
  let http: ReturnType<typeof request>;

  // Login is rate-limited (10/min), so each user logs in once and tokens are reused.
  const bodies: Record<string, any> = {};
  const login = async (email: string) => {
    if (!bodies[email]) {
      const res = await http
        .post('/api/auth/login')
        .send({ email, password: PASSWORD })
        .expect(200);
      bodies[email] = res.body;
    }
    return bodies[email].accessToken as string;
  };

  beforeAll(async () => {
    prisma = makePrisma(await bcrypt.hash(PASSWORD, 4));
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({
      logger: false,
    });
    configureApp(app);
    await app.init();
    http = request(app.getHttpServer());
  });

  afterAll(() => app?.close());

  it('serves /health outside the /api prefix', async () => {
    const res = await http.get('/health').expect(200);
    expect(res.body.status).toBe('ok');
  });

  it('requires a token on business routes', async () => {
    await http.get('/api/products').expect(401);
  });

  it('logs in without returning the password hash', async () => {
    await login(users.adminA.email);
    const res = { body: bodies[users.adminA.email] };
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.user).toEqual(
      expect.objectContaining({ id: 'admin-a', companyId: 'company-a' })
    );
    expect(JSON.stringify(res.body)).not.toMatch(
      /password|mfaSecret|should-never-leak/
    );
  });

  it('returns the role permissions on login', async () => {
    await login(users.sellerA.email);
    const res = { body: bodies[users.sellerA.email] };
    expect(res.body.user.role.permissions.financeiro).toBe('none');
    expect(res.body.user.role.isAdmin).toBe(false);
  });

  it('has no public sign-up route', async () => {
    const res = await http.post('/api/auth/register').send({
      email: 'novo@x.com',
      password: 'Senha1234',
      firstName: 'N',
      lastName: 'X',
      companyName: 'Nova',
    });
    expect(res.status).toBe(404);
  });

  it('rejects a wrong password with 401', async () => {
    await http
      .post('/api/auth/login')
      .send({ email: users.adminA.email, password: 'errada-123' })
      .expect(401);
  });

  it('scopes listings to the company in the token', async () => {
    const token = await login(users.sellerA.email);
    await http
      .get('/api/products')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(prisma.product.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ companyId: 'company-a' }),
      })
    );
  });

  it("returns 404 for another company's record", async () => {
    const token = await login(users.sellerA.email);
    await http
      .get(`/api/products/${productOfB.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
  });

  it('rejects companyId in the request body', async () => {
    const token = await login(users.adminA.email);
    const res = await http
      .post('/api/products')
      .set('Authorization', `Bearer ${token}`)
      .send({ sku: 'X', name: 'X', unit: 'UN', companyId: 'company-b' })
      .expect(400);
    expect(JSON.stringify(res.body.message)).toMatch(/companyId/);
  });

  it('restricts user management to admins and never exposes secrets', async () => {
    const sellerToken = await login(users.sellerA.email);
    await http
      .get('/api/users')
      .set('Authorization', `Bearer ${sellerToken}`)
      .expect(403);

    const adminToken = await login(users.adminA.email);
    await http
      .get('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const { select } = prisma.user.findMany.mock.calls.at(-1)[0];
    expect(select.password).toBeUndefined();
    expect(select.mfaSecret).toBeUndefined();
  });

  it('restricts role management to admins and validates permissions', async () => {
    const sellerToken = await login(users.sellerA.email);
    await http
      .get('/api/roles')
      .set('Authorization', `Bearer ${sellerToken}`)
      .expect(403);

    const adminToken = await login(users.adminA.email);
    await http
      .get('/api/roles')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    await http
      .post('/api/roles')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Novo', permissions: { produtos: 'tudo' } })
      .expect(400);
    await http
      .post('/api/roles')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Novo', permissions: { inexistente: 'view' } })
      .expect(400);
  });

  it('does not accept isAdmin when updating a role', async () => {
    const adminToken = await login(users.adminA.email);
    await http
      .patch('/api/roles/qualquer')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isAdmin: false })
      .expect(400);
  });

  it('returns 404 when creating a user with a role that does not exist', async () => {
    const token = await login(users.adminA.email);
    const res = await http
      .post('/api/users')
      .set('Authorization', `Bearer ${token}`)
      .send({
        email: 'novo@a.com',
        password: 'senha-inicial-1',
        firstName: 'Novo',
        lastName: 'A',
        roleId: 'role-inexistente',
      })
      .expect(404);
    expect(res.body.message).toBe('Perfil não encontrado');
  });

  it('restricts password reset to admins', async () => {
    const token = await login(users.sellerA.email);
    await http
      .post('/api/users/x/reset-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ password: 'nova-senha-1' })
      .expect(403);
  });

  it('requires a token to change the own password', async () => {
    await http
      .patch('/api/auth/me/password')
      .send({ currentPassword: PASSWORD, newPassword: 'nova-senha-1' })
      .expect(401);
  });

  it('rejects a wrong current password on the own password change', async () => {
    const token = await login(users.sellerA.email);
    const res = await http
      .patch('/api/auth/me/password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'errada-123', newPassword: 'nova-senha-1' })
      .expect(400);
    expect(res.body.message).toBe('Senha atual incorreta');
  });

  it('accepts PUT on payments (used by the frontend) as well as PATCH', async () => {
    const token = await login(users.adminA.email);
    for (const method of ['put', 'patch'] as const) {
      const res = await http[method]('/api/financial/payments/missing')
        .set('Authorization', `Bearer ${token}`)
        .send({ amount: 10 })
        .expect(404);
      expect(res.body.message).toBe('Pagamento não encontrado');
    }
  });

  it('accepts backup files larger than the default 100kb body limit', async () => {
    const token = await login(users.adminA.email);
    const res = await http
      .post('/api/backup/import')
      .set('Authorization', `Bearer ${token}`)
      .send({ version: '9.0', data: { padding: 'x'.repeat(300_000) } })
      .expect(400);
    expect(res.body.message).toBe('Versão de backup não suportada');
  });

  describe('permission matrix', () => {
    const profiles = {
      viewer: users.viewerA.email,
      seller: users.sellerA.email,
      stock: users.stockA.email,
      finance: users.financeA.email,
    } as const;
    type P = keyof typeof profiles;
    const OK = true;
    const NO = false;
    // [method, path, viewer, seller, stock, finance] ; true = not 403
    const matrix: [string, string, boolean, boolean, boolean, boolean][] = [
      ['get', '/api/products', OK, OK, OK, OK],
      ['post', '/api/products', NO, NO, OK, NO],
      ['post', '/api/inventory/stock-moves', NO, NO, OK, NO],
      ['get', '/api/financial/payments', OK, NO, NO, OK],
      ['post', '/api/financial/payments', NO, NO, NO, OK],
      ['post', '/api/orders', NO, OK, NO, NO],
      ['get', '/api/partners', OK, OK, OK, OK],
      ['delete', '/api/partners/x', NO, OK, NO, NO],
      ['get', '/api/invoices', OK, NO, NO, OK],
      ['get', '/api/reports/sales', OK, OK, OK, OK],
      ['get', '/api/backup/export', NO, NO, NO, NO],
      ['get', '/api/warehouses', OK, OK, OK, OK],
    ];
    const cases = matrix.flatMap(([method, path, ...expected]) =>
      (Object.keys(profiles) as P[]).map(
        (profile, i) => [method, path, profile, expected[i]] as const
      )
    );

    it.each(cases)(
      '%s %s as %s -> allowed=%s',
      async (method, path, profile, allowed) => {
        const token = await login(profiles[profile]);
        const res = await (http as any)
          [method](path)
          .set('Authorization', `Bearer ${token}`)
          .send({});
        if (allowed) expect(res.status).not.toBe(403);
        else expect(res.status).toBe(403);
      }
    );

    it('opens the support lists to a profile with only orders view', async () => {
      const token = await login(users.ordersOnlyA.email);
      const get = (path: string) =>
        http.get(path).set('Authorization', `Bearer ${token}`);
      expect((await get('/api/products')).status).not.toBe(403);
      expect((await get('/api/partners')).status).not.toBe(403);
      expect((await get('/api/products/sku/x')).status).toBe(403);
    });

    it('filters the dashboard by the profile permissions', async () => {
      const token = await login(users.financeEditOnlyA.email);
      const res = await http
        .get('/api/reports/dashboard')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(res.body.totals.invoices).toBe(3);
      expect(res.body.totals).not.toHaveProperty('products');
      expect(res.body.totals).not.toHaveProperty('orders');
      expect(res.body).not.toHaveProperty('recentOrders');
      expect(res.body).not.toHaveProperty('lowStockProducts');
    });
  });

  it('rate-limits the login route', async () => {
    const attempts = await Promise.all(
      Array.from({ length: 12 }, () =>
        http
          .post('/api/auth/login')
          .send({ email: 'nobody@x.com', password: 'whatever-1' })
      )
    );
    expect(attempts.map((r) => r.status)).toContain(429);
  });
});
