import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "nitf_locations" ALTER COLUMN "category" SET DATA TYPE text;
    UPDATE "nitf_locations" SET "category" = 'lean_to' WHERE "category" = 'shelter';
    UPDATE "nitf_locations" SET "category" = 'fire_pit' WHERE "category" = 'hearth';
    UPDATE "nitf_locations" SET "category" = 'wild_camp' WHERE "category" IN ('springhead', 'summit', 'viewpoint');
    DROP TYPE IF EXISTS "public"."enum_nitf_locations_category";
    CREATE TYPE "public"."enum_nitf_locations_category" AS ENUM(
      'lean_to',
      'double_lean_to',
      'enclosed_lean_to',
      'lappish_hut',
      'cooking_shelter',
      'camp_site',
      'fire_pit',
      'wild_camp',
      'trailhead'
    );
    ALTER TABLE "nitf_locations" ALTER COLUMN "category" SET DATA TYPE "public"."enum_nitf_locations_category" USING "category"::"public"."enum_nitf_locations_category";
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "nitf_locations" ALTER COLUMN "category" SET DATA TYPE text;
    UPDATE "nitf_locations" SET "category" = 'shelter' WHERE "category" IN (
      'lean_to',
      'double_lean_to',
      'enclosed_lean_to',
      'lappish_hut',
      'cooking_shelter',
      'camp_site',
      'wild_camp'
    );
    UPDATE "nitf_locations" SET "category" = 'hearth' WHERE "category" = 'fire_pit';
    DROP TYPE IF EXISTS "public"."enum_nitf_locations_category";
    CREATE TYPE "public"."enum_nitf_locations_category" AS ENUM(
      'shelter',
      'hearth',
      'springhead',
      'summit',
      'viewpoint',
      'trailhead'
    );
    ALTER TABLE "nitf_locations" ALTER COLUMN "category" SET DATA TYPE "public"."enum_nitf_locations_category" USING "category"::"public"."enum_nitf_locations_category";
  `)
}
