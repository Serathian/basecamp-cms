import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    CREATE TYPE "public"."enum_nitf_locations_access_tier" AS ENUM('public', 'field_pass');
    CREATE TYPE "public"."enum_nitf_field_passes_status" AS ENUM('active', 'revoked');
    CREATE TYPE "public"."enum_nitf_field_passes_source" AS ENUM('polar', 'manual', 'test');

    CREATE TABLE "nitf_field_passes" (
      "id" serial PRIMARY KEY NOT NULL,
      "email" varchar NOT NULL,
      "status" "enum_nitf_field_passes_status" DEFAULT 'active' NOT NULL,
      "polar_customer_id" varchar,
      "polar_order_id" varchar,
      "polar_checkout_id" varchar,
      "polar_product_id" varchar,
      "amount_cents" numeric,
      "currency" varchar,
      "source" "enum_nitf_field_passes_source" DEFAULT 'polar' NOT NULL,
      "purchased_at" timestamp(3) with time zone,
      "last_login_at" timestamp(3) with time zone,
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );

    CREATE TABLE "nitf_magic_links" (
      "id" serial PRIMARY KEY NOT NULL,
      "email" varchar NOT NULL,
      "token_hash" varchar NOT NULL,
      "membership_id" integer,
      "expires_at" timestamp(3) with time zone NOT NULL,
      "consumed_at" timestamp(3) with time zone,
      "redirect_to" varchar,
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );

    CREATE TABLE "nitf_polar_events" (
      "id" serial PRIMARY KEY NOT NULL,
      "webhook_id" varchar NOT NULL,
      "event_type" varchar NOT NULL,
      "polar_order_id" varchar,
      "polar_checkout_id" varchar,
      "processed_at" timestamp(3) with time zone NOT NULL,
      "payload_summary" jsonb,
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );

    ALTER TABLE "nitf_locations" ADD COLUMN "access_tier" "public"."enum_nitf_locations_access_tier" DEFAULT 'public' NOT NULL;
    CREATE INDEX "nitf_locations_access_tier_idx" ON "nitf_locations" USING btree ("access_tier");

    ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "nitf_field_passes_id" integer;
    ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "nitf_magic_links_id" integer;
    ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "nitf_polar_events_id" integer;

    ALTER TABLE "nitf_magic_links" ADD CONSTRAINT "nitf_magic_links_membership_id_nitf_field_passes_id_fk" FOREIGN KEY ("membership_id") REFERENCES "public"."nitf_field_passes"("id") ON DELETE set null ON UPDATE no action;

    CREATE UNIQUE INDEX "nitf_field_passes_email_idx" ON "nitf_field_passes" USING btree ("email");
    CREATE INDEX "nitf_field_passes_polar_customer_id_idx" ON "nitf_field_passes" USING btree ("polar_customer_id");
    CREATE UNIQUE INDEX "nitf_field_passes_polar_order_id_idx" ON "nitf_field_passes" USING btree ("polar_order_id");
    CREATE INDEX "nitf_field_passes_polar_checkout_id_idx" ON "nitf_field_passes" USING btree ("polar_checkout_id");
    CREATE INDEX "nitf_field_passes_updated_at_idx" ON "nitf_field_passes" USING btree ("updated_at");
    CREATE INDEX "nitf_field_passes_created_at_idx" ON "nitf_field_passes" USING btree ("created_at");

    CREATE INDEX "nitf_magic_links_email_idx" ON "nitf_magic_links" USING btree ("email");
    CREATE UNIQUE INDEX "nitf_magic_links_token_hash_idx" ON "nitf_magic_links" USING btree ("token_hash");
    CREATE INDEX "nitf_magic_links_membership_idx" ON "nitf_magic_links" USING btree ("membership_id");
    CREATE INDEX "nitf_magic_links_updated_at_idx" ON "nitf_magic_links" USING btree ("updated_at");
    CREATE INDEX "nitf_magic_links_created_at_idx" ON "nitf_magic_links" USING btree ("created_at");

    CREATE UNIQUE INDEX "nitf_polar_events_webhook_id_idx" ON "nitf_polar_events" USING btree ("webhook_id");
    CREATE INDEX "nitf_polar_events_polar_order_id_idx" ON "nitf_polar_events" USING btree ("polar_order_id");
    CREATE INDEX "nitf_polar_events_polar_checkout_id_idx" ON "nitf_polar_events" USING btree ("polar_checkout_id");
    CREATE INDEX "nitf_polar_events_updated_at_idx" ON "nitf_polar_events" USING btree ("updated_at");
    CREATE INDEX "nitf_polar_events_created_at_idx" ON "nitf_polar_events" USING btree ("created_at");

    ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_nitf_field_passes_fk" FOREIGN KEY ("nitf_field_passes_id") REFERENCES "public"."nitf_field_passes"("id") ON DELETE cascade ON UPDATE no action;
    ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_nitf_magic_links_fk" FOREIGN KEY ("nitf_magic_links_id") REFERENCES "public"."nitf_magic_links"("id") ON DELETE cascade ON UPDATE no action;
    ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_nitf_polar_events_fk" FOREIGN KEY ("nitf_polar_events_id") REFERENCES "public"."nitf_polar_events"("id") ON DELETE cascade ON UPDATE no action;

    CREATE INDEX "payload_locked_documents_rels_nitf_field_passes_id_idx" ON "payload_locked_documents_rels" USING btree ("nitf_field_passes_id");
    CREATE INDEX "payload_locked_documents_rels_nitf_magic_links_id_idx" ON "payload_locked_documents_rels" USING btree ("nitf_magic_links_id");
    CREATE INDEX "payload_locked_documents_rels_nitf_polar_events_id_idx" ON "payload_locked_documents_rels" USING btree ("nitf_polar_events_id");
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_nitf_field_passes_fk";
    ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_nitf_magic_links_fk";
    ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_nitf_polar_events_fk";

    DROP INDEX IF EXISTS "payload_locked_documents_rels_nitf_field_passes_id_idx";
    DROP INDEX IF EXISTS "payload_locked_documents_rels_nitf_magic_links_id_idx";
    DROP INDEX IF EXISTS "payload_locked_documents_rels_nitf_polar_events_id_idx";

    ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "nitf_field_passes_id";
    ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "nitf_magic_links_id";
    ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "nitf_polar_events_id";

    DROP INDEX IF EXISTS "nitf_locations_access_tier_idx";
    ALTER TABLE "nitf_locations" DROP COLUMN IF EXISTS "access_tier";

    DROP TABLE IF EXISTS "nitf_polar_events" CASCADE;
    DROP TABLE IF EXISTS "nitf_magic_links" CASCADE;
    DROP TABLE IF EXISTS "nitf_field_passes" CASCADE;

    DROP TYPE IF EXISTS "public"."enum_nitf_locations_access_tier";
    DROP TYPE IF EXISTS "public"."enum_nitf_field_passes_status";
    DROP TYPE IF EXISTS "public"."enum_nitf_field_passes_source";
  `)
}
