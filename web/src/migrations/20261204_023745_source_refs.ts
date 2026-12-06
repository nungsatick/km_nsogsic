import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_api_tokens_scope" ADD VALUE 'draft';
  CREATE TABLE "source_refs" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"label" varchar NOT NULL,
  	"ref" varchar NOT NULL,
  	"knowledge_id" integer NOT NULL,
  	"created_by_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "source_refs" ADD CONSTRAINT "source_refs_knowledge_id_knowledge_id_fk" FOREIGN KEY ("knowledge_id") REFERENCES "public"."knowledge"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "source_refs" ADD CONSTRAINT "source_refs_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  CREATE UNIQUE INDEX "source_refs_ref_idx" ON "source_refs" USING btree ("ref");
  CREATE INDEX "source_refs_knowledge_idx" ON "source_refs" USING btree ("knowledge_id");
  CREATE INDEX "source_refs_created_by_idx" ON "source_refs" USING btree ("created_by_id");
  CREATE INDEX "source_refs_updated_at_idx" ON "source_refs" USING btree ("updated_at");
  CREATE INDEX "source_refs_created_at_idx" ON "source_refs" USING btree ("created_at");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "source_refs" CASCADE;
  ALTER TABLE "api_tokens" ALTER COLUMN "scope" SET DATA TYPE text;
  ALTER TABLE "api_tokens" ALTER COLUMN "scope" SET DEFAULT 'read'::text;
  DROP TYPE "public"."enum_api_tokens_scope";
  CREATE TYPE "public"."enum_api_tokens_scope" AS ENUM('read');
  ALTER TABLE "api_tokens" ALTER COLUMN "scope" SET DEFAULT 'read'::"public"."enum_api_tokens_scope";
  ALTER TABLE "api_tokens" ALTER COLUMN "scope" SET DATA TYPE "public"."enum_api_tokens_scope" USING "scope"::"public"."enum_api_tokens_scope";`)
}
