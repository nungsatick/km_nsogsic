import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_ratings_reason" AS ENUM('outdated', 'wrong', 'incomplete', 'not_found', 'other');
  CREATE TABLE "ratings" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"knowledge_id" integer NOT NULL,
  	"user_id" integer NOT NULL,
  	"edition" numeric NOT NULL,
  	"stars" numeric NOT NULL,
  	"reason" "enum_ratings_reason",
  	"note" varchar,
  	"reused" boolean DEFAULT false,
  	"reuse_context" varchar,
  	"time_saved_hours" numeric,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "view_stats" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"knowledge_id" integer NOT NULL,
  	"day" varchar NOT NULL,
  	"channel" varchar NOT NULL,
  	"views" numeric DEFAULT 0 NOT NULL,
  	"readers" numeric DEFAULT 0 NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "view_events" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"knowledge_id" integer NOT NULL,
  	"user_id" integer,
  	"channel" varchar NOT NULL,
  	"at" timestamp(3) with time zone NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "knowledge" ADD COLUMN "edition" numeric;
  ALTER TABLE "_knowledge_v" ADD COLUMN "version_edition" numeric;
  ALTER TABLE "ratings" ADD CONSTRAINT "ratings_knowledge_id_knowledge_id_fk" FOREIGN KEY ("knowledge_id") REFERENCES "public"."knowledge"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "ratings" ADD CONSTRAINT "ratings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "view_stats" ADD CONSTRAINT "view_stats_knowledge_id_knowledge_id_fk" FOREIGN KEY ("knowledge_id") REFERENCES "public"."knowledge"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "view_events" ADD CONSTRAINT "view_events_knowledge_id_knowledge_id_fk" FOREIGN KEY ("knowledge_id") REFERENCES "public"."knowledge"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "view_events" ADD CONSTRAINT "view_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "ratings_knowledge_idx" ON "ratings" USING btree ("knowledge_id");
  CREATE INDEX "ratings_user_idx" ON "ratings" USING btree ("user_id");
  CREATE INDEX "ratings_updated_at_idx" ON "ratings" USING btree ("updated_at");
  CREATE INDEX "ratings_created_at_idx" ON "ratings" USING btree ("created_at");
  CREATE UNIQUE INDEX "knowledge_user_edition_idx" ON "ratings" USING btree ("knowledge_id","user_id","edition");
  CREATE INDEX "view_stats_knowledge_idx" ON "view_stats" USING btree ("knowledge_id");
  CREATE INDEX "view_stats_day_idx" ON "view_stats" USING btree ("day");
  CREATE INDEX "view_stats_updated_at_idx" ON "view_stats" USING btree ("updated_at");
  CREATE INDEX "view_stats_created_at_idx" ON "view_stats" USING btree ("created_at");
  CREATE UNIQUE INDEX "knowledge_day_channel_idx" ON "view_stats" USING btree ("knowledge_id","day","channel");
  CREATE INDEX "view_events_knowledge_idx" ON "view_events" USING btree ("knowledge_id");
  CREATE INDEX "view_events_user_idx" ON "view_events" USING btree ("user_id");
  CREATE INDEX "view_events_at_idx" ON "view_events" USING btree ("at");
  CREATE INDEX "view_events_updated_at_idx" ON "view_events" USING btree ("updated_at");
  CREATE INDEX "view_events_created_at_idx" ON "view_events" USING btree ("created_at");
  CREATE INDEX "knowledge_user_at_idx" ON "view_events" USING btree ("knowledge_id","user_id","at");
  -- เรื่องที่เคยเผยแพร่แล้วนับเป็นฉบับที่ 1 (ลบความรู้หรือผู้ใช้แล้วคะแนนและสถิติหายตาม)
  UPDATE "knowledge" SET "edition" = 1 WHERE "published_at" IS NOT NULL;
  UPDATE "_knowledge_v" SET "version_edition" = 1 WHERE "version_published_at" IS NOT NULL;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "ratings" CASCADE;
  DROP TABLE "view_stats" CASCADE;
  DROP TABLE "view_events" CASCADE;
  ALTER TABLE "knowledge" DROP COLUMN "edition";
  ALTER TABLE "_knowledge_v" DROP COLUMN "version_edition";
  DROP TYPE "public"."enum_ratings_reason";`)
}
