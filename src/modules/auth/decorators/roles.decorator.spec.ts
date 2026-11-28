import { UserRole } from '../../../common/enums/forge.enums';
import { ROLES_KEY, Roles } from './roles.decorator';

class Target {}

describe('@Roles', () => {
  it('ROLES_KEY = roles', () => expect(ROLES_KEY).toBe('roles'));
  it('sets roles metadata', () => {
    Roles(UserRole.Admin)(Target);
    expect(Reflect.getMetadata(ROLES_KEY, Target)).toEqual([UserRole.Admin]);
  });
  it('multiple roles', () => {
    Roles(UserRole.User, UserRole.Admin)(Target);
    expect(Reflect.getMetadata(ROLES_KEY, Target)).toEqual([
      UserRole.User,
      UserRole.Admin,
    ]);
  });
});
