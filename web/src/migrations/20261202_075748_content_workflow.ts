import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "knowledge" ADD COLUMN "review_note" varchar;
  ALTER TABLE "knowledge" ADD COLUMN "review_note_by_id" integer;
  ALTER TABLE "_knowledge_v" ADD COLUMN "version_review_note" varchar;
  ALTER TABLE "_knowledge_v" ADD COLUMN "version_review_note_by_id" integer;
  ALTER TABLE "knowledge" ADD CONSTRAINT "knowledge_review_note_by_id_users_id_fk" FOREIGN KEY ("review_note_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_knowledge_v" ADD CONSTRAINT "_knowledge_v_version_review_note_by_id_users_id_fk" FOREIGN KEY ("version_review_note_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "knowledge_review_note_by_idx" ON "knowledge" USING btree ("review_note_by_id");
  CREATE INDEX "_knowledge_v_version_version_review_note_by_idx" ON "_knowledge_v" USING btree ("version_review_note_by_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "knowledge" DROP CONSTRAINT "knowledge_review_note_by_id_users_id_fk";
  
  ALTER TABLE "_knowledge_v" DROP CONSTRAINT "_knowledge_v_version_review_note_by_id_users_id_fk";
  
  DROP INDEX "knowledge_review_note_by_idx";
  DROP INDEX "_knowledge_v_version_version_review_note_by_idx";
  ALTER TABLE "knowledge" DROP COLUMN "review_note";
  ALTER TABLE "knowledge" DROP COLUMN "review_note_by_id";
  ALTER TABLE "_knowledge_v" DROP COLUMN "version_review_note";
  ALTER TABLE "_knowledge_v" DROP COLUMN "version_review_note_by_id";`)
}
