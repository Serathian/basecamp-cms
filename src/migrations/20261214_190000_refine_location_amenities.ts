import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "nitf_locations_amenities" ALTER COLUMN "value" SET DATA TYPE text;
    DELETE FROM "nitf_locations_amenities" WHERE "value" = 'dry_wood';
    DROP TYPE IF EXISTS "public"."enum_nitf_locations_amenities";
    CREATE TYPE "public"."enum_nitf_locations_amenities" AS ENUM(
      'timber_shelter',
      'stone_hearth',
      'potable_water',
      'lake_view',
      'lake_water',
      'tent_pitch',
      'large_tent_pitch',
      'outhouse',
      'parking'
    );
    ALTER TABLE "nitf_locations_amenities" ALTER COLUMN "value" SET DATA TYPE "public"."enum_nitf_locations_amenities" USING "value"::"public"."enum_nitf_locations_amenities";
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "nitf_locations_amenities" ALTER COLUMN "value" SET DATA TYPE text;
    DELETE FROM "nitf_locations_amenities" WHERE "value" IN ('large_tent_pitch', 'outhouse');
    DROP TYPE IF EXISTS "public"."enum_nitf_locations_amenities";
    CREATE TYPE "public"."enum_nitf_locations_amenities" AS ENUM(
      'timber_shelter',
      'stone_hearth',
      'potable_water',
      'dry_wood',
      'lake_view',
      'lake_water',
      'tent_pitch',
      'parking'
    );
    ALTER TABLE "nitf_locations_amenities" ALTER COLUMN "value" SET DATA TYPE "public"."enum_nitf_locations_amenities" USING "value"::"public"."enum_nitf_locations_amenities";
  `)
}
