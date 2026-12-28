import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS "nitf_dispatches_location_updates" (
      "_order" integer NOT NULL,
      "_parent_id" integer NOT NULL,
      "id" varchar PRIMARY KEY NOT NULL,
      "location_id" integer NOT NULL,
      "condition_note" varchar NOT NULL,
      "date" timestamp(3) with time zone
    );

    DO $$ BEGIN
      ALTER TABLE "nitf_dispatches_location_updates"
        ADD CONSTRAINT "nitf_dispatches_location_updates_location_id_nitf_locations_id_fk"
        FOREIGN KEY ("location_id") REFERENCES "public"."nitf_locations"("id")
        ON DELETE set null ON UPDATE no action;
    EXCEPTION
      WHEN duplicate_object THEN null;
    END $$;

    DO $$ BEGIN
      ALTER TABLE "nitf_dispatches_location_updates"
        ADD CONSTRAINT "nitf_dispatches_location_updates_parent_id_fk"
        FOREIGN KEY ("_parent_id") REFERENCES "public"."nitf_dispatches"("id")
        ON DELETE cascade ON UPDATE no action;
    EXCEPTION
      WHEN duplicate_object THEN null;
    END $$;

    CREATE INDEX IF NOT EXISTS "nitf_dispatches_location_updates_order_idx"
      ON "nitf_dispatches_location_updates" USING btree ("_order");
    CREATE INDEX IF NOT EXISTS "nitf_dispatches_location_updates_parent_id_idx"
      ON "nitf_dispatches_location_updates" USING btree ("_parent_id");
    CREATE INDEX IF NOT EXISTS "nitf_dispatches_location_updates_location_idx"
      ON "nitf_dispatches_location_updates" USING btree ("location_id");
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DROP INDEX IF EXISTS "nitf_dispatches_location_updates_location_idx";
    DROP INDEX IF EXISTS "nitf_dispatches_location_updates_parent_id_idx";
    DROP INDEX IF EXISTS "nitf_dispatches_location_updates_order_idx";
    ALTER TABLE "nitf_dispatches_location_updates"
      DROP CONSTRAINT IF EXISTS "nitf_dispatches_location_updates_parent_id_fk";
    ALTER TABLE "nitf_dispatches_location_updates"
      DROP CONSTRAINT IF EXISTS "nitf_dispatches_location_updates_location_id_nitf_locations_id_fk";
    DROP TABLE IF EXISTS "nitf_dispatches_location_updates" CASCADE;
  `)
}
