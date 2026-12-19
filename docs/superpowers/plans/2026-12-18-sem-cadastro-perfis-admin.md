# Sem cadastro público e perfis de administrador — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove public sign-up (UI and API) and let admins create admin-type profiles.

**Architecture:** Backend drops `POST /auth/register`; `RolesService.create` accepts `isAdmin` and forces full `edit` permissions for admin roles; admin roles keep their grid locked on update. Frontend drops the register page/link and adds an "admin profile" checkbox to the new-role modal, locking the grid for admin roles.

**Tech Stack:** NestJS 10 + Prisma 5 + Jest/supertest (backend, `apps/backend`); React 18 + TanStack Query + Vitest (frontend, `apps/frontend`).

**Spec:** `docs/superpowers/specs/2026-12-18-sem-cadastro-perfis-admin-design.md`

## Global Constraints

- Branch: `feature/admin-only-onboarding` (already created from `develop`).
- User-facing text in Portuguese (pt-BR), files saved as UTF-8.
- Admin profile = every area at `edit`; `isAdmin` is set only at creation and never changes afterwards.
- The system role "Administrador" (`isSystem`) stays non-editable and non-removable.
- Commit identity: `git -c user.name="Ronierison Costa" -c user.email=ronierisoncosta@gmail.com commit`, message ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. No push.
- Verify each task with: backend `cd apps/backend && npx jest && npx tsc --noEmit`; frontend `cd apps/frontend && npx vitest run && npx tsc --noEmit`.

## Review Focus

1. An old browser tab still posting to `/auth/register` → must get 404, never create a company (Task 1 e2e test).
2. Creating an admin role while also sending a restricted `permissions` map or a `basedOn` → still all `edit` (Task 2 test).
3. `PATCH /roles/:id` with `isAdmin: false` on an admin role (attempt to demote) → 400 via `forbidNonWhitelisted` (Task 2 e2e test).
4. `PATCH` of a custom admin role with `permissions` → grid unchanged, name/description still saved (Task 2 test).
5. The last active admin holding a *custom* admin role being demoted/deactivated → blocked like the system admin (Task 2 users test).

---

### Task 1: Backend — remove public registration

**Files:**
- Modify: `apps/backend/src/modules/auth/auth.controller.ts` (drop the `@Post('register')` handler and the `RegisterDto` import)
- Modify: `apps/backend/src/modules/auth/auth.service.ts` (drop `register()`, the `RegisterDto` import, and `defaultRolesData`/`ADMIN_ROLE_NAME` imports if they become unused)
- Delete: `apps/backend/src/modules/auth/dto/register.dto.ts`
- Modify: `apps/backend/src/common/permissions/route-coverage.spec.ts:51` (remove `'AuthController.register'`)
- Modify: `apps/backend/src/modules/companies/companies.controller.ts:18` (comment: companies are created by the seed, not by sign-up)
- Test: `apps/backend/src/app.e2e.spec.ts`

**Interfaces:**
- Produces: no `/api/auth/register` route. `login`, `refresh`, `profile`, `me/password` unchanged.

- [ ] **Step 1: Write the failing e2e test** in `app.e2e.spec.ts`, inside `describe('API (e2e, Prisma mocked)')`:

```ts
it('has no public sign-up route', async () => {
  const res = await http.post('/api/auth/register').send({
    email: 'novo@x.com', password: 'Senha1234', firstName: 'N', lastName: 'X', companyName: 'Nova',
  });
  expect(res.status).toBe(404);
  expect(prisma.company.create).not.toHaveBeenCalled();
});
```
(Use the same `prisma` mock handle and route prefix the other tests in this file use; if the mock has no `company.create`, assert only the status.)

- [ ] **Step 2: Run it, expect FAIL** — `cd apps/backend && npx jest src/app.e2e.spec.ts -t "public sign-up"` → status is not 404.
- [ ] **Step 3: Remove the handler, service method, DTO, coverage entry; fix the comment.**
- [ ] **Step 4: Run full backend checks** — `npx jest` all pass, `npx tsc --noEmit` clean.
- [ ] **Step 5: Commit** — `feat(backend): remove public sign-up; companies come from the seed`.

---

### Task 2: Backend — admin profiles

**Files:**
- Modify: `apps/backend/src/common/permissions/permissions.ts:27` (export the existing `all` helper as `export const allAreasAt = (level: Level): Permissions => ...`; update its internal uses)
- Modify: `apps/backend/src/modules/roles/dto/create-role.dto.ts` (add `isAdmin?: boolean` with `@IsOptional() @IsBoolean()`, ApiProperty `required: false`)
- Modify: `apps/backend/src/modules/roles/roles.service.ts` (`create`, `update`)
- Test: `apps/backend/src/modules/roles/roles.service.spec.ts`, `apps/backend/src/modules/users/users.service.spec.ts`, `apps/backend/src/app.e2e.spec.ts`

**Interfaces:**
- Consumes: Task 1 nothing.
- Produces: `POST /roles` accepts `{ name, description?, basedOn?, permissions?, isAdmin?: boolean }`. Role view already exposes `isAdmin`/`isSystem`. `UpdateRoleDto` unchanged (so `isAdmin` in a PATCH → 400).

- [ ] **Step 1: Write failing tests** in `roles.service.spec.ts`:
  - `it('creates an admin role with every area at edit, ignoring permissions and basedOn')` — `service.create({ name: 'Gerente', isAdmin: true, basedOn: 'r-Estoque', permissions: { financeiro: 'none' } } as any, 'company-a')` → `data` matches `{ isAdmin: true, isSystem: false }` and `data.permissions` equals all six areas `'edit'`; `prisma.role.findFirst` not called (basedOn ignored).
  - `it('keeps an admin role grid on update but saves name and description')` — `prisma.role.findFirst` resolves a custom admin row (`isAdmin: true, isSystem: false`, all edit); `service.update('r-x', { name: 'Diretoria', description: 'd', permissions: { produtos: 'none' } } as any, 'company-a')` → update `data` is `{ name: 'Diretoria', description: 'd' }` (no `permissions` key).
  - Keep the existing `'basedOn the Administrador still yields isAdmin false'` test passing.
- [ ] **Step 2: Write failing test** in `users.service.spec.ts` next to `'rejects demoting the only active admin'`: `it('treats a custom admin role as admin for the last-admin rule')` — current user's role `{ isAdmin: true, isSystem: false, name: 'Gerente' }`, no other active admin, changing to a non-admin role → rejects with the same exception as the existing test. (This may already pass; it pins the behavior.)
- [ ] **Step 3: Write e2e test** in `app.e2e.spec.ts`: `it('does not accept isAdmin when updating a role')` — as admin, `PATCH /api/roles/<id>` with `{ isAdmin: false }` → 400.
- [ ] **Step 4: Run, expect the two roles tests to FAIL** — `npx jest roles.service -t admin`.
- [ ] **Step 5: Implement.** `create`: if `dto.isAdmin`, skip `basedOn` lookup and set `permissions = allAreasAt('edit')`, `isAdmin: true`; otherwise current behavior with `isAdmin: false`. `update`: if `current.isAdmin`, do not apply `dto.permissions`.
- [ ] **Step 6: Run full backend checks** — `npx jest` all pass, `npx tsc --noEmit` clean.
- [ ] **Step 7: Commit** — `feat(backend): admins can create admin profiles`.

---

### Task 3: Frontend — remove sign-up

**Files:**
- Delete: `apps/frontend/src/pages/RegisterPage.tsx`
- Modify: `apps/frontend/src/App.tsx:10,58` (drop import and `/register` route)
- Modify: `apps/frontend/src/pages/LoginPage.tsx:~105-115` (drop the "Criar conta"/`/register` link block)
- Modify: `apps/frontend/src/services/authService.ts:15-31` (drop `RegisterRequest` and `register`)
- Modify: `apps/frontend/src/services/api.ts:24` (`CREDENTIAL_URLS = ['/auth/login', '/auth/refresh']`)
- Test: `apps/frontend/src/services/api.test.ts:7`, new `apps/frontend/src/pages/LoginPage.test.tsx`

**Interfaces:**
- Produces: no `/register` route; unknown routes fall back to the app's existing catch-all.

- [ ] **Step 1: Write failing tests.**
  - `api.test.ts`: change line 7 to `expect(isCredentialCall('/auth/register')).toBe(false)`.
  - `LoginPage.test.tsx`: render `<LoginPage />` inside `MemoryRouter` (and `QueryClientProvider` if it needs one) and assert `expect(screen.queryByRole('link', { name: /criar|cadastr/i })).toBeNull()` and `expect(document.querySelector('a[href="/register"]')).toBeNull()`.
- [ ] **Step 2: Run, expect FAIL** — `cd apps/frontend && npx vitest run src/services/api.test.ts src/pages/LoginPage.test.tsx`.
- [ ] **Step 3: Remove page, route, link, service method, credential URL.**
- [ ] **Step 4: Run full frontend checks** — `npx vitest run` all pass, `npx tsc --noEmit` clean, `npx eslint src/App.tsx src/pages/LoginPage.tsx src/services` clean.
- [ ] **Step 5: Commit** — `feat(frontend): login screen without sign-up`.

---

### Task 4: Frontend — admin profiles in Configurações → Perfis

**Files:**
- Modify: `apps/frontend/src/services/rolesService.ts:14-19` (`CreateRoleInput` gains `isAdmin?: boolean`)
- Modify: `apps/frontend/src/lib/settingsForms.ts` (two helpers below)
- Modify: `apps/frontend/src/components/settings/RolesTab.tsx` (list badge, `RoleGrid`, `NewRoleModal`)
- Test: `apps/frontend/src/lib/settingsForms.test.ts`

**Interfaces:**
- Consumes: Task 2 `POST /roles` with `isAdmin`.
- Produces:
  - `newRolePayload(name: string, basedOn: string, isAdmin: boolean): CreateRoleInput` — trims name; when `isAdmin` returns `{ name, isAdmin: true }` (no `basedOn`); otherwise `{ name, basedOn: basedOn || undefined }`.
  - `isGridLocked(role: Pick<CompanyRole, 'isAdmin' | 'isSystem'>): boolean` — `true` when `isSystem || isAdmin`.

- [ ] **Step 1: Write failing tests** in `settingsForms.test.ts`:
  - `newRolePayload('  Gerente ', 'r-1', true)` → `{ name: 'Gerente', isAdmin: true }`.
  - `newRolePayload('Caixa', 'r-1', false)` → `{ name: 'Caixa', basedOn: 'r-1' }`; `newRolePayload('Caixa', '', false)` → `{ name: 'Caixa', basedOn: undefined }`.
  - `isGridLocked({ isAdmin: true, isSystem: false })` → `true`; `({ isAdmin: false, isSystem: true })` → `true`; `({ isAdmin: false, isSystem: false })` → `false`.
- [ ] **Step 2: Run, expect FAIL** — `npx vitest run src/lib/settingsForms.test.ts`.
- [ ] **Step 3: Implement helpers and UI.**
  - `NewRoleModal`: checkbox labelled `Perfil de administrador (acesso total)`; when checked, hide the "baseado em" select and show `Acesso total a todas as áreas, incluindo usuários e perfis.`; submit with `newRolePayload`.
  - List: for `r.isAdmin && !r.isSystem` show `<Badge size="sm" variant="info">Admin</Badge>`; keep the "Sistema" badge for the system role.
  - `RoleGrid`: permissions read-only when `isGridLocked(role)`; name/description stay editable unless `role.isSystem`; for a custom admin role save only name/description.
- [ ] **Step 4: Run full frontend checks** — `npx vitest run`, `npx tsc --noEmit`, `npx eslint src/components/settings src/lib src/services` all clean.
- [ ] **Step 5: Manual check** (dev servers on :3000/:3001): as `admin@novaagro.com`, create profile "Gerente" with the checkbox, see the "Admin" badge and locked grid; create user with it; log in as that user and open Configurações → Usuários. Confirm `/register` shows no sign-up form and the login page has no "Criar conta".
- [ ] **Step 6: Commit** — `feat(frontend): create admin profiles in settings`.
