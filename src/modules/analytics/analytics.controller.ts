import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthUser } from '../auth/types/auth.types';
import { AnalyticsService } from './analytics.service';

@ApiTags('analytics')
@ApiBearerAuth()
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('overview')
  overview(@CurrentUser() user: AuthUser) {
    return this.analytics.overview(user.userId);
  }

  @Get('weekly-volume')
  weeklyVolume(@CurrentUser() user: AuthUser, @Query('weeks') weeks?: string) {
    return this.analytics.weeklyVolume(user.userId, weeks ? Number(weeks) : 12);
  }

  @Get('muscle-volume')
  muscleVolume(@CurrentUser() user: AuthUser, @Query('days') days?: string) {
    return this.analytics.muscleVolume(user.userId, days ? Number(days) : 30);
  }

  @Get('top-lifts')
  topLifts(@CurrentUser() user: AuthUser, @Query('top') top?: string) {
    return this.analytics.topLifts(user.userId, top ? Number(top) : 3);
  }

  @Get('heatmap')
  heatmap(@CurrentUser() user: AuthUser, @Query('months') months?: string) {
    return this.analytics.heatmap(user.userId, months ? Number(months) : 12);
  }

  @Get('muscle-distribution')
  muscleDistribution(@CurrentUser() user: AuthUser) {
    return this.analytics.muscleDistribution(user.userId);
  }
}
