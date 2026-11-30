import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PersonalRecord } from '../records/entities/personal-record.entity';
import { Workout } from '../workouts/entities/workout.entity';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';
import { InsightService } from './insight.service';

@Module({
  imports: [TypeOrmModule.forFeature([Workout, PersonalRecord])],
  controllers: [AnalyticsController],
  providers: [AnalyticsService, InsightService],
  exports: [AnalyticsService, InsightService],
})
export class AnalyticsModule {}
