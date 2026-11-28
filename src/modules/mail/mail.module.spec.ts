import { ConfigModule, ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { MailModule } from './mail.module';
import { MailService } from './mail.service';
import { MailTransport } from './mail-transport';
import { ConsoleMailTransport } from './transports/console.transport';
import { SmtpMailTransport } from './transports/smtp.transport';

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

async function build(mailTransport: string) {
  const config = makeConfig({
    MAIL_TRANSPORT: mailTransport,
    MAIL_FROM: 'Forge <no-reply@forge.local>',
    SMTP_HOST: 'smtp.example.com',
    SMTP_PORT: 587,
    SMTP_SECURE: false,
    SMTP_USER: undefined,
    SMTP_PASS: undefined,
  });

  const moduleRef = await Test.createTestingModule({
    imports: [ConfigModule.forRoot({ isGlobal: true }), MailModule],
  })
    .overrideProvider(ConfigService)
    .useValue(config)
    .compile();

  return moduleRef;
}

describe('MailModule transport selection', () => {
  it('MAIL_TRANSPORT=console -> ConsoleMailTransport', async () => {
    const m = await build('console');
    expect(m.get(MailTransport)).toBeInstanceOf(ConsoleMailTransport);
    expect(m.get(MailService)).toBeInstanceOf(MailService);
    await m.close();
  });

  it('MAIL_TRANSPORT=smtp -> SmtpMailTransport', async () => {
    const m = await build('smtp');
    expect(m.get(MailTransport)).toBeInstanceOf(SmtpMailTransport);
    await m.close();
  });

  it('unknown MAIL_TRANSPORT -> ConsoleMailTransport (fallback)', async () => {
    const m = await build('x');
    expect(m.get(MailTransport)).toBeInstanceOf(ConsoleMailTransport);
    await m.close();
  });
});
