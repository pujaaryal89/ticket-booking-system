import { MigrationInterface, QueryRunner } from "typeorm";

export class AddGatewayColumns1797300000000 implements MigrationInterface {
    name = 'AddGatewayColumns1797300000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "bookings" ADD "gateway_txn_id" character varying(100)`);
        await queryRunner.query(`ALTER TABLE "bookings" ADD "gateway_payment_url" character varying(500)`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_bookings_gateway_txn_id" ON "bookings" ("gateway_txn_id") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."UQ_bookings_gateway_txn_id"`);
        await queryRunner.query(`ALTER TABLE "bookings" DROP COLUMN "gateway_payment_url"`);
        await queryRunner.query(`ALTER TABLE "bookings" DROP COLUMN "gateway_txn_id"`);
    }

}
