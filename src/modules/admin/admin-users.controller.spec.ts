import { UserRole } from '../../common/enums/forge.enums';
import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { GUARDS_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { VerifiedEmailGuard } from '../auth/guards/verified-email.guard';
import { AdminUsersController } from './admin-users.controller';
import type { AdminUsersService } from './admin-users.service';

function setup() {
  const adminUsers = { list: vi.fn(), get: vi.fn(), changeRole: vi.fn() };
  return {
    controller: new AdminUsersController(
      adminUsers as unknown as AdminUsersService,
    ),
    adminUsers,
  };
}

describe('AdminUsersController', () => {
  it('@Controller admin/users', () =>
    expect(Reflect.getMetadata(PATH_METADATA, AdminUsersController)).toBe(
      'admin/users',
    ));
  it('@Roles(Admin) class', () =>
    expect(Reflect.getMetadata(ROLES_KEY, AdminUsersController)).toEqual([
      UserRole.Admin,
    ]));
  it('@RequireVerifiedEmail class', () =>
    expect(
      Reflect.getMetadata(GUARDS_METADATA, AdminUsersController),
    ).toContain(VerifiedEmailGuard));

  it('list + get', async () => {
    const { controller, adminUsers } = setup();
    await controller.list({ page: 1, limit: 20 } as never);
    expect(adminUsers.list).toHaveBeenCalled();
    await controller.get('00000000-0000-4000-8000-000000000001');
    expect(adminUsers.get).toHaveBeenCalled();
  });

  it('changeRole passes actor + id + role', async () => {
    const { controller, adminUsers } = setup();
    const actor = { userId: 'a', sessionId: 's' };
    await controller.changeRole(actor, '00000000-0000-4000-8000-000000000001', {
      role: UserRole.Admin,
    } as never);
    expect(adminUsers.changeRole).toHaveBeenCalledWith(
      actor,
      '00000000-0000-4000-8000-000000000001',
      UserRole.Admin,
    );
  });
});
