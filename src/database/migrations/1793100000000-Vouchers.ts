import { MigrationInterface, QueryRunner } from "typeorm";

export class Vouchers1793100000000 implements MigrationInterface {
    name = 'Vouchers1793100000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "vouchers" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "branchId" uuid NOT NULL, "code" character varying(32) NOT NULL, "name" character varying(100) NOT NULL, "discountType" character varying NOT NULL, "discountValue" numeric(12,2) NOT NULL, "maxDiscount" numeric(12,2), "minOrderAmount" numeric(12,2) NOT NULL DEFAULT '0', "startsAt" TIMESTAMP WITH TIME ZONE, "endsAt" TIMESTAMP WITH TIME ZONE, "usageLimit" integer, "usedCount" integer NOT NULL DEFAULT '0', "isActive" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_ed1b7dd909a696560763acdbc04" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_vouchers_branch_code" ON "vouchers" ("branchId", "code")`);
        await queryRunner.query(`ALTER TABLE "vouchers" ADD CONSTRAINT "FK_5d37c489d81dbacadf60853cbba" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "orders" ADD "voucherId" uuid`);
        await queryRunner.query(`ALTER TABLE "orders" ADD "voucherCode" character varying`);
        await queryRunner.query(`ALTER TABLE "orders" ADD "discountAmount" numeric(12,2) NOT NULL DEFAULT '0'`);
        await queryRunner.query(`CREATE INDEX "IDX_4b8f5c0785f1c7e5255b72609c" ON "orders" ("voucherId")`);
        await queryRunner.query(`ALTER TABLE "orders" ADD CONSTRAINT "FK_4b8f5c0785f1c7e5255b72609cf" FOREIGN KEY ("voucherId") REFERENCES "vouchers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "orders" DROP CONSTRAINT "FK_4b8f5c0785f1c7e5255b72609cf"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_4b8f5c0785f1c7e5255b72609c"`);
        await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN "discountAmount"`);
        await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN "voucherCode"`);
        await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN "voucherId"`);
        await queryRunner.query(`ALTER TABLE "vouchers" DROP CONSTRAINT "FK_5d37c489d81dbacadf60853cbba"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_vouchers_branch_code"`);
        await queryRunner.query(`DROP TABLE "vouchers"`);
    }
}
