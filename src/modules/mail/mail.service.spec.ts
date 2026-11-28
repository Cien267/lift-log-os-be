import type { MailTransport } from './mail-transport';
import { MailService } from './mail.service';

function setup() {
  const transport = {
    send: vi.fn(async () => undefined),
  } as unknown as MailTransport;
  return { service: new MailService(transport), transport };
}

describe('MailService', () => {
  const to = { email: 'u@example.com', name: 'U' };

  it('sendVerificationEmail', async () => {
    const { service, transport } = setup();
    await service.sendVerificationEmail(to, 'http://x/verify?token=a', 24);
    expect(transport.send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: to.email,
        subject: expect.any(String),
        text: expect.any(String),
        html: expect.any(String),
      }),
    );
  });

  it('sendPasswordResetEmail', async () => {
    const { service, transport } = setup();
    await service.sendPasswordResetEmail(to, 'http://x/reset?token=a', 30);
    expect(transport.send).toHaveBeenCalledWith(
      expect.objectContaining({ to: to.email }),
    );
  });

  it('sendPasswordChangedNotice', async () => {
    const { service, transport } = setup();
    await service.sendPasswordChangedNotice(to);
    expect(transport.send).toHaveBeenCalledWith(
      expect.objectContaining({ to: to.email }),
    );
  });
});
