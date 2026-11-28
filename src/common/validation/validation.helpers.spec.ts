import { isDefined, toDate, trimEach, trimString } from './validation.helpers';

describe('validation.helpers', () => {
  describe('isDefined', () => {
    it('false for undefined, true otherwise (null passes to validator)', () => {
      expect(isDefined(undefined, undefined)).toBe(false);
      expect(isDefined(undefined, null)).toBe(true);
      expect(isDefined(undefined, '')).toBe(true);
      expect(isDefined(undefined, 0)).toBe(true);
    });
  });

  describe('trimString', () => {
    it('trims strings', () => {
      expect(trimString({ value: '  hi  ' })).toBe('hi');
    });

    it('passes non-strings through', () => {
      expect(trimString({ value: 1 })).toBe(1);
      expect(trimString({ value: null })).toBe(null);
      expect(trimString({ value: undefined })).toBe(undefined);
    });
  });

  describe('trimEach', () => {
    it('trims string items', () => {
      expect(trimEach({ value: [' a ', 'b', 1] })).toEqual(['a', 'b', 1]);
    });

    it('passes non-arrays through', () => {
      expect(trimEach({ value: 'a ' })).toBe('a ');
      expect(trimEach({ value: null })).toBe(null);
    });
  });

  describe('toDate', () => {
    it('converts number (epoch ms) to Date', () => {
      const d = toDate({ value: 0 }) as Date;
      expect(d).toBeInstanceOf(Date);
      expect(d.getTime()).toBe(0);
    });

    it('converts ISO string to Date', () => {
      const d = toDate({ value: '2026-01-02T00:00:00Z' }) as Date;
      expect(d).toBeInstanceOf(Date);
      expect(d.toISOString()).toBe('2026-01-02T00:00:00.000Z');
    });

    it('passes non number/string through', () => {
      const date = new Date();
      expect(toDate({ value: date })).toBe(date);
      expect(toDate({ value: null })).toBe(null);
      expect(toDate({ value: undefined })).toBe(undefined);
    });
  });
});
