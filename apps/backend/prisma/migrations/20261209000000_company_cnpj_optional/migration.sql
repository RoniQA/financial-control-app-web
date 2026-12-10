-- CNPJ becomes optional so self-registration no longer needs a placeholder value.
ALTER TABLE "companies" ALTER COLUMN "cnpj" DROP NOT NULL;

-- Placeholder CNPJs created by the old register flow become NULL.
UPDATE "companies" SET "cnpj" = NULL WHERE "cnpj" = '00000000000000';
