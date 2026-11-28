import { Controller, Get } from '@nestjs/common';
import { Public } from './modules/auth/decorators/public.decorator';
import { AppService } from './app.service.js';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  // Health/smoke route: không cần JWT (JwtAuthGuard là global).
  @Public()
  @Get()
  getHello(): string {
    return this.appService.getHello();
  }
}
