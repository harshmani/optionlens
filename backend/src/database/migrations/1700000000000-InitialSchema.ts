import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1700000000000 implements MigrationInterface {
  name = 'InitialSchema1700000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto"`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "users" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "email" character varying(255) NOT NULL,
        "password_hash" character varying(255) NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_users_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_users_email" UNIQUE ("email")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "strategies" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "name" character varying(80) NOT NULL,
        "chain_snapshot_id" character varying(64) NOT NULL,
        "symbol" character varying(32) NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_strategies_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_strategies_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_strategies_user_id" ON "strategies" ("user_id")
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "strategy_legs" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "strategy_id" uuid NOT NULL,
        "leg_order" integer NOT NULL,
        "side" character varying(4) NOT NULL,
        "type" character varying(2) NOT NULL,
        "strike" numeric(12,2) NOT NULL,
        "expiry" character varying(10) NOT NULL,
        "lots" integer NOT NULL,
        "ltp" numeric(12,2) NOT NULL,
        CONSTRAINT "PK_strategy_legs_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_strategy_legs_strategy" FOREIGN KEY ("strategy_id")
          REFERENCES "strategies"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_strategy_legs_strategy_id" ON "strategy_legs" ("strategy_id")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_strategy_legs_strategy_id"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "strategy_legs"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_strategies_user_id"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "strategies"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "users"`);
  }
}
