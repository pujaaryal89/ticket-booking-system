import { MigrationInterface, QueryRunner } from 'typeorm';

export class Init1797086652187 implements MigrationInterface {
  name = 'Init1797086652187';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "tiers" ("id" SERIAL NOT NULL, "name" character varying(50) NOT NULL, "price_cents" integer NOT NULL, "available" integer NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_ef8721c02725f7720897bfc358b" UNIQUE ("name"), CONSTRAINT "CHK_tiers_available_non_negative" CHECK ("available" >= 0), CONSTRAINT "PK_908405492b9b2c2ae1cea1e1cc0" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "users" ("id" SERIAL NOT NULL, "email" character varying(255) NOT NULL, "name" character varying(100) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email"), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."bookings_status_enum" AS ENUM('pending', 'confirmed', 'failed', 'expired')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."bookings_payment_method_enum" AS ENUM('esewa', 'khalti')`,
    );
    await queryRunner.query(
      `CREATE TABLE "bookings" ("id" SERIAL NOT NULL, "user_id" integer NOT NULL, "tier_id" integer NOT NULL, "quantity" integer NOT NULL DEFAULT '1', "amount_cents" integer NOT NULL, "status" "public"."bookings_status_enum" NOT NULL DEFAULT 'pending', "payment_method" "public"."bookings_payment_method_enum" NOT NULL, "payment_reference" character varying(100), "idempotency_key" character varying(100) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_bookings_amount_positive" CHECK ("amount_cents" > 0), CONSTRAINT "CHK_bookings_quantity_positive" CHECK ("quantity" > 0), CONSTRAINT "PK_bee6805982cc1e248e94ce94957" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_64cd97487c5c42806458ab5520" ON "bookings"  ("user_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_151f000300f6b92a2384af81cd" ON "bookings"  ("tier_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_bookings_idempotency_key" ON "bookings"  ("idempotency_key") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_bookings_status_created_at" ON "bookings"  ("status", "created_at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "bookings" ADD CONSTRAINT "FK_64cd97487c5c42806458ab5520c" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "bookings" ADD CONSTRAINT "FK_151f000300f6b92a2384af81cdf" FOREIGN KEY ("tier_id") REFERENCES "tiers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "bookings" DROP CONSTRAINT "FK_151f000300f6b92a2384af81cdf"`,
    );
    await queryRunner.query(
      `ALTER TABLE "bookings" DROP CONSTRAINT "FK_64cd97487c5c42806458ab5520c"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_bookings_status_created_at"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."UQ_bookings_idempotency_key"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_151f000300f6b92a2384af81cd"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_64cd97487c5c42806458ab5520"`,
    );
    await queryRunner.query(`DROP TABLE "bookings"`);
    await queryRunner.query(
      `DROP TYPE "public"."bookings_payment_method_enum"`,
    );
    await queryRunner.query(`DROP TYPE "public"."bookings_status_enum"`);
    await queryRunner.query(`DROP TABLE "users"`);
    await queryRunner.query(`DROP TABLE "tiers"`);
  }
}
