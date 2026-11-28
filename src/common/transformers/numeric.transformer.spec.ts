import { numericTransformer } from './numeric.transformer';

describe('numericTransformer', () => {
  describe('to', () => {
    it('passes value through', () => {
      expect(numericTransformer.to(1.23)).toBe(1.23);
      expect(numericTransformer.to(0)).toBe(0);
      expect(numericTransformer.to(null)).toBe(null);
      expect(numericTransformer.to(undefined)).toBe(undefined);
    });
  });

  describe('from', () => {
    it('parses numeric string to number', () => {
      expect(numericTransformer.from('1.23')).toBe(1.23);
      expect(numericTransformer.from('0')).toBe(0);
      expect(numericTransformer.from('100')).toBe(100);
    });

    it('returns null for null/undefined', () => {
      expect(numericTransformer.from(null)).toBe(null);
      expect(numericTransformer.from(undefined)).toBe(null);
    });

    it('accepts numeric strings (DB returns strings)', () => {
      expect(numericTransformer.from('1.23')).toBe(1.23);
    });

    it('NaN for non-numeric string (parseFloat behavior)', () => {
      expect(Number.isNaN(numericTransformer.from('nope') as number)).toBe(
        true,
      );
    });
  });
});
