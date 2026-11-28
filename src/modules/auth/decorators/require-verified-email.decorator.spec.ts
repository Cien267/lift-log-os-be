import { GUARDS_METADATA } from '@nestjs/common/constants';
import { VerifiedEmailGuard } from '../guards/verified-email.guard';
import { RequireVerifiedEmail } from './require-verified-email.decorator';

class Target {}

describe('@RequireVerifiedEmail', () => {
  it('applies UseGuards(VerifiedEmailGuard)', () => {
    RequireVerifiedEmail()(Target);
    expect(Reflect.getMetadata(GUARDS_METADATA, Target)).toEqual([
      VerifiedEmailGuard,
    ]);
  });
});
