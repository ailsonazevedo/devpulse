-- AlterTable
ALTER TABLE "ApiToken" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'personal';

-- Tokens já emitidos pelo login do app desktop (nome gerado pelo servidor).
UPDATE "ApiToken" SET "kind" = 'desktop' WHERE "name" LIKE 'Desktop – %';
