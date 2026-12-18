# Perfis e permissões de sub-usuários: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cada empresa tem perfis próprios com permissão por área (Nenhum / Ver / Ver e editar); o admin cadastra sub-usuários; a API recusa (403) o que o perfil não permite e a tela esconde o que não se pode usar.

**Architecture:** `roles` ganha `companyId`, `isAdmin` e `isSystem`. Um módulo puro (`common/permissions`) concentra áreas, níveis, parser e perfis prontos e é usado pelo guard, pelo cadastro, pelo seed e pela migração. `JwtStrategy` já recarrega o usuário a cada requisição; passa a trazer o perfil, e um `PermissionsGuard` por controller lê o decorator `@RequirePermission` / `@RequireAdmin` / `@AnyAuthenticated`. O frontend recebe `role` no login e no `/auth/profile` e usa um `can(area, nivel)` puro.

**Tech Stack:** NestJS 10, Prisma 5, PostgreSQL 16, Jest + supertest; React 18, Zustand, TanStack Query, react-hot-toast, Vitest.

**Spec:** [docs/superpowers/specs/2026-12-17-perfis-e-permissoes-design.md](../specs/2026-12-17-perfis-e-permissoes-design.md)

## Global Constraints

- Áreas (chaves exatas): `produtos`, `estoque`, `parceiros`, `pedidos`, `financeiro`, `relatorios`. Níveis: `none` < `view` < `edit`.
- Área ausente ou valor inválido no JSON gravado = `none`.
- Perfis prontos, nomes exatos: `Administrador` (isSystem, isAdmin, edit em tudo), `Financeiro`, `Estoque`, `Vendas`, `Somente consulta`, com a grade da tabela 6.3 do spec.
- Toda consulta de perfil/usuário filtra pelo `companyId` do token; perfil de outra empresa → 404.
- Mensagens ao usuário em português. Mensagem de 403: `Seu perfil não permite esta ação`.
- Nada de segurança só no frontend.
- Commits com `git -c user.name="Ronierison Costa" -c user.email=ronierisoncosta@gmail.com commit ...`, terminando com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Não fazer push sem autorização do usuário.
- Não ler `.env`/`.env.local` nem exibir segredos.
- Backend: `cd apps/backend`; testes com `npx jest <arquivo>`; tipos com `npx tsc --noEmit`. Frontend: `cd apps/frontend`; `npx vitest run`, `npx tsc --noEmit`, `npm run lint`.

## Review Focus

1. **Rota nova ou esquecida sem decorator de permissão** fica aberta a qualquer logado. Esperado: todo handler dos controllers de negócio declara `@RequirePermission`, `@RequireAdmin` ou `@AnyAuthenticated`. Teste de cobertura de metadados na Task 4.
2. **Último admin sai por um caminho indireto** (trocar o próprio perfil, desativar, excluir, ou apagar/rebaixar enquanto outro admin está inativo). Esperado: 400 em todos. Testes na Task 6.
3. **JSON de permissões legado ou corrompido** (ex.: o antigo `['*']`, `null`, `{produtos: 'admin'}`). Esperado: tudo `none`, nunca exceção nem acesso total. Teste na Task 1.
4. **Perfil alterado enquanto a pessoa está logada.** Esperado: a API já bloqueia na próxima requisição, e o 403 recarrega as permissões na tela, sem laço de recargas (`/auth/profile` fica fora do interceptor de 403). Verificação manual na Task 10, Step 4.
5. **Nome de perfil repetido na mesma empresa** (inclusive ao criar "partir de" com o mesmo nome). Esperado: 400 `Já existe um perfil com esse nome`, e não 500. Teste na Task 5.

---

## Estrutura de arquivos

**Backend (`apps/backend`)**
- Create `src/common/permissions/permissions.ts`: tipos, `AREAS`, `LEVELS`, `parsePermissions`, `hasLevel`, `DEFAULT_ROLES`, `defaultRolesData(companyId)`.
- Create `src/common/permissions/permissions.decorators.ts`: `RequirePermission`, `RequireAdmin`, `AnyAuthenticated` e as chaves de metadado.
- Create `src/common/permissions/permissions.guard.ts`: `PermissionsGuard`.
- Delete `src/common/guards/roles.guard.ts` e `roles.guard.spec.ts`, substituídos pelos arquivos acima.
- Modify `src/common/decorators/current-user.decorator.ts`: `AuthUser.role`.
- Modify `prisma/schema.prisma`, Create `prisma/migrations/20261217000000_company_roles/migration.sql`, Modify `prisma/seed.ts`.
- Create `src/modules/roles/` (module, controller, service, dto, spec).
- Modify `src/modules/users/*`, `src/modules/auth/*`, todos os controllers de negócio, `src/modules/reports/reports.service.ts`, `src/app.module.ts`, `src/app.e2e.spec.ts`.

**Frontend (`apps/frontend/src`)**
- Create `lib/permissions.ts` (+ `lib/permissions.test.ts`), `hooks/usePermissions.ts`, `pages/NoAccessPage.tsx`, `services/usersService.ts`, `services/rolesService.ts`, `components/settings/UsersTab.tsx`, `RolesTab.tsx`, `AccountTab.tsx`, `test/setup.ts`.
- Modify `stores/authStore.ts`, `services/api.ts`, `services/authService.ts`, `App.tsx`, `components/Layout.tsx`, as páginas de área, `components/ProductFormModal.tsx`, `pages/DashboardPage.tsx`, `pages/SettingsPage.tsx`.

---

### Task 1: Núcleo de permissões (backend)

**Files:**
- Create: `apps/backend/src/common/permissions/permissions.ts`
- Test: `apps/backend/src/common/permissions/permissions.spec.ts`

**Interfaces:**
- Produces:
  - `type Area = 'produtos'|'estoque'|'parceiros'|'pedidos'|'financeiro'|'relatorios'`
  - `type Level = 'none'|'view'|'edit'`
  - `type Permissions = Record<Area, Level>`
  - `const AREAS: readonly Area[]` e `const LEVELS: readonly Level[]`
  - `parsePermissions(raw: unknown): Permissions`: sempre devolve todas as áreas.
  - `hasLevel(perms: Permissions, area: Area, level: Level): boolean`
  - `const DEFAULT_ROLES: ReadonlyArray<{ name: string; description: string; permissions: Permissions; isAdmin: boolean; isSystem: boolean }>`: os 5 perfis da tabela 6.3, nesta ordem.
  - `const ADMIN_ROLE_NAME = 'Administrador'`
  - `defaultRolesData(companyId: string)`: o array acima com `companyId`, pronto para `createMany`.

- [ ] **Step 1: Escrever os testes**

```ts
describe('parsePermissions', () => {
  it('fills missing areas with none', () => {
    expect(parsePermissions({ produtos: 'edit' })).toEqual({
      produtos: 'edit', estoque: 'none', parceiros: 'none',
      pedidos: 'none', financeiro: 'none', relatorios: 'none',
    });
  });
  it.each([null, undefined, ['*'], 'edit', 42, { produtos: 'admin' }, { foo: 'edit' }])(
    'treats %p as no access', (raw) => {
      expect(Object.values(parsePermissions(raw)).every((l) => l === 'none')).toBe(true);
    });
});
describe('hasLevel', () => {
  const p = parsePermissions({ produtos: 'edit', estoque: 'view' });
  it('edit includes view', () => expect(hasLevel(p, 'produtos', 'view')).toBe(true));
  it('view is not edit', () => expect(hasLevel(p, 'estoque', 'edit')).toBe(false));
  it('none grants nothing', () => expect(hasLevel(p, 'financeiro', 'view')).toBe(false));
  it('anything satisfies none', () => expect(hasLevel(p, 'financeiro', 'none')).toBe(true));
});
describe('DEFAULT_ROLES', () => {
  it('matches the spec table', () => {
    const byName = Object.fromEntries(DEFAULT_ROLES.map((r) => [r.name, r]));
    expect(Object.keys(byName)).toEqual(['Administrador', 'Financeiro', 'Estoque', 'Vendas', 'Somente consulta']);
    expect(byName['Administrador']).toMatchObject({ isAdmin: true, isSystem: true });
    expect(Object.values(byName['Administrador'].permissions).every((l) => l === 'edit')).toBe(true);
    expect(byName['Estoque'].permissions).toEqual({ produtos: 'edit', estoque: 'edit', parceiros: 'view', pedidos: 'view', financeiro: 'none', relatorios: 'view' });
    expect(byName['Vendas'].permissions).toEqual({ produtos: 'view', estoque: 'view', parceiros: 'edit', pedidos: 'edit', financeiro: 'none', relatorios: 'view' });
    expect(byName['Financeiro'].permissions).toEqual({ produtos: 'view', estoque: 'view', parceiros: 'view', pedidos: 'view', financeiro: 'edit', relatorios: 'view' });
    expect(DEFAULT_ROLES.filter((r) => r.isAdmin)).toHaveLength(1);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.** Comando: `npx jest src/common/permissions/permissions.spec.ts`. Esperado: FAIL, módulo não encontrado.
- [ ] **Step 3: Implementar `permissions.ts`.** Sem dependências de Nest ou Prisma, porque o seed também importa este arquivo.
- [ ] **Step 4: Rodar e ver passar.** Mesmo comando. Esperado: PASS.
- [ ] **Step 5: Commit.** `feat(backend): permission areas, levels and default roles`.

---

### Task 2: Esquema, migração e seed

**Files:**
- Modify: `apps/backend/prisma/schema.prisma` (`Role`, `Company`)
- Create: `apps/backend/prisma/migrations/20261217000000_company_roles/migration.sql`
- Modify: `apps/backend/prisma/seed.ts`

**Interfaces:**
- Consumes: `DEFAULT_ROLES`, `defaultRolesData`, `ADMIN_ROLE_NAME` (Task 1).
- Produces: `Role { id, companyId, company, name, description?, permissions Json, isAdmin Boolean @default(false), isSystem Boolean @default(false), createdAt, updatedAt, users UserRole[], @@unique([companyId, name]) }` e `Company.roles Role[]`. Nome do índice único composto: `roles_companyId_name_key`.

- [ ] **Step 1: Alterar o `schema.prisma`.** Remover o `@unique` de `Role.name` e adicionar os campos acima. Adicionar a relação `Role.company` com `onDelete: Cascade` e `roles Role[]` em `Company`.
- [ ] **Step 2: Gerar a DDL.** Comando: `npx prisma migrate dev --create-only --name company_roles`. A DDL gerada fica como referência para os nomes de índice e FK. Renomear a pasta para `20261217000000_company_roles` e reescrever o `migration.sql` em 5 etapas, nesta ordem:
  1. `ADD COLUMN "companyId" TEXT` (nulo), `"isAdmin"` e `"isSystem"` (`BOOLEAN NOT NULL DEFAULT false`); `DROP INDEX "roles_name_key"`.
  2. `INSERT INTO roles ... SELECT gen_random_uuid()::text, c.id, d.* FROM companies c CROSS JOIN (VALUES ...) d(...)` com os 5 perfis e o JSON de permissões **idêntico** ao `DEFAULT_ROLES` (digitar o JSON por extenso).
  3. Tabela temporária `user_target(user_id, company_id, target)`. Calcular por usuário, com os papéis globais (`companyId IS NULL`), nesta precedência: `lower(name)='admin'` → `Administrador`; `upper(name)='FINANCEIRO'` → `Financeiro`; `'ESTOQUISTA'` → `Estoque`; `'VENDAS'` → `Vendas`; sem nada → `Somente consulta`. Depois, em cada empresa sem nenhum alvo `Administrador` entre usuários `isActive AND "deletedAt" IS NULL`, promover o usuário ativo de `createdAt` mais antigo (`DISTINCT ON ("companyId") ... ORDER BY "companyId", "createdAt"`). Em seguida, `DELETE FROM user_roles` e `INSERT INTO user_roles` ligando cada usuário ao perfil `target` da própria empresa.
  4. `DELETE FROM roles WHERE "companyId" IS NULL`.
  5. `ALTER COLUMN "companyId" SET NOT NULL`; FK para `companies(id)` `ON DELETE CASCADE`; `CREATE UNIQUE INDEX "roles_companyId_name_key" ON roles("companyId", name)`.
- [ ] **Step 3: Atualizar `seed.ts`.** Trocar a criação dos 4 papéis globais por `prisma.role.createMany({ data: defaultRolesData(company.id) })`. Atribuir ao admin do seed o perfil `Administrador` da empresa, buscado com `findFirst({ where: { companyId, name: ADMIN_ROLE_NAME } })`.
- [ ] **Step 4: Validar a migração num banco real com dados do modelo antigo.**
  - Criar o banco descartável `nova_agro_migtest` no Postgres local.
  - Aplicar só as migrações antigas.
  - Popular com o seed antigo (`git show develop:apps/backend/prisma/seed.ts`), mais:
    - uma empresa com usuário `VENDAS`;
    - uma empresa com usuário sem papel;
    - uma empresa cujo único admin está inativo.
  - Rodar `npx prisma migrate deploy` com `DATABASE_URL` apontando para esse banco, passada só na linha de comando e sem ler `.env`.
  - Conferir com SQL:
    - cada empresa tem 5 perfis;
    - todo usuário tem exatamente 1 linha em `user_roles`;
    - toda empresa com usuário ativo tem ≥1 admin ativo;
    - não sobrou perfil com `companyId` nulo.
  - Apagar o banco descartável.
- [ ] **Step 5: Aplicar no banco local de desenvolvimento.** Comandos: `npx prisma migrate deploy` e `npx prisma generate`. Esperado: sem erro. Login do seed continua funcionando depois da Task 3.
- [ ] **Step 6: Commit.** `feat(backend): company-scoped roles with data migration`.

---

### Task 3: Usuário autenticado com perfil, guard e decorators

**Files:**
- Create: `apps/backend/src/common/permissions/permissions.decorators.ts`, `permissions.guard.ts`
- Test: `apps/backend/src/common/permissions/permissions.guard.spec.ts`
- Delete: `apps/backend/src/common/guards/roles.guard.ts`, `roles.guard.spec.ts`
- Modify:
  - `src/common/decorators/current-user.decorator.ts`
  - `src/modules/users/users.service.ts` (`findActiveForAuth`)
  - `src/modules/auth/auth.service.ts` (`login`, `register`, `refreshToken`)
  - `src/modules/auth/auth.controller.ts` (`profile`)
  - `src/modules/users/users.controller.ts`, `backup/backup.controller.ts`, `companies/companies.controller.ts`: trocar `RolesGuard`/`@Roles('admin')` por `PermissionsGuard`/`@RequireAdmin()`.
  - `src/app.e2e.spec.ts`: o mock passa a devolver o perfil.

**Interfaces:**
- Consumes: Task 1, Task 2.
- Produces:
  - `AuthUser { id, email, firstName, lastName, companyId, role: AuthRole }`, sem o antigo `roles: string[]`.
  - `AuthRole { id: string; name: string; isAdmin: boolean; permissions: Permissions }`. Usuário sem vínculo recebe `{ id: '', name: '', isAdmin: false, permissions: tudo none }`.
  - `RequirePermission(area: Area | Area[], level: Level)`: um array significa "qualquer uma destas áreas".
  - `RequireAdmin()` e `AnyAuthenticated()`.
  - Chaves `PERMISSION_KEY`, `ADMIN_KEY`, `ANY_AUTH_KEY`.
  - `PermissionsGuard`: lê handler e depois classe, com `getAllAndOverride`. Sem metadado → permite. `ADMIN_KEY` → exige `role.isAdmin`. `PERMISSION_KEY` → exige `hasLevel` em pelo menos uma das áreas. Na falta, lança `ForbiddenException('Seu perfil não permite esta ação')`.
  - Login e `GET /auth/profile` devolvem `user: { id, email, firstName, lastName, companyId, role: AuthRole }`.

- [ ] **Step 1: Escrever os testes do guard.** Usar `Reflector` real e handlers dummy com cada decorator.
  - `@RequirePermission('produtos','edit')`: usuário com `view` → lança 403 com a mensagem; com `edit` → `true`.
  - `@RequirePermission(['produtos','pedidos','estoque'],'view')`: usuário só com `pedidos: 'view'` → `true`; com tudo `none` → 403.
  - `@RequireAdmin()`: `isAdmin: false` com edit em tudo → 403; `isAdmin: true` → `true`.
  - O decorator do handler sobrepõe o da classe: classe com `@RequireAdmin()` e handler com `@AnyAuthenticated()` → não-admin passa.
- [ ] **Step 2: Rodar e ver falhar.** Comando: `npx jest src/common/permissions`.
- [ ] **Step 3: Implementar decorators e guard.**
  - `findActiveForAuth` seleciona `roles: { take: 1, select: { role: { select: { id, name, isAdmin, permissions } } } }` e monta `role` com `parsePermissions`.
  - `register` cria, na mesma transação, `defaultRolesData(company.id)` e liga o usuário ao `Administrador`. Remover o upsert do papel global `admin`.
  - `login` devolve `user.role` lido com `findActiveForAuth`, sem novo formato de query.
  - Trocar todos os usos de `RolesGuard`/`Roles` (`grep -rn "RolesGuard\|@Roles(" src`). Apagar o arquivo antigo.
- [ ] **Step 4: Ajustar o e2e existente.**
  - `makePrisma.user.findFirst` passa a devolver `roles: [{ role: { id, name, isAdmin, permissions } }]` a partir de um campo `role` em cada usuário de teste.
  - `adminA`: Administrador. `sellerA`: Vendas, com permissões copiadas de `DEFAULT_ROLES`.
  - Novo caso: o login devolve `user.role.permissions.financeiro === 'none'` para `sellerA`.
- [ ] **Step 5: Rodar tudo.** Comandos: `npx jest` e `npx tsc --noEmit`. Esperado: PASS e sem erros de tipo.
- [ ] **Step 6: Commit.** `feat(backend): load role permissions on every request; PermissionsGuard`.

---

### Task 4: Aplicar permissões em todas as rotas e filtrar o painel

**Files:**
- Modify: os controllers `products`, `inventory`, `partners`, `orders`, `financial`, `invoices`, `fiscal`, `reports`, `warehouses`, `companies`, `auth` (só `profile`)
- Modify: `src/modules/reports/reports.service.ts` (`getDashboardData`)
- Test: `src/common/permissions/route-coverage.spec.ts`; casos novos em `src/app.e2e.spec.ts`

**Interfaces:**
- Consumes: decorators e guard da Task 3.
- Produces:
  - `getDashboardData(companyId: string, perms: Permissions)` só devolve cada campo se a regra for atendida:

    | Campos | Regra |
    |---|---|
    | `totalProducts`, `lowStockProducts` | `view` em produtos **ou** estoque |
    | `totalPartners` | `view` em parceiros |
    | `totalOrders`, `recentOrders` | `view` em pedidos |
    | `totalInvoices` | `view` em financeiro |

    Campo sem permissão fica **ausente** (não `0`), e a consulta correspondente não é executada.

- [ ] **Step 1: Escrever o teste de cobertura.**
  - Para cada controller da lista: instanciar `Reflector` e percorrer os métodos do prototype que têm metadado `path` (de `@nestjs/common/constants`).
  - Afirmar que cada um tem `PERMISSION_KEY`, `ADMIN_KEY` ou `ANY_AUTH_KEY` no handler ou na classe.
  - Afirmar também que a classe usa `PermissionsGuard` (metadado `__guards__`).
  - Exceções explícitas: `AuthController.login`, `register` e `refresh`, que são públicas.
- [ ] **Step 2: Escrever os casos e2e (matriz).**
  - Criar um usuário de teste por perfil pronto e casos `it.each` sobre a tabela abaixo. Esperado = 403 ou ≠403. Prisma está simulado, então "permitido" significa apenas "não 403".

    | Rota | Somente consulta | Vendas | Estoque | Financeiro |
    |---|---|---|---|---|
    | `GET /api/products` | ok | ok | ok | ok |
    | `POST /api/products` | 403 | 403 | ok | 403 |
    | `POST /api/inventory/stock-moves` | 403 | 403 | ok | 403 |
    | `GET /api/financial/payments` | ok | 403 | 403 | ok |
    | `POST /api/financial/payments` | 403 | 403 | 403 | ok |
    | `POST /api/orders` | 403 | ok | 403 | 403 |
    | `GET /api/partners` | ok | ok | ok | ok |
    | `DELETE /api/partners/x` | 403 | ok | 403 | 403 |
    | `GET /api/invoices` | ok | 403 | 403 | ok |
    | `GET /api/reports/sales` | ok | ok | ok | ok |
    | `GET /api/backup/export` | 403 | 403 | 403 | 403 |
    | `GET /api/warehouses` | ok | ok | ok | ok |

  - **Listas de apoio:** criar um perfil de teste só com `pedidos: 'view'`.
    - `GET /api/products` → não 403;
    - `GET /api/partners` → não 403;
    - `GET /api/products/sku/x` → 403.
  - **Painel:** um usuário só com `financeiro: 'edit'` chama `GET /api/reports/dashboard` → 200; o corpo tem `totalInvoices` e não tem `totalProducts` nem `recentOrders`.
  - Adicionar ao mock os métodos que as rotas usam, devolvendo vazio.
- [ ] **Step 3: Rodar e ver falhar.** Comando: `npx jest src/common/permissions/route-coverage.spec.ts src/app.e2e.spec.ts`.
- [ ] **Step 4: Decorar as rotas.** Usar `@UseGuards(JwtAuthGuard, PermissionsGuard)` em cada classe.

  | Rotas | Decorator |
  |---|---|
  | Leitura das rotas por área (tabela 6.5 do spec) | `view` na área |
  | Escrita das rotas por área | `edit` na área |
  | `GET /products`, `GET /products/:id` | `['produtos','pedidos','estoque'], 'view'` |
  | `GET /partners`, `GET /partners/:id` | `['parceiros','pedidos','financeiro'], 'view'` |
  | `GET /products/sku/:sku`, `GET /products/:id/stock` | `produtos, view` |
  | `financial/notifications/:id/approve` e `/reject` | `financeiro, edit` |
  | `reports/sales`, `purchases`, `inventory`, `financial` | `relatorios, view` |
  | `reports/dashboard` | `@AnyAuthenticated()`, passando `user.role.permissions` ao serviço |
  | `warehouses/*`, `GET companies/me`, `GET auth/profile` | `@AnyAuthenticated()` |

- [ ] **Step 5: Rodar tudo.** Comandos: `npx jest` e `npx tsc --noEmit`. Esperado: PASS.
- [ ] **Step 6: Commit.** `feat(backend): enforce area permissions on every business route`.

---

### Task 5: Módulo de perfis (`/roles`)

**Files:**
- Create: `src/modules/roles/roles.module.ts`, `roles.controller.ts`, `roles.service.ts`, `dto/create-role.dto.ts`, `dto/update-role.dto.ts`
- Test: `src/modules/roles/roles.service.spec.ts`
- Modify: `src/app.module.ts`

**Interfaces:**
- Consumes: `parsePermissions`, `AREAS`, `LEVELS` (Task 1); `RequireAdmin`, `PermissionsGuard` (Task 3).
- Produces:
  - **Saída de cada perfil (`RoleView`):** `{ id, name, description, permissions: Permissions, isAdmin, isSystem, userCount }`. `userCount` conta usuários com `deletedAt: null`.
  - **`CreateRoleDto`:**
    - `name`: string trim, 1–50;
    - `description?`: string ≤200;
    - `basedOn?`: string;
    - `permissions?`: objeto.
  - **`UpdateRoleDto`:** `name?`, `description?`, `permissions?`.
  - **Validação de `permissions`, estrita na escrita:** chaves ∈ `AREAS` e valores ∈ `LEVELS`, senão 400. Criar um validador `IsPermissionsMap` no próprio dto.
  - **Métodos de `RolesService`:**
    - `findAll(companyId): RoleView[]`, ordenado por `isSystem desc, name asc`;
    - `findOne(id, companyId): RoleView`, 404 se for de outra empresa;
    - `create(dto, companyId): RoleView`: com `basedOn`, parte das permissões desse perfil (404 se for de outra empresa) e aplica por cima as `permissions` do dto. Sempre grava `isAdmin: false` e `isSystem: false`;
    - `update(id, dto, companyId): RoleView`: perfil `isSystem` → 400 `O perfil Administrador não pode ser alterado`;
    - `remove(id, companyId): { id }`: `isSystem` → 400; em uso → 400 `Perfil em uso por N usuário(s)`;
    - nome duplicado na empresa (P2002) → 400 `Já existe um perfil com esse nome`.
  - **Rotas:** `GET/POST /roles`, `GET/PATCH/DELETE /roles/:id`, todas com `@RequireAdmin()`.

- [ ] **Step 1: Escrever os testes do serviço** (Prisma simulado).
  - `create` com `basedOn` do Estoque e `permissions: { financeiro: 'view' }` → grava Estoque com `financeiro: 'view'` e `isAdmin: false`.
  - `create` com `basedOn` do Administrador → `isAdmin: false`.
  - `basedOn` de outra empresa → 404.
  - `update` e `remove` do perfil de sistema → 400.
  - `remove` com 2 usuários → 400 com `2 usuário(s)`.
  - Nome duplicado → 400 com a mensagem.
  - `findAll` filtra por `companyId`.
- [ ] **Step 2: Rodar e ver falhar.** Comando: `npx jest src/modules/roles`.
- [ ] **Step 3: Implementar módulo, serviço, controller e DTOs. Registrar em `AppModule`.**
- [ ] **Step 4: Adicionar ao e2e.**
  - Vendas em `GET /api/roles` → 403.
  - Admin → 200.
  - `POST /api/roles` com `permissions: { produtos: 'tudo' }` → 400.
- [ ] **Step 5: Rodar tudo.** Comandos: `npx jest` e `npx tsc --noEmit`. Esperado: PASS.
- [ ] **Step 6: Commit.** `feat(backend): company roles CRUD with basedOn`.

---

### Task 6: Usuários com perfil, regras de proteção e troca de senha

**Files:**
- Modify: `src/modules/users/users.service.ts`, `users.controller.ts`, `dto/create-user.dto.ts`, `dto/update-user.dto.ts`
- Create: `src/modules/users/dto/reset-password.dto.ts`, `src/modules/auth/dto/change-password.dto.ts`
- Modify: `src/modules/auth/auth.controller.ts`, `auth.service.ts`
- Test: `src/modules/users/users.service.spec.ts` (estender), `src/modules/auth/auth.service.spec.ts` (criar se não existir)

**Interfaces:**
- Consumes: nada do `RolesService`; o serviço busca o perfil direto com `{ id: roleId, companyId }` → 404 `Perfil não encontrado`.
- Produces:
  - **`CreateUserDto`:** `email`, `password` (min 8), `firstName`, `lastName`, `phone?` e `roleId` (obrigatório). Sem `isActive`.
  - **`UpdateUserDto`:** `firstName?`, `lastName?`, `phone?`, `email?`, `roleId?`, `isActive?`. Sem `password`.
  - **`ResetPasswordDto`:** `{ password }` (min 8).
  - **`ChangePasswordDto`:** `{ currentPassword, newPassword }`; `newPassword` com min 8.
  - **Saída pública do usuário:** campos públicos atuais + `role: { id, name, isAdmin } | null`, no lugar de `roles`.
  - **Métodos de `UsersService`:**
    - `create(dto, companyId)`: cria o usuário e o `UserRole` em uma transação;
    - `update(id, dto, companyId, currentUserId)`;
    - `resetPassword(id, password, companyId)`: também zera `failedLogins` e `lockedUntil`;
    - `remove(id, companyId, currentUserId)`.
    - Remover `assignRole` e `removeRole`, e as rotas `:id/roles/:roleId`.
  - **`AuthService.changePassword(userId, dto)`:** senha atual errada → 400 `Senha atual incorreta`.
  - **Rotas:** `POST /users/:id/reset-password` (admin) e `PATCH /auth/me/password` (`@AnyAuthenticated`).
- **Regras** (o 400 usa a mensagem entre aspas):
  1. Mudar o próprio `roleId` ou `isActive` → 400 `Você não pode alterar o próprio perfil ou desativar a si mesmo`.
  2. Depois da mudança, a empresa precisa ter pelo menos 1 usuário ativo, não excluído, com perfil `isAdmin`. Caso contrário, 400 `A empresa precisa de pelo menos um administrador ativo`. Vale para:
     - trocar `roleId` de um admin para perfil não-admin;
     - `isActive: false` num admin;
     - `remove` de um admin.
  3. Para a regra 2, fazer a checagem e a escrita dentro de `prisma.$transaction`. A troca de perfil faz `deleteMany` + `create` em `user_roles`.

- [ ] **Step 1: Escrever os testes.**
  - `create` com `roleId` de outra empresa → 404; com `roleId` válido → cria o vínculo.
  - Admin muda o próprio `roleId` → 400 regra 1; desativa a si mesmo → 400 regra 1.
  - Com 2 admins ativos, desativar um → ok.
  - Com 1 admin ativo e outro admin **inativo**, trocar o perfil do ativo (por outro admin) para Vendas → 400 regra 2.
  - `remove` do único admin ativo, com `currentUserId` diferente (outro usuário qualquer) → 400 regra 2.
  - `resetPassword` grava hash ≠ senha e zera `failedLogins`.
  - `changePassword` com senha atual errada → 400; com a certa → grava hash novo.
- [ ] **Step 2: Rodar e ver falhar.** Comandos: `npx jest src/modules/users src/modules/auth`.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Adicionar ao e2e.**
  - Admin em `POST /api/users` com `roleId` inexistente → 404.
  - Vendas em `POST /api/users/x/reset-password` → 403.
  - `PATCH /api/auth/me/password` sem token → 401.
- [ ] **Step 5: Rodar tudo.** Comandos: `npx jest` e `npx tsc --noEmit`. Esperado: PASS.
- [ ] **Step 6: Commit.** `feat(backend): sub-users with one role, admin safeguards, password change`.

---

### Task 7: Permissões no frontend (estado, `can`, 403)

**Files:**
- Create: `apps/frontend/src/lib/permissions.ts`, `lib/permissions.test.ts`, `hooks/usePermissions.ts`, `test/setup.ts`
- Modify: `stores/authStore.ts`, `services/authService.ts`, `services/api.ts`, `App.tsx` (refresh ao abrir)

**Interfaces:**
- Consumes: formato `role` do login e do `/auth/profile` (Task 3).
- Produces:
  - **`lib/permissions.ts`:**
    - `Area`, `Level`, `Permissions` e `RoleInfo { id, name, isAdmin, permissions }`;
    - `AREA_LABELS: Record<Area, string>` = Produtos, Estoque, Parceiros, Pedidos, Financeiro, Relatórios;
    - `LEVEL_LABELS` = Nenhum, Ver, Ver e editar;
    - `can(role: RoleInfo | null | undefined, area: Area, level: Level): boolean`, com a mesma ordem de níveis do backend; `role` nulo → `false`.
  - **`authStore`:** `User` ganha `role: RoleInfo`; nova ação `setUser(user)`.
  - **`hooks/usePermissions()`:** devolve `{ role, isAdmin, can: (area, level) => boolean }`.
  - **`authService.refreshProfile(): Promise<void>`:** chama `GET /auth/profile` e faz `setUser`.

- [ ] **Step 1: Preparar os testes.** Criar `src/test/setup.ts` com `import '@testing-library/jest-dom'`; o `vitest.config.ts` já o referencia. Escrever `permissions.test.ts`:
  - `can(null, 'produtos', 'view') === false`;
  - `edit` inclui `view`;
  - `view` não inclui `edit`;
  - `none` nega `view`;
  - `isAdmin` não muda o resultado de `can` (a grade é que manda).
- [ ] **Step 2: Rodar e ver falhar.** Comando: `npx vitest run src/lib/permissions.test.ts`.
- [ ] **Step 3: Implementar.**
  - No `api.ts`, interceptor de resposta para 403 fora de `/auth/`:
    - `toast.error('Seu perfil não permite esta ação')`;
    - `refreshProfile()`, no máximo 1 em andamento (mesmo padrão `refreshing ??=`);
    - rejeitar o erro.
  - No `App.tsx`, `useEffect` que chama `refreshProfile()` uma vez quando `isAuthenticated`.
  - Sessão persistida antiga sem `role`: tratar como `null`; o refresh preenche.
- [ ] **Step 4: Rodar.** Comandos: `npx vitest run`, `npx tsc --noEmit` e `npm run lint`. Esperado: PASS e sem erros.
- [ ] **Step 5: Commit.** `feat(frontend): role permissions in auth state, can(), 403 handling`.

---

### Task 8: Menu, rotas e botões por permissão

**Files:**
- Create: `apps/frontend/src/pages/NoAccessPage.tsx`
- Modify:
  - `App.tsx`, `components/Layout.tsx`;
  - páginas `ProductsPage`, `InventoryPage`, `PartnersPage`, `OrdersPage`, `FinancialPage`, `ReportsPage`, `DashboardPage`;
  - `components/ProductFormModal.tsx`.

**Interfaces:**
- Consumes: `usePermissions` e `Area` (Task 7).
- Produces:
  - `protectedRoutes[i].area?: Area`, com o mapeamento:
    - `/products` → produtos;
    - `/inventory` → estoque;
    - `/partners` → parceiros;
    - `/orders` → pedidos;
    - `/financial` → financeiro;
    - `/reports` → relatorios;
    - dashboard e settings sem área.
  - Sem `view` na área → renderiza `NoAccessPage`, com título "Você não tem acesso a esta área" e link para o Dashboard.
  - `navigation[i].area?: Area`: itens sem `view` não aparecem.

- [ ] **Step 1: Rotas e menu.** Implementar `area` nas rotas e no menu e criar `NoAccessPage`.
- [ ] **Step 2: Botões nas páginas.** Em cada página de área, `const canEdit = can(area, 'edit')` esconde os botões de criar, editar, excluir, movimentar, aprovar e rejeitar, e a troca de status do pedido. Cada chamada de escrita listada no `grep` de `api.(post|patch|put|delete)` dessas páginas precisa ficar atrás de `canEdit`.
- [ ] **Step 3: Formulário de produto.** No `ProductFormModal`, o campo `initialQuantity` e a chamada `POST /inventory/stock-moves` só existem se `can('estoque','edit')`.
- [ ] **Step 4: Painel.** No `DashboardPage`, cada card só aparece quando o campo existe na resposta. Os gráficos (`SalesPurchaseCharts`) exigem `can('relatorios','view')`; o saldo exige `can('financeiro','view')` antes de chamar `/financial/balance`.
- [ ] **Step 5: Verificar.** Comandos: `npx tsc --noEmit`, `npm run lint` e `npx vitest run`. Esperado: PASS.
- [ ] **Step 6: Commit.** `feat(frontend): hide areas and actions the role cannot use`.

---

### Task 9: Configurações (Usuários, Perfis, Minha conta)

**Files:**
- Create:
  - `apps/frontend/src/services/usersService.ts`, `services/rolesService.ts`;
  - `components/settings/UsersTab.tsx`, `RolesTab.tsx`, `AccountTab.tsx`.
- Modify: `pages/SettingsPage.tsx`

**Interfaces:**
- Consumes: rotas das Tasks 5 e 6; `AREA_LABELS`, `LEVEL_LABELS`, `usePermissions`.
- Produces:
  - **`usersService`:**
    - `list()`;
    - `create({ email, password, firstName, lastName, phone?, roleId })`;
    - `update(id, { roleId?, isActive?, firstName?, lastName?, phone?, email? })`;
    - `resetPassword(id, password)`.
  - **`rolesService`:**
    - `list()`;
    - `create({ name, description?, basedOn?, permissions? })`;
    - `update(id, { name?, description?, permissions? })`;
    - `remove(id)`.
  - **`authService.changePassword(currentPassword, newPassword)`.**
  - Todos usam TanStack Query; mutações invalidam `['users']`/`['roles']` e mostram `toast.success`/`toast.error(apiErrorMessage(e, ...))`.

- [ ] **Step 1: Abas da página.** `SettingsPage` ganha uma barra de abas: Geral (Aparência + Notificações, como hoje), Minha conta, e, só para admin, Usuários, Perfis e Backup.
- [ ] **Step 2: Aba Usuários.** Tabela com nome, e-mail, perfil e situação (Badge). Ações:
  - Adicionar: modal com nome, sobrenome, e-mail, senha inicial e perfil (select);
  - Trocar perfil (select inline);
  - Desativar/Reativar;
  - Redefinir senha (modal).
  - Na linha do próprio usuário (`user.id === me.id`), as ações de perfil e desativar não aparecem.
- [ ] **Step 3: Aba Perfis.** Lista com nome, contagem de usuários e selo "Sistema".
  - "Novo perfil": nome e "partir de" (select com os perfis existentes).
  - Edição: grade de rádios Nenhum/Ver/Ver e editar por área, como no esboço 6.7 do spec.
  - Excluir, com confirmação.
  - O perfil de sistema aparece só para leitura.
- [ ] **Step 4: Aba Minha conta.** Senha atual, nova e confirmação. Validação de confirmação no cliente; mínimo 8.
- [ ] **Step 5: Verificar.** Comandos: `npx tsc --noEmit`, `npm run lint` e `npx vitest run`. Esperado: PASS.
- [ ] **Step 6: Commit.** `feat(frontend): settings tabs for users, roles and account`.

---

### Task 10: Verificação ponta a ponta

**Files:** nenhum novo. Correções que surgirem viram commits `fix(...)`.

- [ ] **Step 1: Suites completas.** Backend: `npx jest` e `npx tsc --noEmit`. Frontend: `npx vitest run`, `npx tsc --noEmit` e `npm run lint`. Build: `npm run build` na raiz. Esperado: tudo verde.
- [ ] **Step 2: Subir o app.** Comando: `npm run dev` na raiz, com o Postgres local já migrado. Logar com o admin do seed e, em Configurações:
  - criar 4 sub-usuários, um por perfil pronto (não-admin);
  - criar o perfil "Estoquista" a partir de Estoque, com `financeiro: view`.
- [ ] **Step 3: Testar cada perfil.** Logar com cada sub-usuário em outra janela anônima e conferir:
  - o menu;
  - a página "sem acesso" ao digitar a URL de uma área proibida;
  - a ausência de botões com `view`;
  - o formulário de pedido carregando produtos e clientes para Vendas.
- [ ] **Step 4: Mudar perfil com a pessoa logada.** Com o Vendas logado, o admin troca o perfil dele para Somente consulta. A próxima ação de escrita do Vendas deve dar o aviso de 403 e, em seguida, o menu e os botões se ajustam.
- [ ] **Step 5: Regras de proteção.**
  - Tentar desativar o próprio admin → mensagem de erro.
  - Excluir um perfil em uso → mensagem com a contagem.
  - Desativar um sub-usuário logado → a próxima requisição dele leva ao login.
- [ ] **Step 6: Registrar.** Anotar o resultado no claude-mem (`work_state_write`, lista `perfis-permissoes`). Commitar as correções, se houver.
