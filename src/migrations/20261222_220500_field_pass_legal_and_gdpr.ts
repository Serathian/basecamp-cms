import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    ALTER TABLE "nitf_field_passes" ADD COLUMN IF NOT EXISTS "email_hash" varchar;

    UPDATE "nitf_field_passes"
    SET "email_hash" = encode(sha256(('field_pass_email:' || lower(trim("email")))::bytea), 'hex')
    WHERE "email_hash" IS NULL AND "email" IS NOT NULL;

    UPDATE "nitf_field_passes"
    SET "email_hash" = encode(sha256(('legacy_field_pass:' || "id"::text)::bytea), 'hex')
    WHERE "email_hash" IS NULL;

    ALTER TABLE "nitf_field_passes" ALTER COLUMN "email_hash" SET NOT NULL;

    DROP INDEX IF EXISTS "nitf_field_passes_email_idx";
    CREATE UNIQUE INDEX IF NOT EXISTS "nitf_field_passes_email_hash_idx"
      ON "nitf_field_passes" USING btree ("email_hash");
    ALTER TABLE "nitf_field_passes" DROP COLUMN IF EXISTS "email";

    CREATE TABLE IF NOT EXISTS "nitf_legal_settings" (
      "id" serial PRIMARY KEY NOT NULL,
      "operator_name" varchar DEFAULT 'Jake Reddy' NOT NULL,
      "contact_email" varchar DEFAULT 'hello@nerdintheforest.com' NOT NULL,
      "location_country" varchar DEFAULT 'Finland' NOT NULL,
      "postal_address" varchar,
      "business_id" varchar,
      "last_updated" timestamp(3) with time zone,
      "terms_markdown" varchar DEFAULT '' NOT NULL,
      "privacy_markdown" varchar DEFAULT '' NOT NULL,
      "refund_markdown" varchar DEFAULT '' NOT NULL,
      "updated_at" timestamp(3) with time zone,
      "created_at" timestamp(3) with time zone
    );
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DROP TABLE IF EXISTS "nitf_legal_settings" CASCADE;

    ALTER TABLE "nitf_field_passes" ADD COLUMN IF NOT EXISTS "email" varchar;
    UPDATE "nitf_field_passes"
    SET "email" = 'redacted-' || "id"::text || '@example.invalid'
    WHERE "email" IS NULL;
    ALTER TABLE "nitf_field_passes" ALTER COLUMN "email" SET NOT NULL;

    DROP INDEX IF EXISTS "nitf_field_passes_email_hash_idx";
    CREATE UNIQUE INDEX IF NOT EXISTS "nitf_field_passes_email_idx"
      ON "nitf_field_passes" USING btree ("email");
    ALTER TABLE "nitf_field_passes" DROP COLUMN IF EXISTS "email_hash";
  `)
}
