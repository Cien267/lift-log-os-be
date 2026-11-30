import { MigrationInterface, QueryRunner } from 'typeorm';

/** B16 settings parity: FE DEFAULT_SETTINGS. */
export class AddNotificationDefaults1792000000000 implements MigrationInterface {
  name = 'AddNotificationDefaults1792000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "user_settings" ALTER COLUMN "default_rest" SET DEFAULT 120`);
    await queryRunner.query(`ALTER TABLE "user_settings" ALTER COLUMN "notifications_enabled" SET DEFAULT false`);
    await queryRunner.query(`ALTER TABLE "user_settings" ALTER COLUMN "training_assistant" SET DEFAULT false`);
    await queryRunner.query(`ALTER TABLE "user_settings" ALTER COLUMN "weekly_goal" SET DEFAULT 4`);
    await queryRunner.query(
      `ALTER TABLE "user_settings" ALTER COLUMN "available_equipment" SET DEFAULT ARRAY['barbell','dumbbell','bench','pullup-bar','machine','cable','bodyweight','band']::public.user_settings_available_equipment_enum[]`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "user_settings" ALTER COLUMN "default_rest" SET DEFAULT 90`);
    await queryRunner.query(`ALTER TABLE "user_settings" ALTER COLUMN "notifications_enabled" SET DEFAULT true`);
    await queryRunner.query(`ALTER TABLE "user_settings" ALTER COLUMN "training_assistant" SET DEFAULT true`);
    await queryRunner.query(`ALTER TABLE "user_settings" ALTER COLUMN "weekly_goal" DROP DEFAULT`);
    await queryRunner.query(`ALTER TABLE "user_settings" ALTER COLUMN "available_equipment" SET DEFAULT '{}'`);
  }
}
