import { AppService } from './app.service.js';

describe('AppService', () => {
  it('getHello returns "Hello World!"', () => {
    expect(new AppService().getHello()).toBe('Hello World!');
  });
});
