import { PasswordService } from './password.service';

describe('PasswordService', () => {
  const svc = new PasswordService();

  it('hash produces argon2id and verify succeeds', async () => {
    const hash = await svc.hash('Secret1234');
    expect(hash).toContain('$argon2id');
    await expect(svc.verify(hash, 'Secret1234')).resolves.toBe(true);
    await expect(svc.verify(hash, 'wrong')).resolves.toBe(false);
  });

  it('verify returns false on invalid hash (no throw)', async () => {
    await expect(svc.verify('not-a-real-hash', 'x')).resolves.toBe(false);
  });

  it('needsRehash false for own hash', async () => {
    const hash = await svc.hash('Secret1234');
    expect(svc.needsRehash(hash)).toBe(false);
  });

  it('verifyDummy does not throw', async () => {
    await expect(svc.verifyDummy('whatever')).resolves.toBeUndefined();
  });
});
