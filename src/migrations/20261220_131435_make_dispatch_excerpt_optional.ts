import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "nitf_dispatches" ALTER COLUMN "excerpt" DROP NOT NULL;`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   UPDATE "nitf_dispatches" SET "excerpt" = '' WHERE "excerpt" IS NULL;
   ALTER TABLE "nitf_dispatches" ALTER COLUMN "excerpt" SET NOT NULL;`)
}
