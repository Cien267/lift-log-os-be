import { IS_PUBLIC_KEY, Public } from './public.decorator';

class Target {}

describe('@Public', () => {
  it('IS_PUBLIC_KEY = isPublic', () => expect(IS_PUBLIC_KEY).toBe('isPublic'));
  it('sets metadata true', () => {
    Public()(Target);
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, Target)).toBe(true);
  });
});
