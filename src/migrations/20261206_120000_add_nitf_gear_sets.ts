import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    CREATE TYPE "public"."enum_nitf_gear_sets_category" AS ENUM(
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
    CREATE TYPE "public"."enum_nitf_loadouts_gear_sets_status" AS ENUM(
      'packed',
      'essential',
      'worn',
      'consumable'
    );

    CREATE TABLE "nitf_gear_sets" (
      "id" serial PRIMARY KEY NOT NULL,
      "name" varchar NOT NULL,
      "slug" varchar NOT NULL,
      "category" "enum_nitf_gear_sets_category" NOT NULL,
      "spec_note" varchar,
      "description" varchar,
      "image_id" integer,
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );

    CREATE TABLE "nitf_gear_sets_rels" (
      "id" serial PRIMARY KEY NOT NULL,
      "order" integer,
      "parent_id" integer NOT NULL,
      "path" varchar NOT NULL,
      "nitf_gear_items_id" integer
    );

    CREATE TABLE "nitf_loadouts_gear_sets" (
      "_order" integer NOT NULL,
      "_parent_id" integer NOT NULL,
      "id" varchar PRIMARY KEY NOT NULL,
      "gear_set_id" integer,
      "status" "enum_nitf_loadouts_gear_sets_status" DEFAULT 'packed' NOT NULL,
      "custom_note" varchar
    );

    ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "nitf_gear_sets_id" integer;

    ALTER TABLE "nitf_gear_sets" ADD CONSTRAINT "nitf_gear_sets_image_id_nitf_media_id_fk"
      FOREIGN KEY ("image_id") REFERENCES "public"."nitf_media"("id") ON DELETE set null ON UPDATE no action;

    ALTER TABLE "nitf_gear_sets_rels" ADD CONSTRAINT "nitf_gear_sets_rels_parent_fk"
      FOREIGN KEY ("parent_id") REFERENCES "public"."nitf_gear_sets"("id") ON DELETE cascade ON UPDATE no action;
    ALTER TABLE "nitf_gear_sets_rels" ADD CONSTRAINT "nitf_gear_sets_rels_nitf_gear_items_fk"
      FOREIGN KEY ("nitf_gear_items_id") REFERENCES "public"."nitf_gear_items"("id") ON DELETE cascade ON UPDATE no action;

    ALTER TABLE "nitf_loadouts_gear_sets" ADD CONSTRAINT "nitf_loadouts_gear_sets_gear_set_id_nitf_gear_sets_id_fk"
      FOREIGN KEY ("gear_set_id") REFERENCES "public"."nitf_gear_sets"("id") ON DELETE set null ON UPDATE no action;
    ALTER TABLE "nitf_loadouts_gear_sets" ADD CONSTRAINT "nitf_loadouts_gear_sets_parent_id_fk"
      FOREIGN KEY ("_parent_id") REFERENCES "public"."nitf_loadouts"("id") ON DELETE cascade ON UPDATE no action;

    ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_nitf_gear_sets_fk"
      FOREIGN KEY ("nitf_gear_sets_id") REFERENCES "public"."nitf_gear_sets"("id") ON DELETE cascade ON UPDATE no action;

    CREATE UNIQUE INDEX "nitf_gear_sets_slug_idx" ON "nitf_gear_sets" USING btree ("slug");
    CREATE INDEX "nitf_gear_sets_image_idx" ON "nitf_gear_sets" USING btree ("image_id");
    CREATE INDEX "nitf_gear_sets_updated_at_idx" ON "nitf_gear_sets" USING btree ("updated_at");
    CREATE INDEX "nitf_gear_sets_created_at_idx" ON "nitf_gear_sets" USING btree ("created_at");

    CREATE INDEX "nitf_gear_sets_rels_order_idx" ON "nitf_gear_sets_rels" USING btree ("order");
    CREATE INDEX "nitf_gear_sets_rels_parent_idx" ON "nitf_gear_sets_rels" USING btree ("parent_id");
    CREATE INDEX "nitf_gear_sets_rels_path_idx" ON "nitf_gear_sets_rels" USING btree ("path");
    CREATE INDEX "nitf_gear_sets_rels_nitf_gear_items_id_idx" ON "nitf_gear_sets_rels" USING btree ("nitf_gear_items_id");

    CREATE INDEX "nitf_loadouts_gear_sets_order_idx" ON "nitf_loadouts_gear_sets" USING btree ("_order");
    CREATE INDEX "nitf_loadouts_gear_sets_parent_id_idx" ON "nitf_loadouts_gear_sets" USING btree ("_parent_id");
    CREATE INDEX "nitf_loadouts_gear_sets_gear_set_idx" ON "nitf_loadouts_gear_sets" USING btree ("gear_set_id");

    CREATE INDEX "payload_locked_documents_rels_nitf_gear_sets_id_idx" ON "payload_locked_documents_rels" USING btree ("nitf_gear_sets_id");
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_nitf_gear_sets_fk";
    DROP INDEX IF EXISTS "payload_locked_documents_rels_nitf_gear_sets_id_idx";
    ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "nitf_gear_sets_id";

    DROP TABLE IF EXISTS "nitf_loadouts_gear_sets" CASCADE;
    DROP TABLE IF EXISTS "nitf_gear_sets_rels" CASCADE;
    DROP TABLE IF EXISTS "nitf_gear_sets" CASCADE;

    DROP TYPE IF EXISTS "public"."enum_nitf_loadouts_gear_sets_status";
    DROP TYPE IF EXISTS "public"."enum_nitf_gear_sets_category";
  `)
}
