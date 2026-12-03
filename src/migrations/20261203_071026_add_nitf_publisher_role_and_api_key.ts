import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_users_roles" ADD VALUE IF NOT EXISTS 'nitf_publisher';
  UPDATE "users" SET "roles" = 'admin' WHERE "roles" IS NULL;
  ALTER TABLE "users" ALTER COLUMN "roles" SET NOT NULL;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "enable_a_p_i_key" boolean;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "api_key" varchar;
  ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "api_key_index" varchar;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "users" ALTER COLUMN "roles" SET DATA TYPE text;
  ALTER TABLE "users" ALTER COLUMN "roles" SET DEFAULT 'admin'::text;
  DROP TYPE "public"."enum_users_roles";
  CREATE TYPE "public"."enum_users_roles" AS ENUM('admin');
  ALTER TABLE "users" ALTER COLUMN "roles" SET DEFAULT 'admin'::"public"."enum_users_roles";
  ALTER TABLE "users" ALTER COLUMN "roles" SET DATA TYPE "public"."enum_users_roles" USING "roles"::"public"."enum_users_roles";
  ALTER TABLE "users" ALTER COLUMN "roles" DROP NOT NULL;
  ALTER TABLE "users" DROP COLUMN "enable_a_p_i_key";
  ALTER TABLE "users" DROP COLUMN "api_key";
  ALTER TABLE "users" DROP COLUMN "api_key_index";`)
}
