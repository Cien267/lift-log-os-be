import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthUser } from '../auth/types/auth.types';
import { LastPerformanceQueryDto } from './dto/last-performance-query.dto';
import { ProgressionService } from './progression.service';
import { WorkoutsService } from './workouts.service';

/** Lịch sử tập theo từng bài tập. Cùng tiền tố /exercises nhưng thuộc về module workouts. */
@ApiTags('exercises')
@ApiBearerAuth()
@Controller('exercises')
export class ExerciseHistoryController {
  constructor(
    private readonly workouts: WorkoutsService,
    private readonly progression: ProgressionService,
  ) {}

  /** B5 Training Assistant. */
  @Get(':exerciseId/progression')
  progressionSuggestion(
    @CurrentUser() user: AuthUser,
    @Param('exerciseId', ParseUUIDPipe) exerciseId: string,
    @Query('excludeWorkoutId') excludeWorkoutId?: string,
    @Query('targetSets') targetSets?: string,
    @Query('lang') lang?: 'en' | 'vi',
  ) {
    return this.progression.getProgressionSuggestion(user.userId, exerciseId, excludeWorkoutId, {
      targetSets: targetSets != null && targetSets !== '' ? Number(targetSets) : undefined,
      lang,
    });
  }

  /** Dữ liệu prefill weight/reps cho lần tập tiếp theo của một bài tập. */
  @Get(':exerciseId/last-performance')
  lastPerformance(
    @CurrentUser() user: AuthUser,
    @Param('exerciseId', ParseUUIDPipe) exerciseId: string,
    @Query() query: LastPerformanceQueryDto,
  ) {
    return this.workouts.lastPerformance(
      user.userId,
      exerciseId,
      query.excludeWorkoutId,
    );
  }
}
