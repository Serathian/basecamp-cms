import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "nitf_locations" ADD COLUMN IF NOT EXISTS "hero_video_id" integer;
  ALTER TABLE "nitf_locations" ADD COLUMN IF NOT EXISTS "youtube_url" varchar;
  ALTER TABLE "nitf_locations" ADD COLUMN IF NOT EXISTS "youtube_id" varchar;
  ALTER TABLE "nitf_locations" ADD COLUMN IF NOT EXISTS "hammock_approved" boolean DEFAULT false;

  DO $$ BEGIN
    ALTER TABLE "nitf_locations"
      ADD CONSTRAINT "nitf_locations_hero_video_id_nitf_media_id_fk"
      FOREIGN KEY ("hero_video_id") REFERENCES "public"."nitf_media"("id")
      ON DELETE set null ON UPDATE no action;
  EXCEPTION
    WHEN duplicate_object THEN NULL;
  END $$;

  CREATE INDEX IF NOT EXISTS "nitf_locations_hero_video_idx" ON "nitf_locations" USING btree ("hero_video_id");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  DROP INDEX IF EXISTS "nitf_locations_hero_video_idx";
  ALTER TABLE "nitf_locations" DROP CONSTRAINT IF EXISTS "nitf_locations_hero_video_id_nitf_media_id_fk";
  ALTER TABLE "nitf_locations" DROP COLUMN IF EXISTS "hammock_approved";
  ALTER TABLE "nitf_locations" DROP COLUMN IF EXISTS "youtube_id";
  ALTER TABLE "nitf_locations" DROP COLUMN IF EXISTS "youtube_url";
  ALTER TABLE "nitf_locations" DROP COLUMN IF EXISTS "hero_video_id";`)
}
