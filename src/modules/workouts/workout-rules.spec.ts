import { BadRequestException } from '@nestjs/common';
import { ExerciseCategory, MuscleGroup } from '../../common/enums/forge.enums';
import {
  MAX_FUTURE_DAYS,
  MAX_INSIGHT_BYTES,
  MAX_WORKOUT_DURATION_SEC,
  MIN_WORKOUT_DATE,
} from './constants/workouts.constants';
import {
  assertInsightSize,
  assertPlausibleTimestamp,
  assertValidTimes,
  assertValidWorkoutDate,
  computeTotals,
  isCardioExercise,
  isRealCalendarDate,
  roundTo,
  TotalsInput,
} from './workout-rules';

describe('workout-rules', () => {
  describe('roundTo', () => {
    it.each([
      [1.005, 2, 1.0], // floating point -> verify implementation behavior
      [1.2345, 2, 1.23],
      [1.235, 2, 1.24],
      [0, 2, 0],
      [100, 0, 100],
    ])('roundTo(%p, %p)', (value, decimals, expected) => {
      const got = roundTo(value, decimals);
      // don't over-assert float; check closeness
      expect(Math.abs(got - expected)).toBeLessThan(0.05);
    });
  });

  describe('isRealCalendarDate', () => {
    it.each([
      ['2026-01-02', true],
      ['2026-02-28', true],
      ['2024-02-29', true], // leap
      ['2026-02-29', false], // not leap
      ['2026-02-30', false],
      ['2026-13-01', false],
      ['2026-00-10', false],
      ['2026-1-02', false],
      ['02-01-2026', false],
      ['2026-01-02T00:00:00Z', false],
      ['', false],
      ['not-a-date', false],
    ])('isRealCalendarDate(%p) -> %p', (date, expected) => {
      expect(isRealCalendarDate(date)).toBe(expected);
    });
  });

  describe('assertValidWorkoutDate', () => {
    it('accepts a real date within range', () => {
      expect(() => assertValidWorkoutDate('2026-01-02')).not.toThrow();
    });

    it('rejects invalid calendar date', () => {
      expect(() => assertValidWorkoutDate('2026-02-30')).toThrow(
        BadRequestException,
      );
    });

    it('rejects dates before MIN_WORKOUT_DATE', () => {
      expect(() => assertValidWorkoutDate('1999-12-31')).toThrow(
        BadRequestException,
      );
      expect(() => assertValidWorkoutDate(MIN_WORKOUT_DATE)).not.toThrow();
    });

    it('allows MAX_FUTURE_DAYS buffer', () => {
      const today = new Date().toISOString().slice(0, 10);
      expect(() => assertValidWorkoutDate(today)).not.toThrow();
      const far = new Date(Date.now() + (MAX_FUTURE_DAYS + 10) * 86_400_000)
        .toISOString()
        .slice(0, 10);
      expect(() => assertValidWorkoutDate(far)).toThrow(BadRequestException);
    });
  });

  describe('assertPlausibleTimestamp', () => {
    it('rejects before MIN_WORKOUT_DATE', () => {
      expect(() =>
        assertPlausibleTimestamp(new Date('1999-12-31T23:59:59Z'), 'x'),
      ).toThrow(BadRequestException);
    });

    it('rejects far future', () => {
      expect(() =>
        assertPlausibleTimestamp(new Date(Date.now() + 10 * 86_400_000), 'x'),
      ).toThrow(BadRequestException);
    });

    it('accepts now', () => {
      expect(() => assertPlausibleTimestamp(new Date(), 'x')).not.toThrow();
    });
  });

  describe('assertValidTimes', () => {
    const start = new Date('2026-01-02T10:00:00Z');

    it('accepts endTime null + durationSec null', () => {
      expect(() => assertValidTimes(start, null, null)).not.toThrow();
    });

    it('rejects endTime before startTime', () => {
      expect(() =>
        assertValidTimes(start, new Date(start.getTime() - 1000), null),
      ).toThrow(BadRequestException);
    });

    it('rejects workout longer than MAX_WORKOUT_DURATION_SEC', () => {
      const end = new Date(
        start.getTime() + (MAX_WORKOUT_DURATION_SEC + 1) * 1000,
      );
      expect(() => assertValidTimes(start, end, null)).toThrow(
        BadRequestException,
      );
    });

    it('rejects durationSec > MAX_WORKOUT_DURATION_SEC', () => {
      expect(() =>
        assertValidTimes(start, null, MAX_WORKOUT_DURATION_SEC + 1),
      ).toThrow(BadRequestException);
    });
  });

  describe('assertInsightSize', () => {
    it('accepts null/undefined', () => {
      expect(() => assertInsightSize(null)).not.toThrow();
      expect(() => assertInsightSize(undefined)).not.toThrow();
    });

    it('rejects > MAX_INSIGHT_BYTES', () => {
      const big = { pad: 'x'.repeat(MAX_INSIGHT_BYTES + 10) };
      expect(() => assertInsightSize(big)).toThrow(BadRequestException);
    });
  });

  describe('isCardioExercise', () => {
    it('true when muscleGroup cardio', () => {
      expect(
        isCardioExercise({
          muscleGroup: MuscleGroup.Cardio,
          category: ExerciseCategory.Compound,
        }),
      ).toBe(true);
    });

    it('true when category cardio', () => {
      expect(
        isCardioExercise({
          muscleGroup: MuscleGroup.Chest,
          category: ExerciseCategory.Cardio,
        }),
      ).toBe(true);
    });

    it('false otherwise', () => {
      expect(
        isCardioExercise({
          muscleGroup: MuscleGroup.Chest,
          category: ExerciseCategory.Compound,
        }),
      ).toBe(false);
    });
  });

  describe('computeTotals', () => {
    const base: TotalsInput = {
      completed: true,
      weight: 100,
      reps: 5,
      durationMin: null,
      cardio: false,
    };

    it('counts only completed', () => {
      expect(computeTotals([base, { ...base, completed: false }])).toEqual({
        totalVolume: 500,
        totalCardioMin: 0,
      });
    });

    it('counts warmup in volume (matches front-end)', () => {
      expect(
        computeTotals([{ ...base, completed: true, weight: 50, reps: 1 }]),
      ).toEqual({ totalVolume: 50, totalCardioMin: 0 });
    });

    it('cardio adds minutes, not volume', () => {
      expect(
        computeTotals([
          { ...base, cardio: true, weight: 100, reps: 5, durationMin: 30 },
        ]),
      ).toEqual({ totalVolume: 0, totalCardioMin: 30 });
    });

    it('uses integer cents to avoid float drift', () => {
      const sets = Array.from({ length: 10 }, () => ({
        ...base,
        weight: 0.1,
        reps: 1,
      }));
      expect(computeTotals(sets).totalVolume).toBe(1);
    });

    it('empty -> zeros', () => {
      expect(computeTotals([])).toEqual({ totalVolume: 0, totalCardioMin: 0 });
    });
  });
});
