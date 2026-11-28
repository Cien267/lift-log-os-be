import { Logger } from '@nestjs/common';
import { ConsoleMailTransport } from './console.transport';

describe('ConsoleMailTransport', () => {
  it('logs email and resolves', async () => {
    const logSpy = vi
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);
    const transport = new ConsoleMailTransport();

    await transport.send({
      to: 'a@example.com',
      subject: 'Hi',
      text: 'body text',
      html: '<p>body</p>',
    });

    expect(logSpy).toHaveBeenCalledTimes(1);
    const msg = logSpy.mock.calls[0][0] as string;
    expect(msg).toContain('EMAIL (console)');
    expect(msg).toContain('To: a@example.com');
    expect(msg).toContain('Subject: Hi');
    expect(msg).toContain('body text');
    // html not logged
    expect(msg).not.toContain('<p>body</p>');
  });
});
