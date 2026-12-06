import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "nitf_gear_items" ALTER COLUMN "category" SET DATA TYPE text;
    UPDATE "nitf_gear_items" SET "category" = 'shelter' WHERE "category" = 'shelter_sleep';
    UPDATE "nitf_gear_items" SET "category" = 'cook' WHERE "category" = 'cook_water';
    UPDATE "nitf_gear_items" SET "category" = 'pack' WHERE "category" = 'pack_apparel';
    DROP TYPE IF EXISTS "public"."enum_nitf_gear_items_category";
    CREATE TYPE "public"."enum_nitf_gear_items_category" AS ENUM(
      'shelter',
      'sleep',
      'cook',
      'water',
      'pack',
      'apparel',
      'navigation_tools',
      'electronics',
      'hygiene_repair'
    );
    ALTER TABLE "nitf_gear_items" ALTER COLUMN "category" SET DATA TYPE "public"."enum_nitf_gear_items_category" USING "category"::"public"."enum_nitf_gear_items_category";
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "nitf_gear_items" ALTER COLUMN "category" SET DATA TYPE text;
    UPDATE "nitf_gear_items" SET "category" = 'shelter_sleep' WHERE "category" IN ('shelter', 'sleep');
    UPDATE "nitf_gear_items" SET "category" = 'cook_water' WHERE "category" IN ('cook', 'water');
    UPDATE "nitf_gear_items" SET "category" = 'pack_apparel' WHERE "category" IN ('pack', 'apparel');
    UPDATE "nitf_gear_items" SET "category" = 'navigation_tools' WHERE "category" = 'electronics';
    DROP TYPE IF EXISTS "public"."enum_nitf_gear_items_category";
    CREATE TYPE "public"."enum_nitf_gear_items_category" AS ENUM(
      'shelter_sleep',
      'cook_water',
      'navigation_tools',
      'pack_apparel',
      'hygiene_repair'
    );
    ALTER TABLE "nitf_gear_items" ALTER COLUMN "category" SET DATA TYPE "public"."enum_nitf_gear_items_category" USING "category"::"public"."enum_nitf_gear_items_category";
  `)
}
