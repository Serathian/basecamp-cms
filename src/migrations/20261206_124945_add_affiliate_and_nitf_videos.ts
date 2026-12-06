import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "nitf_gear_items" ADD COLUMN IF NOT EXISTS "affiliate_url" varchar;
  ALTER TABLE "nitf_gear_items" ADD COLUMN IF NOT EXISTS "merchant_name" varchar;
  ALTER TABLE "nitf_gear_items" ADD COLUMN IF NOT EXISTS "is_affiliate" boolean DEFAULT false;
  ALTER TABLE "nitf_dispatches" ADD COLUMN IF NOT EXISTS "youtube_url" varchar;
  ALTER TABLE "nitf_dispatches" ADD COLUMN IF NOT EXISTS "youtube_id" varchar;`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "nitf_dispatches" DROP COLUMN IF EXISTS "youtube_id";
  ALTER TABLE "nitf_dispatches" DROP COLUMN IF EXISTS "youtube_url";
  ALTER TABLE "nitf_gear_items" DROP COLUMN IF EXISTS "is_affiliate";
  ALTER TABLE "nitf_gear_items" DROP COLUMN IF EXISTS "merchant_name";
  ALTER TABLE "nitf_gear_items" DROP COLUMN IF EXISTS "affiliate_url";`)
}
