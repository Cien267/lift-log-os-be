import type { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';
import { SmtpMailTransport } from './smtp.transport';

vi.mock('nodemailer', () => ({
  createTransport: vi.fn(() => ({
    sendMail: vi.fn().mockResolvedValue(undefined),
  })),
}));

function makeConfig(values: Record<string, unknown>): ConfigService {
  return {
    get: (k: string) => values[k],
    getOrThrow: (k: string) => {
      if (values[k] === undefined) throw new Error(`missing ${k}`);
      return values[k];
    },
  } as unknown as ConfigService;
}

describe('SmtpMailTransport', () => {
  const config = makeConfig({
    MAIL_FROM: 'Forge <no-reply@forge.local>',
    SMTP_HOST: 'smtp.example.com',
    SMTP_PORT: 587,
    SMTP_SECURE: false,
    SMTP_USER: undefined,
    SMTP_PASS: undefined,
  });

  it('creates transport with host/port/secure; no auth when no SMTP_USER', () => {
    new SmtpMailTransport(config);
    expect(createTransport).toHaveBeenCalledWith({
      host: 'smtp.example.com',
      port: 587,
      secure: false,
      auth: undefined,
    });
  });

  it('auth when SMTP_USER set', () => {
    const cfg = makeConfig({
      MAIL_FROM: 'x@y.z',
      SMTP_HOST: 'h',
      SMTP_PORT: 465,
      SMTP_SECURE: true,
      SMTP_USER: 'u',
      SMTP_PASS: 'p',
    });
    new SmtpMailTransport(cfg);
    expect(createTransport).toHaveBeenCalledWith({
      host: 'h',
      port: 465,
      secure: true,
      auth: { user: 'u', pass: 'p' },
    });
  });

  it('throws when MAIL_FROM/SMTP_HOST missing', () => {
    expect(() => new SmtpMailTransport(makeConfig({}))).toThrow();
  });

  it('send calls sendMail with from/to/subject/text/html', async () => {
    const sendMail = vi.fn().mockResolvedValue(undefined);
    (
      createTransport as unknown as ReturnType<typeof vi.fn>
    ).mockReturnValueOnce({ sendMail });

    const transport = new SmtpMailTransport(config);
    await transport.send({ to: 't@x', subject: 'S', text: 'T', html: 'H' });

    expect(sendMail).toHaveBeenCalledWith({
      from: 'Forge <no-reply@forge.local>',
      to: 't@x',
      subject: 'S',
      text: 'T',
      html: 'H',
    });
  });
});
