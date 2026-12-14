import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  DO $$ BEGIN
    CREATE TYPE "public"."enum_nitf_loadouts_gear_sets_season_variant" AS ENUM('spring', 'summer', 'autumn', 'winter');
  EXCEPTION
    WHEN duplicate_object THEN NULL;
  END $$;

  ALTER TABLE "nitf_loadouts_gear_sets" ADD COLUMN IF NOT EXISTS "season_variant" "enum_nitf_loadouts_gear_sets_season_variant";`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "nitf_loadouts_gear_sets" DROP COLUMN IF EXISTS "season_variant";
  DROP TYPE IF EXISTS "public"."enum_nitf_loadouts_gear_sets_season_variant";`)
}
