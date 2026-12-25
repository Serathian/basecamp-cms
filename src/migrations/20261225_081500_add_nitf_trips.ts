import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "nitf_trips" (
      "id" serial PRIMARY KEY NOT NULL,
      "title" varchar NOT NULL,
      "slug" varchar NOT NULL,
      "summary" varchar,
      "total_days" numeric NOT NULL,
      "start_date" timestamp(3) with time zone,
      "end_date" timestamp(3) with time zone,
      "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
      "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS "nitf_trips_slug_idx" ON "nitf_trips" USING btree ("slug");
    CREATE INDEX IF NOT EXISTS "nitf_trips_updated_at_idx" ON "nitf_trips" USING btree ("updated_at");
    CREATE INDEX IF NOT EXISTS "nitf_trips_created_at_idx" ON "nitf_trips" USING btree ("created_at");

    ALTER TABLE "payload_locked_documents_rels" ADD COLUMN IF NOT EXISTS "nitf_trips_id" integer;

    DO $$ BEGIN
      ALTER TABLE "payload_locked_documents_rels"
        ADD CONSTRAINT "payload_locked_documents_rels_nitf_trips_fk"
        FOREIGN KEY ("nitf_trips_id") REFERENCES "public"."nitf_trips"("id")
        ON DELETE cascade ON UPDATE no action;
    EXCEPTION
      WHEN duplicate_object THEN null;
    END $$;

    CREATE INDEX IF NOT EXISTS "payload_locked_documents_rels_nitf_trips_id_idx"
      ON "payload_locked_documents_rels" USING btree ("nitf_trips_id");

    ALTER TABLE "nitf_dispatches" ADD COLUMN IF NOT EXISTS "trip_id" integer;
    ALTER TABLE "nitf_dispatches" ADD COLUMN IF NOT EXISTS "day_number" numeric;

    DO $$ BEGIN
      ALTER TABLE "nitf_dispatches"
        ADD CONSTRAINT "nitf_dispatches_trip_id_nitf_trips_id_fk"
        FOREIGN KEY ("trip_id") REFERENCES "public"."nitf_trips"("id")
        ON DELETE set null ON UPDATE no action;
    EXCEPTION
      WHEN duplicate_object THEN null;
    END $$;

    CREATE INDEX IF NOT EXISTS "nitf_dispatches_trip_idx" ON "nitf_dispatches" USING btree ("trip_id");
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DROP INDEX IF EXISTS "nitf_dispatches_trip_idx";
    ALTER TABLE "nitf_dispatches" DROP CONSTRAINT IF EXISTS "nitf_dispatches_trip_id_nitf_trips_id_fk";
    ALTER TABLE "nitf_dispatches" DROP COLUMN IF EXISTS "day_number";
    ALTER TABLE "nitf_dispatches" DROP COLUMN IF EXISTS "trip_id";

    DROP INDEX IF EXISTS "payload_locked_documents_rels_nitf_trips_id_idx";
    ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT IF EXISTS "payload_locked_documents_rels_nitf_trips_fk";
    ALTER TABLE "payload_locked_documents_rels" DROP COLUMN IF EXISTS "nitf_trips_id";

    DROP INDEX IF EXISTS "nitf_trips_created_at_idx";
    DROP INDEX IF EXISTS "nitf_trips_updated_at_idx";
    DROP INDEX IF EXISTS "nitf_trips_slug_idx";
    DROP TABLE IF EXISTS "nitf_trips" CASCADE;
  `)
}
