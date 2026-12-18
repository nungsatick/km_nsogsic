import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "audit_logs" ADD COLUMN "token_id" numeric;
  ALTER TABLE "audit_logs" ADD COLUMN "token_name" varchar;
  ALTER TABLE "audit_logs" ADD COLUMN "status_code" numeric;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "audit_logs" DROP COLUMN "token_id";
  ALTER TABLE "audit_logs" DROP COLUMN "token_name";
  ALTER TABLE "audit_logs" DROP COLUMN "status_code";`)
}
