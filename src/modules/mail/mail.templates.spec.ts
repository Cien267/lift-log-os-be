import {
  passwordChangedEmail,
  passwordResetEmail,
  verificationEmail,
} from './mail.templates';

describe('mail.templates', () => {
  const name = 'Nguyen <script>alert(1)</script>';
  const link = 'http://localhost:5173/verify?token=abc&x=1';

  it('verificationEmail subject + ttl + link', () => {
    const e = verificationEmail(name, link, 24);
    expect(e.subject).toContain('Xác minh email');
    expect(e.text).toContain(link);
    expect(e.text).toContain('24 giờ');
    expect(e.html).toContain('token=abc&amp;x=1'); // `&` escaped in href
  });

  it('passwordResetEmail subject + ttl + link + single-use', () => {
    const e = passwordResetEmail(name, link, 30);
    expect(e.subject).toContain('Đặt lại mật khẩu');
    expect(e.text).toContain(link);
    expect(e.text).toContain('30 phút');
    expect(e.text).toContain('một lần');
  });

  it('passwordChangedEmail no link', () => {
    const e = passwordChangedEmail(name);
    expect(e.subject).toContain('thay đổi');
    expect(e.text).toContain('đăng xuất');
    expect(e.html).not.toContain('http');
  });

  it('escapes HTML in name + href in html', () => {
    const e = verificationEmail(name, link, 24);
    // raw `<script>` not injected
    expect(e.html).not.toContain('<script>alert(1)</script>');
    expect(e.html).toContain('&lt;script&gt;');
    // `&` in link escaped in href
    expect(e.html).toContain('x=1');
    expect(e.html).not.toContain('token=abc&x=1'); // `&` escaped to &amp;
    expect(e.html).toContain('token=abc&amp;x=1');
  });

  it('name not escaped in plain text', () => {
    const e = verificationEmail(name, link, 24);
    expect(e.text).toContain(name);
  });
});
