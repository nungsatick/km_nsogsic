import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "knowledge" ADD COLUMN "deleted_at" timestamp(3) with time zone;
  ALTER TABLE "_knowledge_v" ADD COLUMN "version_deleted_at" timestamp(3) with time zone;
  ALTER TABLE "media" ADD COLUMN "deleted_at" timestamp(3) with time zone;
  CREATE INDEX "knowledge_deleted_at_idx" ON "knowledge" USING btree ("deleted_at");
  CREATE INDEX "_knowledge_v_version_version_deleted_at_idx" ON "_knowledge_v" USING btree ("version_deleted_at");
  CREATE INDEX "media_deleted_at_idx" ON "media" USING btree ("deleted_at");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DO $$
   BEGIN
     IF EXISTS (SELECT 1 FROM "knowledge" WHERE "deleted_at" IS NOT NULL)
       OR EXISTS (SELECT 1 FROM "media" WHERE "deleted_at" IS NOT NULL) THEN
       RAISE EXCEPTION 'Restore or permanently remove trash items before rolling back this migration';
     END IF;
   END $$;
   DROP INDEX "knowledge_deleted_at_idx";
  DROP INDEX "_knowledge_v_version_version_deleted_at_idx";
  DROP INDEX "media_deleted_at_idx";
  ALTER TABLE "knowledge" DROP COLUMN "deleted_at";
  ALTER TABLE "_knowledge_v" DROP COLUMN "version_deleted_at";
  ALTER TABLE "media" DROP COLUMN "deleted_at";`)
}
