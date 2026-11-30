import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { UserRole } from '../enums/forge.enums';
import { UpdateSettingsDto } from '../../modules/settings/dto/update-settings.dto';
import { RegisterDto } from '../../modules/auth/dto/register.dto';
import { UpdateUserRoleDto } from '../../modules/admin/dto/update-user-role.dto';
import { PullQueryDto } from '../../modules/sync/dto/pull-query.dto';
import { PushChangesDto } from '../../modules/sync/dto/push-changes.dto';
import { WorkoutSetInputDto } from '../../modules/workouts/dto/workout-set-input.dto';
import { CreateExerciseDto } from '../../modules/exercises/dto/create-exercise.dto';
import { CreateBodyMeasurementDto } from '../../modules/body/dto/create-body-measurement';

const body = { type: 'body' as const, data: '' };

function globalPipe() {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });
}

describe('ValidationPipe semantics (global config)', () => {
  const pipe = globalPipe();

  it('whitelist + forbidNonWhitelisted: unknown -> 400', async () => {
    await expect(
      pipe.transform(
        { unit: 'kg', evil: 1 },
        { ...body, metatype: UpdateSettingsDto },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('whitelist strip (no forbid) removes unknown', async () => {
    const p = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: false,
      transform: true,
    });
    const out = await p.transform(
      { unit: 'kg', evil: 1 },
      { ...body, metatype: UpdateSettingsDto },
    );
    expect((out as Record<string, unknown>).evil).toBeUndefined();
    expect((out as { unit: string }).unit).toBe('kg');
  });

  it('transform -> instance of metatype', async () => {
    const out = await pipe.transform(
      { role: UserRole.Admin },
      { ...body, metatype: UpdateUserRoleDto },
    );
    expect(out).toBeInstanceOf(UpdateUserRoleDto);
  });

  it('invalid -> 400', async () => {
    await expect(
      pipe.transform(
        { role: 'nope' },
        { ...body, metatype: UpdateUserRoleDto },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  describe('RegisterDto', () => {
    const valid = {
      email: ' U@Example.COM ',
      name: '  Nguyen  ',
      password: 'Secret1234',
    };
    it('normalizes email + trim name + transform', async () => {
      const out = (await pipe.transform(valid, {
        ...body,
        metatype: RegisterDto,
      })) as RegisterDto;
      expect(out.email).toBe('u@example.com');
      expect(out.name).toBe('Nguyen');
      expect(out).toBeInstanceOf(RegisterDto);
    });
    it('rejects bad email + weak password + short name', async () => {
      await expect(
        pipe.transform(
          { ...valid, email: 'x' },
          { ...body, metatype: RegisterDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        pipe.transform(
          { ...valid, password: 'short' },
          { ...body, metatype: RegisterDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        pipe.transform(
          { ...valid, name: 'a' },
          { ...body, metatype: RegisterDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('UpdateSettingsDto', () => {
    it('undefined field omitted = no change', async () => {
      const out = await pipe.transform(
        {},
        { ...body, metatype: UpdateSettingsDto },
      );
      expect(Object.keys(out as object)).toEqual([]);
    });
    it('null rejected for NOT NULL but allowed for nullable', async () => {
      await expect(
        pipe.transform(
          { unit: null },
          { ...body, metatype: UpdateSettingsDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      const out = await pipe.transform(
        { weeklyGoal: null, targetWeight: null },
        { ...body, metatype: UpdateSettingsDto },
      );
      expect((out as UpdateSettingsDto).weeklyGoal).toBeNull();
    });
    it('range/enum', async () => {
      await expect(
        pipe.transform(
          { defaultRest: 5 },
          { ...body, metatype: UpdateSettingsDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        pipe.transform(
          { unit: 'nope' },
          { ...body, metatype: UpdateSettingsDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('PullQueryDto', () => {
    it('limit default 300 + Type Number + max', async () => {
      const out = (await pipe.transform(
        {},
        { ...body, metatype: PullQueryDto },
      )) as PullQueryDto;
      expect(out.limit).toBe(300);
      await expect(
        pipe.transform({ limit: '1001' }, { ...body, metatype: PullQueryDto }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        pipe.transform({ limit: '0' }, { ...body, metatype: PullQueryDto }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('PushChangesDto', () => {
    it('changes array min1 max500; per-row not validated here', async () => {
      await expect(
        pipe.transform({ changes: [] }, { ...body, metatype: PushChangesDto }),
      ).rejects.toBeInstanceOf(BadRequestException);
      const out = await pipe.transform(
        { changes: [{ anything: true }] },
        { ...body, metatype: PushChangesDto },
      );
      expect((out as PushChangesDto).changes.length).toBe(1); // element-level handled by SyncService
    });
  });

  describe('WorkoutSetInputDto', () => {
    it('performedAt toDate + numbers + validation', async () => {
      const out = (await pipe.transform(
        { weight: 100, reps: 5, performedAt: 1000 },
        { ...body, metatype: WorkoutSetInputDto },
      )) as WorkoutSetInputDto;
      expect(out.performedAt).toBeInstanceOf(Date);
      expect(out.performedAt.getTime()).toBe(1000);
      await expect(
        pipe.transform(
          { weight: 100, reps: 5.5, performedAt: new Date() },
          { ...body, metatype: WorkoutSetInputDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        pipe.transform(
          { weight: -1, reps: 5, performedAt: new Date() },
          { ...body, metatype: WorkoutSetInputDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('CreateExerciseDto + CreateBodyMeasurementDto', () => {
    it('exercise valid + invalid enum', async () => {
      const valid = {
        name: 'Bench',
        muscleGroup: 'chest',
        equipment: 'barbell',
        category: 'compound',
      };
      await expect(
        pipe.transform(valid, { ...body, metatype: CreateExerciseDto }),
      ).resolves.toBeInstanceOf(CreateExerciseDto);
      await expect(
        pipe.transform(
          { ...valid, equipment: 'nope' },
          { ...body, metatype: CreateExerciseDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
    it('body measurement: `date` `@IsDateString` (required) + `weight` `@IsNumber`, whitelist keeps validated fields', async () => {
      // Known finding fix: `@ApiProperty` alone did NOT satisfy `whitelist`; `date`/`weight` had no class-validator.
      // Now `date` `@IsDateString` (required) and `weight` `@IsNumber`.
      await expect(
        pipe.transform(
          { date: '2026-01-02' },
          { ...body, metatype: CreateBodyMeasurementDto },
        ),
      ).resolves.toBeInstanceOf(CreateBodyMeasurementDto);
      await expect(
        pipe.transform(
          { date: '2026-01-02', weight: 80 },
          { ...body, metatype: CreateBodyMeasurementDto },
        ),
      ).resolves.toBeInstanceOf(CreateBodyMeasurementDto);
      // missing required `date`
      await expect(
        pipe.transform(
          { weight: 80 },
          { ...body, metatype: CreateBodyMeasurementDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      // invalid `date` format
      await expect(
        pipe.transform(
          { date: 'not-a-date', weight: 80 },
          { ...body, metatype: CreateBodyMeasurementDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      // `weight` must be a number
      await expect(
        pipe.transform(
          { date: '2026-01-02', weight: 'heavy' },
          { ...body, metatype: CreateBodyMeasurementDto },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });
});
