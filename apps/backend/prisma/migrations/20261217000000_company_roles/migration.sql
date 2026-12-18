-- Perfis por empresa (spec 6.8). Etapas em ordem.

-- 1. Novas colunas (companyId nulo por enquanto) e fim do único global em "name".
DROP INDEX "roles_name_key";

ALTER TABLE "roles" ADD COLUMN "companyId" TEXT,
ADD COLUMN "isAdmin" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "isSystem" BOOLEAN NOT NULL DEFAULT false;

-- 2. Os 5 perfis prontos para cada empresa (JSON idêntico a DEFAULT_ROLES em src/common/permissions/permissions.ts).
INSERT INTO "roles" ("id", "companyId", "name", "description", "permissions", "isAdmin", "isSystem", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, c."id", d."name", d."description", d."permissions", d."isAdmin", d."isSystem", CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "companies" c
CROSS JOIN (VALUES
  ('Administrador',
   'Acesso total, incluindo usuários, perfis e backup.',
   '{"produtos":"edit","estoque":"edit","parceiros":"edit","pedidos":"edit","financeiro":"edit","relatorios":"edit"}'::jsonb,
   true, true),
  ('Financeiro',
   'Gerencia o financeiro e consulta as demais áreas.',
   '{"produtos":"view","estoque":"view","parceiros":"view","pedidos":"view","financeiro":"edit","relatorios":"view"}'::jsonb,
   false, false),
  ('Estoque',
   'Gerencia produtos e estoque; consulta parceiros, pedidos e relatórios.',
   '{"produtos":"edit","estoque":"edit","parceiros":"view","pedidos":"view","financeiro":"none","relatorios":"view"}'::jsonb,
   false, false),
  ('Vendas',
   'Gerencia parceiros e pedidos; consulta produtos, estoque e relatórios.',
   '{"produtos":"view","estoque":"view","parceiros":"edit","pedidos":"edit","financeiro":"none","relatorios":"view"}'::jsonb,
   false, false),
  ('Somente consulta',
   'Apenas visualiza todas as áreas, sem alterar nada.',
   '{"produtos":"view","estoque":"view","parceiros":"view","pedidos":"view","financeiro":"view","relatorios":"view"}'::jsonb,
   false, false)
) AS d("name", "description", "permissions", "isAdmin", "isSystem");

-- 3. Reatribui cada usuário ao perfil da própria empresa.
CREATE TEMP TABLE "user_target" (
  "user_id" TEXT PRIMARY KEY,
  "company_id" TEXT NOT NULL,
  "target" TEXT NOT NULL
);

INSERT INTO "user_target" ("user_id", "company_id", "target")
SELECT u."id", u."companyId",
  CASE
    WHEN bool_or(lower(r."name") = 'admin') THEN 'Administrador'
    WHEN bool_or(upper(r."name") = 'FINANCEIRO') THEN 'Financeiro'
    WHEN bool_or(upper(r."name") = 'ESTOQUISTA') THEN 'Estoque'
    WHEN bool_or(upper(r."name") = 'VENDAS') THEN 'Vendas'
    ELSE 'Somente consulta'
  END
FROM "users" u
LEFT JOIN "user_roles" ur ON ur."userId" = u."id"
LEFT JOIN "roles" r ON r."id" = ur."roleId" AND r."companyId" IS NULL
GROUP BY u."id", u."companyId";

-- Empresa sem admin ativo: o usuário ativo mais antigo vira Administrador.
UPDATE "user_target" t
SET "target" = 'Administrador'
FROM (
  SELECT DISTINCT ON (u."companyId") u."id"
  FROM "users" u
  WHERE u."isActive" AND u."deletedAt" IS NULL
    AND NOT EXISTS (
      SELECT 1
      FROM "users" a
      JOIN "user_target" at ON at."user_id" = a."id"
      WHERE a."companyId" = u."companyId"
        AND a."isActive" AND a."deletedAt" IS NULL
        AND at."target" = 'Administrador'
    )
  ORDER BY u."companyId", u."createdAt", u."id"
) oldest
WHERE t."user_id" = oldest."id";

DELETE FROM "user_roles";

INSERT INTO "user_roles" ("id", "userId", "roleId")
SELECT gen_random_uuid()::text, t."user_id", r."id"
FROM "user_target" t
JOIN "roles" r ON r."companyId" = t."company_id" AND r."name" = t."target";

DROP TABLE "user_target";

-- 4. Apaga os perfis globais antigos (ligações já removidas acima).
DELETE FROM "roles" WHERE "companyId" IS NULL;

-- 5. companyId obrigatório, FK e único por empresa.
ALTER TABLE "roles" ALTER COLUMN "companyId" SET NOT NULL;

ALTER TABLE "roles" ADD CONSTRAINT "roles_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE UNIQUE INDEX "roles_companyId_name_key" ON "roles"("companyId", "name");
