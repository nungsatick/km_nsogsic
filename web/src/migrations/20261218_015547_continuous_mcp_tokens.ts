import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "api_tokens" ALTER COLUMN "expires_at" DROP NOT NULL;`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  // โครงสร้างเดิมต้องมีวันหมดอายุ ให้โทเคนแบบต่อเนื่องสิ้นอายุเมื่อย้อน migration
  await db.execute(sql`
   UPDATE "api_tokens" SET "expires_at" = now() WHERE "expires_at" IS NULL;
   ALTER TABLE "api_tokens" ALTER COLUMN "expires_at" SET NOT NULL;`)
}
