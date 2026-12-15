import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "nitf_loadouts_gallery" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"image_id" integer NOT NULL,
  	"caption" varchar
  );
  
  ALTER TABLE "nitf_loadouts" ADD COLUMN "hero_image_id" integer;
  ALTER TABLE "nitf_loadouts_gallery" ADD CONSTRAINT "nitf_loadouts_gallery_image_id_nitf_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."nitf_media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "nitf_loadouts_gallery" ADD CONSTRAINT "nitf_loadouts_gallery_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."nitf_loadouts"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "nitf_loadouts_gallery_order_idx" ON "nitf_loadouts_gallery" USING btree ("_order");
  CREATE INDEX "nitf_loadouts_gallery_parent_id_idx" ON "nitf_loadouts_gallery" USING btree ("_parent_id");
  CREATE INDEX "nitf_loadouts_gallery_image_idx" ON "nitf_loadouts_gallery" USING btree ("image_id");
  ALTER TABLE "nitf_loadouts" ADD CONSTRAINT "nitf_loadouts_hero_image_id_nitf_media_id_fk" FOREIGN KEY ("hero_image_id") REFERENCES "public"."nitf_media"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "nitf_loadouts_hero_image_idx" ON "nitf_loadouts" USING btree ("hero_image_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "nitf_loadouts_gallery" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "nitf_loadouts_gallery" CASCADE;
  ALTER TABLE "nitf_loadouts" DROP CONSTRAINT "nitf_loadouts_hero_image_id_nitf_media_id_fk";
  DROP INDEX "nitf_loadouts_hero_image_idx";
  ALTER TABLE "nitf_loadouts" DROP COLUMN "hero_image_id";`)
}
