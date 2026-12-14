/**
 * Creates the SchoolProfile table: one row per university partner, holding
 * everything needed to produce their landing page, emails and info sessions.
 *
 *   cd "Career Accelerator CRM" && node --env-file=.env.local scripts/add-school-profiles.mjs
 *
 * Why a script and not `prisma migrate`: .env.local is the PRODUCTION Neon
 * database, shared with the LMS, and the CRM's schema is a deliberate subset of
 * the LMS's. A push or migrate from this directory would drop every LMS-only
 * column.
 *
 * PURELY ADDITIVE. This creates one new table and its two indexes. It alters
 * no existing table, writes no existing row, and drops nothing. The foreign
 * key points from the new table at "Organization", so "Organization" itself is
 * untouched: the relation field added to schema.prisma is Prisma-side only and
 * has no column behind it.
 *
 * Idempotent: every statement is IF NOT EXISTS, so running it twice changes
 * nothing.
 *
 * After running it, mirror the SchoolProfile model into the LMS's
 * prisma/schema.prisma by hand and run `npx prisma generate` in BOTH repos.
 * The LMS reads this table to render a partner page; it never writes it.
 *
 * Undo:  DROP TABLE "SchoolProfile";
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

try {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "SchoolProfile" (
      "id"             TEXT PRIMARY KEY DEFAULT (gen_random_uuid())::text,
      "organizationId" TEXT NOT NULL UNIQUE REFERENCES "Organization"("id") ON DELETE CASCADE,
      "slug"           TEXT NOT NULL,
      "profile"        JSONB NOT NULL,
      "publishedAt"    TIMESTAMPTZ(6),
      "createdAt"      TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
      "updatedAt"      TIMESTAMPTZ(6) NOT NULL DEFAULT now()
    )`);
  await prisma.$executeRawUnsafe(
    `CREATE UNIQUE INDEX IF NOT EXISTS "SchoolProfile_slug_key" ON "SchoolProfile"("slug")`);
  await prisma.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "SchoolProfile_slug_idx" ON "SchoolProfile"("slug")`);

  const [{ count }] = await prisma.$queryRawUnsafe(
    `SELECT count(*)::int AS count FROM "SchoolProfile"`);
  console.log(`SchoolProfile ready. Rows: ${count}.`);
  console.log("Next: mirror the model into the LMS schema.prisma, then `npx prisma generate` in both repos.");
} finally {
  await prisma.$disconnect();
}
