import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  DO $$ BEGIN
    CREATE TYPE "public"."enum_nitf_gear_sets_seasonal_items_seasons" AS ENUM('spring', 'summer', 'autumn', 'winter');
  EXCEPTION
    WHEN duplicate_object THEN NULL;
  END $$;

  DO $$ BEGIN
    CREATE TYPE "public"."enum_nitf_gear_sets_extra_items_seasons" AS ENUM('spring', 'summer', 'autumn', 'winter');
  EXCEPTION
    WHEN duplicate_object THEN NULL;
  END $$;

  CREATE TABLE IF NOT EXISTS "nitf_gear_sets_seasonal_items" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "item_id" integer NOT NULL,
    "note" varchar
  );

  CREATE TABLE IF NOT EXISTS "nitf_gear_sets_seasonal_items_seasons" (
    "order" integer NOT NULL,
    "parent_id" varchar NOT NULL,
    "value" "enum_nitf_gear_sets_seasonal_items_seasons",
    "id" serial PRIMARY KEY NOT NULL
  );

  CREATE TABLE IF NOT EXISTS "nitf_gear_sets_extra_items_seasons" (
    "order" integer NOT NULL,
    "parent_id" varchar NOT NULL,
    "value" "enum_nitf_gear_sets_extra_items_seasons",
    "id" serial PRIMARY KEY NOT NULL
  );

  DO $$ BEGIN
    ALTER TABLE "nitf_gear_sets_seasonal_items"
      ADD CONSTRAINT "nitf_gear_sets_seasonal_items_item_id_nitf_gear_items_id_fk"
      FOREIGN KEY ("item_id") REFERENCES "public"."nitf_gear_items"("id")
      ON DELETE set null ON UPDATE no action;
  EXCEPTION
    WHEN duplicate_object THEN NULL;
  END $$;

  DO $$ BEGIN
    ALTER TABLE "nitf_gear_sets_seasonal_items"
      ADD CONSTRAINT "nitf_gear_sets_seasonal_items_parent_id_fk"
      FOREIGN KEY ("_parent_id") REFERENCES "public"."nitf_gear_sets"("id")
      ON DELETE cascade ON UPDATE no action;
  EXCEPTION
    WHEN duplicate_object THEN NULL;
  END $$;

  DO $$ BEGIN
    ALTER TABLE "nitf_gear_sets_seasonal_items_seasons"
      ADD CONSTRAINT "nitf_gear_sets_seasonal_items_seasons_parent_fk"
      FOREIGN KEY ("parent_id") REFERENCES "public"."nitf_gear_sets_seasonal_items"("id")
      ON DELETE cascade ON UPDATE no action;
  EXCEPTION
    WHEN duplicate_object THEN NULL;
  END $$;

  DO $$ BEGIN
    ALTER TABLE "nitf_gear_sets_extra_items_seasons"
      ADD CONSTRAINT "nitf_gear_sets_extra_items_seasons_parent_fk"
      FOREIGN KEY ("parent_id") REFERENCES "public"."nitf_gear_sets_extra_items"("id")
      ON DELETE cascade ON UPDATE no action;
  EXCEPTION
    WHEN duplicate_object THEN NULL;
  END $$;

  CREATE INDEX IF NOT EXISTS "nitf_gear_sets_seasonal_items_order_idx" ON "nitf_gear_sets_seasonal_items" USING btree ("_order");
  CREATE INDEX IF NOT EXISTS "nitf_gear_sets_seasonal_items_parent_id_idx" ON "nitf_gear_sets_seasonal_items" USING btree ("_parent_id");
  CREATE INDEX IF NOT EXISTS "nitf_gear_sets_seasonal_items_item_idx" ON "nitf_gear_sets_seasonal_items" USING btree ("item_id");

  CREATE INDEX IF NOT EXISTS "nitf_gear_sets_seasonal_items_seasons_order_idx" ON "nitf_gear_sets_seasonal_items_seasons" USING btree ("order");
  CREATE INDEX IF NOT EXISTS "nitf_gear_sets_seasonal_items_seasons_parent_idx" ON "nitf_gear_sets_seasonal_items_seasons" USING btree ("parent_id");

  CREATE INDEX IF NOT EXISTS "nitf_gear_sets_extra_items_seasons_order_idx" ON "nitf_gear_sets_extra_items_seasons" USING btree ("order");
  CREATE INDEX IF NOT EXISTS "nitf_gear_sets_extra_items_seasons_parent_idx" ON "nitf_gear_sets_extra_items_seasons" USING btree ("parent_id");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  DROP TABLE IF EXISTS "nitf_gear_sets_seasonal_items_seasons" CASCADE;
  DROP TABLE IF EXISTS "nitf_gear_sets_seasonal_items" CASCADE;
  DROP TABLE IF EXISTS "nitf_gear_sets_extra_items_seasons" CASCADE;
  DROP TYPE IF EXISTS "public"."enum_nitf_gear_sets_seasonal_items_seasons";
  DROP TYPE IF EXISTS "public"."enum_nitf_gear_sets_extra_items_seasons";`)
}
