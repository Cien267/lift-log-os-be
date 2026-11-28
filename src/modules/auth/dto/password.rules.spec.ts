import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { StrongPassword } from './password.rules';

class PasswordDto {
  @StrongPassword()
  password!: string;
}

function check(password: unknown) {
  const dto = plainToInstance(PasswordDto, { password });
  return validateSync(dto, { skipMissingProperties: false }).filter(
    (e) => e.property === 'password',
  );
}

describe('StrongPassword', () => {
  it('accepts length>=10 with letters + digit', () => {
    expect(check('abcdef1234')).toEqual([]);
    expect(check('Passw0rd!!')).toEqual([]);
    expect(check('a'.repeat(9) + '1')).toEqual([]); // 10 chars
    expect(check('a'.repeat(118) + '1')).toEqual([]); // 119 total
  });

  it('rejects < 10', () => {
    expect(check('a1').length).toBeGreaterThan(0);
    expect(check('abcdefghij').length).toBeGreaterThan(0); // 10 letters no digit -> regex fail but length ok
  });

  it('allows length 128, rejects > 128', () => {
    expect(check('a'.repeat(127) + '1')).toEqual([]); // 128 total
    expect(check('a'.repeat(128) + '1').length).toBeGreaterThan(0); // 129 reject
  });

  it('rejects no letter', () => {
    expect(check('1234567890').length).toBeGreaterThan(0);
  });

  it('rejects no digit', () => {
    expect(check('abcdefghijkl').length).toBeGreaterThan(0);
  });

  it('rejects non-string', () => {
    expect(check(12345678901).length).toBeGreaterThan(0);
  });
});
