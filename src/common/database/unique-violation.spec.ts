import { QueryFailedError } from 'typeorm';
import { isUniqueViolation } from './unique-violation';

function queryFailed(driverError: unknown): QueryFailedError {
  const err = new QueryFailedError('INSERT ...', [], new Error('boom'));
  (err as unknown as { driverError: unknown }).driverError = driverError;
  return err;
}

describe('isUniqueViolation', () => {
  it('true for QueryFailedError with pg code 23505', () => {
    expect(isUniqueViolation(queryFailed({ code: '23505' }))).toBe(true);
  });

  it('false for other pg codes', () => {
    expect(isUniqueViolation(queryFailed({ code: '23503' }))).toBe(false); // FK
    expect(isUniqueViolation(queryFailed({ code: '23514' }))).toBe(false); // check
    expect(isUniqueViolation(queryFailed({}))).toBe(false);
  });

  it('false for non-QueryFailedError', () => {
    expect(isUniqueViolation(new Error('x'))).toBe(false);
    expect(isUniqueViolation({ code: '23505' })).toBe(false);
    expect(isUniqueViolation(null)).toBe(false);
    expect(isUniqueViolation(undefined)).toBe(false);
  });
});
