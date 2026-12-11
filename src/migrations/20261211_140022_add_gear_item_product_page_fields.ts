import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  CREATE TABLE IF NOT EXISTS "nitf_gear_items_gallery" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"image_id" integer NOT NULL,
  	"caption" varchar
  );

  CREATE TABLE IF NOT EXISTS "nitf_gear_items_buy_links" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar NOT NULL,
  	"url" varchar NOT NULL,
  	"is_affiliate" boolean DEFAULT false
  );

  ALTER TABLE "nitf_gear_items" ADD COLUMN IF NOT EXISTS "slug" varchar;
  ALTER TABLE "nitf_gear_items" ADD COLUMN IF NOT EXISTS "item_type" varchar;

  WITH base_slugs AS (
    SELECT
      id,
      COALESCE(
        NULLIF(
          TRIM(BOTH '-' FROM REGEXP_REPLACE(LOWER(CONCAT_WS(' ', brand, name)), '[^a-z0-9]+', '-', 'g')),
          ''
        ),
        'gear-' || id::text
      ) AS base_slug
    FROM "nitf_gear_items"
    WHERE "slug" IS NULL OR TRIM("slug") = ''
  ),
  ranked AS (
    SELECT
      id,
      base_slug,
      ROW_NUMBER() OVER (PARTITION BY base_slug ORDER BY id) AS rn
    FROM base_slugs
  )
  UPDATE "nitf_gear_items" g
  SET "slug" = CASE
    WHEN r.rn = 1 THEN r.base_slug
    ELSE r.base_slug || '-' || r.id::text
  END
  FROM ranked r
  WHERE g.id = r.id;

  DO $$ BEGIN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint WHERE conname = 'nitf_gear_items_gallery_image_id_nitf_media_id_fk'
    ) THEN
      ALTER TABLE "nitf_gear_items_gallery" ADD CONSTRAINT "nitf_gear_items_gallery_image_id_nitf_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."nitf_media"("id") ON DELETE set null ON UPDATE no action;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint WHERE conname = 'nitf_gear_items_gallery_parent_id_fk'
    ) THEN
      ALTER TABLE "nitf_gear_items_gallery" ADD CONSTRAINT "nitf_gear_items_gallery_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."nitf_gear_items"("id") ON DELETE cascade ON UPDATE no action;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint WHERE conname = 'nitf_gear_items_buy_links_parent_id_fk'
    ) THEN
      ALTER TABLE "nitf_gear_items_buy_links" ADD CONSTRAINT "nitf_gear_items_buy_links_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."nitf_gear_items"("id") ON DELETE cascade ON UPDATE no action;
    END IF;
  END $$;

  CREATE INDEX IF NOT EXISTS "nitf_gear_items_gallery_order_idx" ON "nitf_gear_items_gallery" USING btree ("_order");
  CREATE INDEX IF NOT EXISTS "nitf_gear_items_gallery_parent_id_idx" ON "nitf_gear_items_gallery" USING btree ("_parent_id");
  CREATE INDEX IF NOT EXISTS "nitf_gear_items_gallery_image_idx" ON "nitf_gear_items_gallery" USING btree ("image_id");
  CREATE INDEX IF NOT EXISTS "nitf_gear_items_buy_links_order_idx" ON "nitf_gear_items_buy_links" USING btree ("_order");
  CREATE INDEX IF NOT EXISTS "nitf_gear_items_buy_links_parent_id_idx" ON "nitf_gear_items_buy_links" USING btree ("_parent_id");
  CREATE UNIQUE INDEX IF NOT EXISTS "nitf_gear_items_slug_idx" ON "nitf_gear_items" USING btree ("slug");
`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  DROP TABLE IF EXISTS "nitf_gear_items_gallery" CASCADE;
  DROP TABLE IF EXISTS "nitf_gear_items_buy_links" CASCADE;
  DROP INDEX IF EXISTS "nitf_gear_items_slug_idx";
  ALTER TABLE "nitf_gear_items" DROP COLUMN IF EXISTS "slug";
  ALTER TABLE "nitf_gear_items" DROP COLUMN IF EXISTS "item_type";
`)
}
