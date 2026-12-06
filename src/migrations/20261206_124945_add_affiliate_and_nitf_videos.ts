import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  CREATE TYPE "public"."enum_nitf_videos_status" AS ENUM('draft', 'published', 'archived');
  CREATE TABLE "nitf_videos" (
    "id" serial PRIMARY KEY NOT NULL,
    "status" "enum_nitf_videos_status" DEFAULT 'draft' NOT NULL,
    "title" varchar NOT NULL,
    "slug" varchar NOT NULL,
    "youtube_url" varchar NOT NULL,
    "youtube_id" varchar,
    "published_at" timestamp(3) with time zone,
    "gpx_file_id" integer,
    "trail_geometry" jsonb,
    "distance_km" numeric,
    "elevation_gain_m" numeric,
    "elevation_loss_m" numeric,
    "duration_hours" numeric,
    "loadout_id" integer,
    "summary" varchar NOT NULL,
    "hero_image_id" integer,
    "content" jsonb,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  CREATE TABLE "nitf_videos_rels" (
    "id" serial PRIMARY KEY NOT NULL,
    "order" integer,
    "parent_id" integer NOT NULL,
    "path" varchar NOT NULL,
    "nitf_locations_id" integer,
    "nitf_gear_items_id" integer
  );

  ALTER TABLE "nitf_gear_items" ADD COLUMN "affiliate_url" varchar;
  ALTER TABLE "nitf_gear_items" ADD COLUMN "merchant_name" varchar;
  ALTER TABLE "nitf_gear_items" ADD COLUMN "is_affiliate" boolean DEFAULT false;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "nitf_videos_id" integer;

  ALTER TABLE "nitf_videos" ADD CONSTRAINT "nitf_videos_gpx_file_id_nitf_media_id_fk" FOREIGN KEY ("gpx_file_id") REFERENCES "public"."nitf_media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "nitf_videos" ADD CONSTRAINT "nitf_videos_loadout_id_nitf_loadouts_id_fk" FOREIGN KEY ("loadout_id") REFERENCES "public"."nitf_loadouts"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "nitf_videos" ADD CONSTRAINT "nitf_videos_hero_image_id_nitf_media_id_fk" FOREIGN KEY ("hero_image_id") REFERENCES "public"."nitf_media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "nitf_videos_rels" ADD CONSTRAINT "nitf_videos_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."nitf_videos"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "nitf_videos_rels" ADD CONSTRAINT "nitf_videos_rels_nitf_locations_fk" FOREIGN KEY ("nitf_locations_id") REFERENCES "public"."nitf_locations"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "nitf_videos_rels" ADD CONSTRAINT "nitf_videos_rels_nitf_gear_items_fk" FOREIGN KEY ("nitf_gear_items_id") REFERENCES "public"."nitf_gear_items"("id") ON DELETE cascade ON UPDATE no action;

  CREATE UNIQUE INDEX "nitf_videos_slug_idx" ON "nitf_videos" USING btree ("slug");
  CREATE INDEX "nitf_videos_gpx_file_idx" ON "nitf_videos" USING btree ("gpx_file_id");
  CREATE INDEX "nitf_videos_loadout_idx" ON "nitf_videos" USING btree ("loadout_id");
  CREATE INDEX "nitf_videos_hero_image_idx" ON "nitf_videos" USING btree ("hero_image_id");
  CREATE INDEX "nitf_videos_updated_at_idx" ON "nitf_videos" USING btree ("updated_at");
  CREATE INDEX "nitf_videos_created_at_idx" ON "nitf_videos" USING btree ("created_at");
  CREATE INDEX "nitf_videos_rels_order_idx" ON "nitf_videos_rels" USING btree ("order");
  CREATE INDEX "nitf_videos_rels_parent_idx" ON "nitf_videos_rels" USING btree ("parent_id");
  CREATE INDEX "nitf_videos_rels_path_idx" ON "nitf_videos_rels" USING btree ("path");
  CREATE INDEX "nitf_videos_rels_nitf_locations_id_idx" ON "nitf_videos_rels" USING btree ("nitf_locations_id");
  CREATE INDEX "nitf_videos_rels_nitf_gear_items_id_idx" ON "nitf_videos_rels" USING btree ("nitf_gear_items_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_nitf_videos_fk" FOREIGN KEY ("nitf_videos_id") REFERENCES "public"."nitf_videos"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_nitf_videos_id_idx" ON "payload_locked_documents_rels" USING btree ("nitf_videos_id");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_nitf_videos_fk";
  DROP INDEX IF EXISTS "payload_locked_documents_rels_nitf_videos_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "nitf_videos_id";
  ALTER TABLE "nitf_gear_items" DROP COLUMN IF EXISTS "is_affiliate";
  ALTER TABLE "nitf_gear_items" DROP COLUMN IF EXISTS "merchant_name";
  ALTER TABLE "nitf_gear_items" DROP COLUMN IF EXISTS "affiliate_url";
  DROP TABLE IF EXISTS "nitf_videos_rels" CASCADE;
  DROP TABLE IF EXISTS "nitf_videos" CASCADE;
  DROP TYPE IF EXISTS "public"."enum_nitf_videos_status";`)
}
