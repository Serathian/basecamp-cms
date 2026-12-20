import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "nitf_media" ADD COLUMN IF NOT EXISTS "sizes_thumbnail_url" varchar;
  ALTER TABLE "nitf_media" ADD COLUMN IF NOT EXISTS "sizes_thumbnail_width" numeric;
  ALTER TABLE "nitf_media" ADD COLUMN IF NOT EXISTS "sizes_thumbnail_height" numeric;
  ALTER TABLE "nitf_media" ADD COLUMN IF NOT EXISTS "sizes_thumbnail_mime_type" varchar;
  ALTER TABLE "nitf_media" ADD COLUMN IF NOT EXISTS "sizes_thumbnail_filesize" numeric;
  ALTER TABLE "nitf_media" ADD COLUMN IF NOT EXISTS "sizes_thumbnail_filename" varchar;
  ALTER TABLE "nitf_media" ADD COLUMN IF NOT EXISTS "sizes_card_url" varchar;
  ALTER TABLE "nitf_media" ADD COLUMN IF NOT EXISTS "sizes_card_width" numeric;
  ALTER TABLE "nitf_media" ADD COLUMN IF NOT EXISTS "sizes_card_height" numeric;
  ALTER TABLE "nitf_media" ADD COLUMN IF NOT EXISTS "sizes_card_mime_type" varchar;
  ALTER TABLE "nitf_media" ADD COLUMN IF NOT EXISTS "sizes_card_filesize" numeric;
  ALTER TABLE "nitf_media" ADD COLUMN IF NOT EXISTS "sizes_card_filename" varchar;
  ALTER TABLE "nitf_media" ADD COLUMN IF NOT EXISTS "sizes_tablet_url" varchar;
  ALTER TABLE "nitf_media" ADD COLUMN IF NOT EXISTS "sizes_tablet_width" numeric;
  ALTER TABLE "nitf_media" ADD COLUMN IF NOT EXISTS "sizes_tablet_height" numeric;
  ALTER TABLE "nitf_media" ADD COLUMN IF NOT EXISTS "sizes_tablet_mime_type" varchar;
  ALTER TABLE "nitf_media" ADD COLUMN IF NOT EXISTS "sizes_tablet_filesize" numeric;
  ALTER TABLE "nitf_media" ADD COLUMN IF NOT EXISTS "sizes_tablet_filename" varchar;
  ALTER TABLE "nitf_media" ADD COLUMN IF NOT EXISTS "sizes_hero_url" varchar;
  ALTER TABLE "nitf_media" ADD COLUMN IF NOT EXISTS "sizes_hero_width" numeric;
  ALTER TABLE "nitf_media" ADD COLUMN IF NOT EXISTS "sizes_hero_height" numeric;
  ALTER TABLE "nitf_media" ADD COLUMN IF NOT EXISTS "sizes_hero_mime_type" varchar;
  ALTER TABLE "nitf_media" ADD COLUMN IF NOT EXISTS "sizes_hero_filesize" numeric;
  ALTER TABLE "nitf_media" ADD COLUMN IF NOT EXISTS "sizes_hero_filename" varchar;
  CREATE INDEX IF NOT EXISTS "nitf_media_sizes_thumbnail_sizes_thumbnail_filename_idx" ON "nitf_media" USING btree ("sizes_thumbnail_filename");
  CREATE INDEX IF NOT EXISTS "nitf_media_sizes_card_sizes_card_filename_idx" ON "nitf_media" USING btree ("sizes_card_filename");
  CREATE INDEX IF NOT EXISTS "nitf_media_sizes_tablet_sizes_tablet_filename_idx" ON "nitf_media" USING btree ("sizes_tablet_filename");
  CREATE INDEX IF NOT EXISTS "nitf_media_sizes_hero_sizes_hero_filename_idx" ON "nitf_media" USING btree ("sizes_hero_filename");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  DROP INDEX IF EXISTS "nitf_media_sizes_thumbnail_sizes_thumbnail_filename_idx";
  DROP INDEX IF EXISTS "nitf_media_sizes_card_sizes_card_filename_idx";
  DROP INDEX IF EXISTS "nitf_media_sizes_tablet_sizes_tablet_filename_idx";
  DROP INDEX IF EXISTS "nitf_media_sizes_hero_sizes_hero_filename_idx";
  ALTER TABLE "nitf_media" DROP COLUMN IF EXISTS "sizes_thumbnail_url";
  ALTER TABLE "nitf_media" DROP COLUMN IF EXISTS "sizes_thumbnail_width";
  ALTER TABLE "nitf_media" DROP COLUMN IF EXISTS "sizes_thumbnail_height";
  ALTER TABLE "nitf_media" DROP COLUMN IF EXISTS "sizes_thumbnail_mime_type";
  ALTER TABLE "nitf_media" DROP COLUMN IF EXISTS "sizes_thumbnail_filesize";
  ALTER TABLE "nitf_media" DROP COLUMN IF EXISTS "sizes_thumbnail_filename";
  ALTER TABLE "nitf_media" DROP COLUMN IF EXISTS "sizes_card_url";
  ALTER TABLE "nitf_media" DROP COLUMN IF EXISTS "sizes_card_width";
  ALTER TABLE "nitf_media" DROP COLUMN IF EXISTS "sizes_card_height";
  ALTER TABLE "nitf_media" DROP COLUMN IF EXISTS "sizes_card_mime_type";
  ALTER TABLE "nitf_media" DROP COLUMN IF EXISTS "sizes_card_filesize";
  ALTER TABLE "nitf_media" DROP COLUMN IF EXISTS "sizes_card_filename";
  ALTER TABLE "nitf_media" DROP COLUMN IF EXISTS "sizes_tablet_url";
  ALTER TABLE "nitf_media" DROP COLUMN IF EXISTS "sizes_tablet_width";
  ALTER TABLE "nitf_media" DROP COLUMN IF EXISTS "sizes_tablet_height";
  ALTER TABLE "nitf_media" DROP COLUMN IF EXISTS "sizes_tablet_mime_type";
  ALTER TABLE "nitf_media" DROP COLUMN IF EXISTS "sizes_tablet_filesize";
  ALTER TABLE "nitf_media" DROP COLUMN IF EXISTS "sizes_tablet_filename";
  ALTER TABLE "nitf_media" DROP COLUMN IF EXISTS "sizes_hero_url";
  ALTER TABLE "nitf_media" DROP COLUMN IF EXISTS "sizes_hero_width";
  ALTER TABLE "nitf_media" DROP COLUMN IF EXISTS "sizes_hero_height";
  ALTER TABLE "nitf_media" DROP COLUMN IF EXISTS "sizes_hero_mime_type";
  ALTER TABLE "nitf_media" DROP COLUMN IF EXISTS "sizes_hero_filesize";
  ALTER TABLE "nitf_media" DROP COLUMN IF EXISTS "sizes_hero_filename";`)
}
