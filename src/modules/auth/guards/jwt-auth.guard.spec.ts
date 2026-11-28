import type { ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { JwtAuthGuard } from './jwt-auth.guard';

// `AuthGuard('jwt')` returns a class; base prototype is parent of JwtAuthGuard.prototype.
const BaseAuthProto = Object.getPrototypeOf(JwtAuthGuard.prototype) as {
  canActivate: (...args: unknown[]) => unknown;
};

function ctx(): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({ getRequest: () => ({}) }),
  } as unknown as ExecutionContext;
}

describe('JwtAuthGuard', () => {
  it('@Public handler bypasses JWT', async () => {
    const reflector = {
      getAllAndOverride: vi.fn(() => true),
    } as unknown as Reflector;
    const guard = new JwtAuthGuard(reflector);
    const superSpy = vi
      .spyOn(BaseAuthProto, 'canActivate')
      .mockResolvedValue(true);
    expect(guard.canActivate(ctx())).toBe(true); // @Public returns sync true
    expect(reflector.getAllAndOverride).toHaveBeenCalledWith(
      IS_PUBLIC_KEY,
      expect.any(Array),
    );
    expect(superSpy).not.toHaveBeenCalled();
  });

  it('@Public class bypasses JWT', async () => {
    const reflector = {
      getAllAndOverride: vi.fn(
        (_k: string, keys: unknown[]) => keys.length === 2 && true,
      ),
    } as unknown as Reflector;
    const guard = new JwtAuthGuard(reflector);
    const superSpy = vi
      .spyOn(BaseAuthProto, 'canActivate')
      .mockResolvedValue(true);
    expect(guard.canActivate(ctx())).toBe(true); // @Public returns sync true
    expect(superSpy).not.toHaveBeenCalled();
  });

  it('not public -> super.canActivate (JWT); AuthUser set by passport strategy', async () => {
    const reflector = {
      getAllAndOverride: vi.fn(() => false),
    } as unknown as Reflector;
    const guard = new JwtAuthGuard(reflector);
    const superSpy = vi
      .spyOn(BaseAuthProto, 'canActivate')
      .mockResolvedValue(true);
    await expect(guard.canActivate(ctx())).resolves.toBe(true);
    expect(superSpy).toHaveBeenCalled();
  });

  it('no token + not public -> reject (super rejects)', async () => {
    const reflector = {
      getAllAndOverride: vi.fn(() => false),
    } as unknown as Reflector;
    const guard = new JwtAuthGuard(reflector);
    vi.spyOn(BaseAuthProto, 'canActivate').mockRejectedValue(
      new Error('Unauthorized'),
    );
    await expect(guard.canActivate(ctx())).rejects.toThrow('Unauthorized');
  });
});
