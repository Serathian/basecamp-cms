import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "nitf_gear_types" (
      "id" serial PRIMARY KEY NOT NULL,
      "name" varchar NOT NULL,
      "slug" varchar,
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );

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
    ALTER TABLE "nitf_gear_items" ADD COLUMN IF NOT EXISTS "gear_type_id" integer;
    ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "nitf_gear_types_id" integer;

    DO $$ BEGIN
      ALTER TABLE "nitf_gear_items_gallery"
        ADD CONSTRAINT "nitf_gear_items_gallery_image_id_nitf_media_id_fk"
        FOREIGN KEY ("image_id") REFERENCES "public"."nitf_media"("id") ON DELETE set null ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN null; END $$;

    DO $$ BEGIN
      ALTER TABLE "nitf_gear_items_gallery"
        ADD CONSTRAINT "nitf_gear_items_gallery_parent_id_fk"
        FOREIGN KEY ("_parent_id") REFERENCES "public"."nitf_gear_items"("id") ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN null; END $$;

    DO $$ BEGIN
      ALTER TABLE "nitf_gear_items_buy_links"
        ADD CONSTRAINT "nitf_gear_items_buy_links_parent_id_fk"
        FOREIGN KEY ("_parent_id") REFERENCES "public"."nitf_gear_items"("id") ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN null; END $$;

    DO $$ BEGIN
      ALTER TABLE "nitf_gear_items"
        ADD CONSTRAINT "nitf_gear_items_gear_type_id_nitf_gear_types_id_fk"
        FOREIGN KEY ("gear_type_id") REFERENCES "public"."nitf_gear_types"("id") ON DELETE set null ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN null; END $$;

    DO $$ BEGIN
      ALTER TABLE "payload_locked_documents_rels"
        ADD CONSTRAINT "payload_locked_documents_rels_nitf_gear_types_fk"
        FOREIGN KEY ("nitf_gear_types_id") REFERENCES "public"."nitf_gear_types"("id") ON DELETE cascade ON UPDATE no action;
    EXCEPTION WHEN duplicate_object THEN null; END $$;

    CREATE UNIQUE INDEX IF NOT EXISTS "nitf_gear_types_name_idx" ON "nitf_gear_types" USING btree ("name");
    CREATE UNIQUE INDEX IF NOT EXISTS "nitf_gear_types_slug_idx" ON "nitf_gear_types" USING btree ("slug");
    CREATE INDEX IF NOT EXISTS "nitf_gear_types_updated_at_idx" ON "nitf_gear_types" USING btree ("updated_at");
    CREATE INDEX IF NOT EXISTS "nitf_gear_types_created_at_idx" ON "nitf_gear_types" USING btree ("created_at");

    CREATE INDEX IF NOT EXISTS "nitf_gear_items_gallery_order_idx" ON "nitf_gear_items_gallery" USING btree ("_order");
    CREATE INDEX IF NOT EXISTS "nitf_gear_items_gallery_parent_id_idx" ON "nitf_gear_items_gallery" USING btree ("_parent_id");
    CREATE INDEX IF NOT EXISTS "nitf_gear_items_gallery_image_idx" ON "nitf_gear_items_gallery" USING btree ("image_id");

    CREATE INDEX IF NOT EXISTS "nitf_gear_items_buy_links_order_idx" ON "nitf_gear_items_buy_links" USING btree ("_order");
    CREATE INDEX IF NOT EXISTS "nitf_gear_items_buy_links_parent_id_idx" ON "nitf_gear_items_buy_links" USING btree ("_parent_id");

    WITH base_slugs AS (
      SELECT
        id,
        COALESCE(
          NULLIF(
            TRIM(BOTH '-' FROM REGEXP_REPLACE(LOWER(CONCAT_WS('-', NULLIF(TRIM(brand), ''), NULLIF(TRIM(name), ''))), '[^a-z0-9]+', '-', 'g')),
            ''
          ),
          'gear-item-' || id::text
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
    UPDATE "nitf_gear_items" AS g
    SET "slug" = CASE
      WHEN r.rn = 1 AND NOT EXISTS (
        SELECT 1 FROM "nitf_gear_items" existing WHERE existing."slug" = r.base_slug AND existing.id <> r.id
      ) THEN r.base_slug
      ELSE r.base_slug || '-' || r.id::text
    END
    FROM ranked r
    WHERE g.id = r.id;

    CREATE UNIQUE INDEX IF NOT EXISTS "nitf_gear_items_slug_idx" ON "nitf_gear_items" USING btree ("slug");
    CREATE INDEX IF NOT EXISTS "nitf_gear_items_gear_type_idx" ON "nitf_gear_items" USING btree ("gear_type_id");
    CREATE INDEX IF NOT EXISTS "payload_locked_documents_rels_nitf_gear_types_id_idx" ON "payload_locked_documents_rels" USING btree ("nitf_gear_types_id");
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DROP INDEX IF EXISTS "payload_locked_documents_rels_nitf_gear_types_id_idx";
    DROP INDEX IF EXISTS "nitf_gear_items_gear_type_idx";
    DROP INDEX IF EXISTS "nitf_gear_items_slug_idx";
    ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_nitf_gear_types_fk";
    ALTER TABLE "nitf_gear_items" DROP CONSTRAINT IF EXISTS "nitf_gear_items_gear_type_id_nitf_gear_types_id_fk";
    ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "nitf_gear_types_id";
    ALTER TABLE "nitf_gear_items" DROP COLUMN IF EXISTS "gear_type_id";
    ALTER TABLE "nitf_gear_items" DROP COLUMN IF EXISTS "slug";
    DROP TABLE IF EXISTS "nitf_gear_items_buy_links" CASCADE;
    DROP TABLE IF EXISTS "nitf_gear_items_gallery" CASCADE;
    DROP TABLE IF EXISTS "nitf_gear_types" CASCADE;
  `)
}
