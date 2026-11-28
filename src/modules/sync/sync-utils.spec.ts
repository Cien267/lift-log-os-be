import { BadRequestException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { z } from 'zod';
import type { ExercisesService } from '../exercises/exercises.service';
import { SyncRejection } from './sync-rejection';
import {
  assertCalendarDate,
  assertExercises,
  columnsEqual,
  compact,
  nonEmpty,
  parseRow,
} from './sync-utils';

describe('sync-utils', () => {
  describe('parseRow', () => {
    const schema = z.object({ id: z.string(), n: z.number().int() });

    it('returns parsed data', () => {
      expect(parseRow(schema, { id: 'a', n: 1 })).toEqual({ id: 'a', n: 1 });
    });

    it('throws SyncRejection invalid with first bad path', () => {
      try {
        parseRow(schema, { id: 1, n: 'x' });
        throw new Error('should have thrown');
      } catch (e) {
        expect(e).toBeInstanceOf(SyncRejection);
        expect((e as SyncRejection).code).toBe('invalid');
        expect((e as SyncRejection).message).toContain('id'); // first issue path
      }
    });

    it('uses "row" when no path', () => {
      const s = z.string();
      try {
        parseRow(s, 123);
        throw new Error('should have thrown');
      } catch (e) {
        expect((e as SyncRejection).message).toContain('row');
      }
    });

    it('unknown keys ignored per zod object default', () => {
      expect(parseRow(schema, { id: 'a', n: 1, extra: true })).toEqual({
        id: 'a',
        n: 1,
      });
    });
  });

  describe('compact', () => {
    it('removes null + undefined', () => {
      expect(
        compact({ a: 1, b: null, c: undefined, d: 'x', e: false, f: 0 }),
      ).toEqual({ a: 1, d: 'x', e: false, f: 0 });
    });
  });

  describe('nonEmpty', () => {
    it('empty/null/undefined -> undefined', () => {
      expect(nonEmpty([])).toBeUndefined();
      expect(nonEmpty(null)).toBeUndefined();
      expect(nonEmpty(undefined)).toBeUndefined();
    });

    it('non-empty array passthrough', () => {
      expect(nonEmpty([1, 2])).toEqual([1, 2]);
    });
  });

  describe('columnsEqual', () => {
    it('true when listed columns match', () => {
      expect(columnsEqual({ a: 1, b: 'x', c: 3 }, { a: 1, b: 'x' })).toBe(true);
    });

    it('false when any listed column differs', () => {
      expect(columnsEqual({ a: 1 }, { a: 2 })).toBe(false);
    });

    it('ignores keys not in columns', () => {
      expect(columnsEqual({ a: 1, extra: 9 }, { a: 1 })).toBe(true);
    });

    it('null/undefined normalized equal', () => {
      expect(columnsEqual({ a: null }, { a: undefined })).toBe(true);
    });

    it('Date -> epoch ms', () => {
      const d = new Date('2026-01-01T00:00:00Z');
      expect(columnsEqual({ at: d }, { at: d.getTime() })).toBe(true);
    });

    it('object -> JSON stringified', () => {
      expect(columnsEqual({ j: { x: 1 } }, { j: { x: 1 } })).toBe(true);
      expect(columnsEqual({ j: { x: 1 } }, { j: { x: 2 } })).toBe(false);
    });
  });

  describe('assertCalendarDate', () => {
    it('accepts real date', () => {
      expect(() => assertCalendarDate('2026-01-02')).not.toThrow();
    });

    it('throws SyncRejection invalid', () => {
      try {
        assertCalendarDate('2026-02-30', 'date');
        throw new Error('should have thrown');
      } catch (e) {
        expect(e).toBeInstanceOf(SyncRejection);
        expect((e as SyncRejection).code).toBe('invalid');
        expect((e as SyncRejection).message).toContain('date');
      }
    });
  });

  describe('assertExercises', () => {
    const manager = {} as EntityManager;

    it('returns findReferencable result', async () => {
      const findReferencable = vi.fn().mockResolvedValue([{ id: 'x' }]);
      const exercises = { findReferencable } as unknown as ExercisesService;
      await expect(
        assertExercises(exercises, manager, 'u', ['x']),
      ).resolves.toEqual([{ id: 'x' }]);
      expect(findReferencable).toHaveBeenCalledWith(manager, 'u', ['x']);
    });

    it('maps BadRequestException -> SyncRejection reference_missing', async () => {
      const findReferencable = vi
        .fn()
        .mockRejectedValue(new BadRequestException('missing'));
      const exercises = { findReferencable } as unknown as ExercisesService;
      await expect(
        assertExercises(exercises, manager, 'u', ['x']),
      ).rejects.toMatchObject({ code: 'reference_missing' });
    });

    it('rethrows non-BadRequest', async () => {
      const findReferencable = vi.fn().mockRejectedValue(new Error('db'));
      const exercises = { findReferencable } as unknown as ExercisesService;
      await expect(
        assertExercises(exercises, manager, 'u', ['x']),
      ).rejects.toThrow('db');
    });
  });
});
