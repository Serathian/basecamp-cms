import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  CREATE TABLE IF NOT EXISTS "nitf_gear_sets_extra_items" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "name" varchar NOT NULL,
    "weight_grams" numeric,
    "note" varchar
  );

  DO $$ BEGIN
    ALTER TABLE "nitf_gear_sets_extra_items"
      ADD CONSTRAINT "nitf_gear_sets_extra_items_parent_id_fk"
      FOREIGN KEY ("_parent_id") REFERENCES "public"."nitf_gear_sets"("id")
      ON DELETE cascade ON UPDATE no action;
  EXCEPTION
    WHEN duplicate_object THEN NULL;
  END $$;

  CREATE INDEX IF NOT EXISTS "nitf_gear_sets_extra_items_order_idx" ON "nitf_gear_sets_extra_items" USING btree ("_order");
  CREATE INDEX IF NOT EXISTS "nitf_gear_sets_extra_items_parent_id_idx" ON "nitf_gear_sets_extra_items" USING btree ("_parent_id");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  DROP TABLE IF EXISTS "nitf_gear_sets_extra_items" CASCADE;`)
}
