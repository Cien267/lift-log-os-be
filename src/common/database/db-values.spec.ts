import { dbValues } from './db-values';

describe('dbValues', () => {
  it('returns the same object reference', () => {
    const obj = { a: 1, nested: { b: 2 } };
    expect(dbValues(obj)).toBe(obj);
  });

  it('pass-through for insert/update typing', () => {
    expect(dbValues({ jsonb: { x: 1 } })).toEqual({ jsonb: { x: 1 } });
  });
});
