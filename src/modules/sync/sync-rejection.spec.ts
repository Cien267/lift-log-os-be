import { RejectionCode, SyncRejection } from './sync-rejection';

const codes: RejectionCode[] = [
  'invalid',
  'id_taken',
  'parent_missing',
  'reference_missing',
  'duplicate',
  'quota',
  'forbidden',
  'error',
];

describe('SyncRejection', () => {
  it('is an Error', () => {
    expect(new SyncRejection('invalid', 'x')).toBeInstanceOf(Error);
  });

  it('carries code + message', () => {
    const r = new SyncRejection('duplicate', 'dup name');
    expect(r.code).toBe('duplicate');
    expect(r.message).toBe('dup name');
  });

  it('accepts every RejectionCode', () => {
    for (const code of codes) {
      const r = new SyncRejection(code, 'm');
      expect(r.code).toBe(code);
    }
  });

  it('extends Error', () => {
    expect(new SyncRejection('invalid', 'm').name).toBe('Error'); // no custom name set
  });
});
