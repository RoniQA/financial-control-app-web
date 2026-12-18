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

const users = {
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
      update: jest.fn().mockResolvedValue({}),
    },
    product: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn(({ where }) =>
        Promise.resolve(
          where.id === productOfB.id && where.companyId === productOfB.companyId
            ? productOfB
            : null
        )
      ),
    },
    payment: { findFirst: jest.fn().mockResolvedValue(null) },
    $transaction: jest.fn((fn) => fn(prisma)),
  };
  return prisma;
}

describe('API (e2e, Prisma mocked)', () => {
  let app: NestExpressApplication;
  let prisma: any;
  let http: ReturnType<typeof request>;

  // Login is rate-limited (10/min), so each user logs in once and tokens are reused.
  const tokens: Record<string, string> = {};
  const login = async (email: string) => {
    if (!tokens[email]) {
      const res = await http
        .post('/api/auth/login')
        .send({ email, password: PASSWORD })
        .expect(200);
      tokens[email] = res.body.accessToken;
    }
    return tokens[email];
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
    const res = await http
      .post('/api/auth/login')
      .send({ email: users.adminA.email, password: PASSWORD })
      .expect(200);
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.user).toEqual(
      expect.objectContaining({ id: 'admin-a', companyId: 'company-a' })
    );
    expect(JSON.stringify(res.body)).not.toMatch(
      /password|mfaSecret|should-never-leak/
    );
  });

  it('returns the role permissions on login', async () => {
    const res = await http
      .post('/api/auth/login')
      .send({ email: users.sellerA.email, password: PASSWORD })
      .expect(200);
    expect(res.body.user.role.permissions.financeiro).toBe('none');
    expect(res.body.user.role.isAdmin).toBe(false);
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
    const token = await login(users.sellerA.email);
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

  it('accepts PUT on payments (used by the frontend) as well as PATCH', async () => {
    const token = await login(users.sellerA.email);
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
