import { Module } from '@nestjs/common';
import { ExercisesModule } from '../exercises/exercises.module';
import { ExercisesHandler } from './handlers/exercises.handler';
import { MeasurementsHandler } from './handlers/measurements.handler';
import { NotificationsHandler } from './handlers/notifications.handler';
import { PersonalRecordsHandler } from './handlers/personal-records.handler';
import { RecoveryHandler } from './handlers/recovery.handler';
import { SettingsHandler } from './handlers/settings.handler';
import { TemplatesHandler } from './handlers/templates.handler';
import { WorkoutExercisesHandler } from './handlers/workout-exercises.handler';
import { WorkoutSetsHandler } from './handlers/workout-sets.handler';
import { WorkoutsHandler } from './handlers/workouts.handler';
import { SyncController } from './sync.controller';
import { SyncService } from './sync.service';

@Module({
  imports: [ExercisesModule],
  controllers: [SyncController],
  providers: [
    SyncService,
    ExercisesHandler,
    TemplatesHandler,
    WorkoutsHandler,
    WorkoutExercisesHandler,
    WorkoutSetsHandler,
    PersonalRecordsHandler,
    MeasurementsHandler,
    RecoveryHandler,
    SettingsHandler,
    NotificationsHandler,
  ],
})
export class SyncModule {}
