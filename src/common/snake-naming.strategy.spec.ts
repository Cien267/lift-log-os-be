import { SnakeNamingStrategy } from './snake-naming.strategy';

describe('SnakeNamingStrategy', () => {
  const strategy = new SnakeNamingStrategy();

  it('camelCase -> snake_case', () => {
    expect(strategy.columnName('userId', undefined, [])).toBe('user_id');
    expect(strategy.columnName('createdAt', undefined, [])).toBe('created_at');
    expect(strategy.columnName('totalVolume', undefined, [])).toBe(
      'total_volume',
    );
    expect(strategy.columnName('emailVerifiedAt', undefined, [])).toBe(
      'email_verified_at',
    );
  });

  it('leaves already snake_case', () => {
    expect(strategy.columnName('user_id', undefined, [])).toBe('user_id');
  });

  it('single word lowercased', () => {
    expect(strategy.columnName('Name', undefined, [])).toBe('name');
    expect(strategy.columnName('name', undefined, [])).toBe('name');
  });

  it('customName wins', () => {
    expect(strategy.columnName('userId', 'uid', [])).toBe('uid');
  });

  it('digit->uppercase boundary', () => {
    expect(strategy.columnName('field1Name', undefined, [])).toBe(
      'field1_name',
    );
  });
});
