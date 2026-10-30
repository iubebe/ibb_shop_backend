import { MigrationInterface, QueryRunner } from "typeorm";

export class ShopSetup1793100000000 implements MigrationInterface {
    name = 'ShopSetup1793100000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."branches_shoptype_enum" AS ENUM('food', 'flower')`);
        await queryRunner.query(`ALTER TABLE "branches" ADD "shopType" "public"."branches_shoptype_enum"`);
        await queryRunner.query(`ALTER TABLE "branches" ADD "setupCompletedAt" TIMESTAMP WITH TIME ZONE`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "branches" DROP COLUMN "setupCompletedAt"`);
        await queryRunner.query(`ALTER TABLE "branches" DROP COLUMN "shopType"`);
        await queryRunner.query(`DROP TYPE "public"."branches_shoptype_enum"`);
    }
}
