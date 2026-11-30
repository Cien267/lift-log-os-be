import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AnalyticsModule } from '../analytics/analytics.module';
import { ExercisesModule } from '../exercises/exercises.module';
import { ExerciseHistoryController } from './exercise-history.controller';
import { WorkoutExercise } from './entities/workout-exercise.entity';
import { WorkoutSet } from './entities/workout-set.entity';
import { Workout } from './entities/workout.entity';
import { WorkoutsController } from './workouts.controller';
import { WorkoutsService } from './workouts.service';
import { ProgressionService } from './progression.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Workout, WorkoutExercise, WorkoutSet]),
    ExercisesModule,
    AnalyticsModule,
  ],
  controllers: [WorkoutsController, ExerciseHistoryController],
  providers: [WorkoutsService, ProgressionService],
})
export class WorkoutsModule {}
