import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { Exercise } from '../exercises/entities/exercise.entity';
import { PersonalRecord } from '../records/entities/personal-record.entity';
import { Workout } from '../workouts/entities/workout.entity';
import { WorkoutExercise } from '../workouts/entities/workout-exercise.entity';
import { WorkoutSet } from '../workouts/entities/workout-set.entity';
import { isCardioExercise } from '../workouts/workout-rules';
import { e1rm, AnalyticsService, WorkoutAggregate } from './analytics.service';

export type ExerciseVerdict = 'progress' | 'regress' | 'same' | 'new';

export interface ExerciseInsight {
  exerciseId: string;
  exerciseName: string;
  currentSets: number;
  prevSets: number;
  currentTopWeight: number;
  prevTopWeight: number;
  currentTotalReps: number;
  prevTotalReps: number;
  currentVolume: number;
  prevVolume: number;
  currentBestE1rm: number;
  prevBestE1rm: number;
  supersetGroup?: number;
  isCardio?: boolean;
  currentTotalMinutes?: number;
  prevTotalMinutes?: number;
  verdict: ExerciseVerdict;
}

export interface WorkoutInsight {
  generatedAt: number;
  comparedToWorkoutId?: string;
  comparedToDate?: string;
  compareMode: 'template' | 'any' | 'none';
  current: { totalVolume: number; totalSets: number; durationSec: number; totalCardioMin?: number };
  previous?: { totalVolume: number; totalSets: number; durationSec: number; totalCardioMin?: number };
  totalVolumeDelta: number;
  totalVolumePct: number;
  totalSetsDelta: number;
  durationDelta: number;
  cardioMinDelta?: number;
  prCount: number;
  headline: string;
  exercises: ExerciseInsight[];
}

function verdictFor(cur: number, prev: number): ExerciseVerdict {
  if (prev === 0) return 'new';
  const diff = (cur - prev) / prev;
  if (diff > 0.01) return 'progress';
  if (diff < -0.01) return 'regress';
  return 'same';
}

@Injectable()
export class InsightService {
  constructor(
    @InjectRepository(Workout) private readonly workouts: Repository<Workout>,
    private readonly analytics: AnalyticsService,
  ) {}

  /** computeWorkoutInsight server-side. null unless templateId + previous finished same-template. */
  async computeWorkoutInsight(
    userId: string,
    workoutId: string,
    manager?: EntityManager,
  ): Promise<WorkoutInsight | null> {
    const mg = manager ?? this.workouts.manager;
    const workout = await mg.findOne(Workout, { where: { id: workoutId, userId } });
    if (!workout) throw new NotFoundException('Không tìm thấy buổi tập');

    let prev: Workout | undefined;
    let mode: WorkoutInsight['compareMode'] = 'none';
    if (workout.templateId) {
      const candidates = (await mg.find(Workout, { where: { userId, templateId: workout.templateId } }))
        .filter((w) => w.id !== workoutId && w.endTime && !w.deletedAt)
        .sort((a, b) => b.startTime.getTime() - a.startTime.getTime());
      if (candidates.length > 0) {
        prev = candidates[0];
        mode = 'template';
      }
    }
    if (!prev || !workout.templateId) return null;

    const curAgg: WorkoutAggregate = await this.analytics.computeWorkoutAggregate(userId, workoutId, manager);
    const curEntries = await mg.find(WorkoutExercise, { where: { workoutId } });
    const exIds = [...new Set(curEntries.map((e) => e.exerciseId))];
    const exs = exIds.length
      ? await mg.createQueryBuilder(Exercise, 'e').withDeleted().where('e.id IN (:...exIds)', { exIds }).getMany()
      : [];
    const exMap = new Map(exs.map((e) => [e.id, e]));

    const prevEntries = await mg.find(WorkoutExercise, { where: { workoutId: prev.id } });
    const prevAgg: WorkoutAggregate = await this.analytics.computeWorkoutAggregate(userId, prev.id, manager);
    const prevEntryByExId = new Map<string, string>();
    for (const e of prevEntries) prevEntryByExId.set(e.exerciseId, e.id);

    const summarizeEntry = async (entryId: string, exercise?: Exercise) => {
      const sets = await mg.find(WorkoutSet, { where: { workoutExerciseId: entryId } });
      const completed = sets.filter((s) => s.completed && !s.isWarmup);
      const cardio = isCardioExercise(exercise);
      const topWeight = cardio ? 0 : completed.reduce((mx, s) => Math.max(mx, s.weight), 0);
      const totalReps = cardio ? 0 : completed.reduce((a, s) => a + s.reps, 0);
      const volume = cardio ? 0 : completed.reduce((a, s) => a + s.weight * s.reps, 0);
      const bestE1rm = cardio ? 0 : completed.reduce((mx, s) => Math.max(mx, e1rm(s.weight, s.reps)), 0);
      const totalMinutes = cardio ? completed.reduce((a, s) => a + (s.durationMin ?? 0), 0) : 0;
      return { sets: completed.length, topWeight, totalReps, volume, bestE1rm, totalMinutes };
    };

    const exercises: ExerciseInsight[] = [];
    for (const entry of curEntries) {
      const ex = exMap.get(entry.exerciseId);
      const cardio = isCardioExercise(ex);
      const cur = await summarizeEntry(entry.id, ex);
      if (cur.sets === 0) continue;
      const prevEntryId = prevEntryByExId.get(entry.exerciseId);
      const prevSum = prevEntryId
        ? await summarizeEntry(prevEntryId, ex)
        : { sets: 0, topWeight: 0, totalReps: 0, volume: 0, bestE1rm: 0, totalMinutes: 0 };
      const verdict = cardio
        ? verdictFor(cur.totalMinutes, prevSum.totalMinutes)
        : verdictFor(cur.bestE1rm || cur.volume, prevSum.bestE1rm || prevSum.volume);
      exercises.push({
        exerciseId: entry.exerciseId,
        exerciseName: ex?.name ?? 'Exercise',
        currentSets: cur.sets,
        prevSets: prevSum.sets,
        currentTopWeight: cur.topWeight,
        prevTopWeight: prevSum.topWeight,
        currentTotalReps: cur.totalReps,
        prevTotalReps: prevSum.totalReps,
        currentVolume: cur.volume,
        prevVolume: prevSum.volume,
        currentBestE1rm: cur.bestE1rm,
        prevBestE1rm: prevSum.bestE1rm,
        supersetGroup: entry.supersetGroup ?? undefined,
        isCardio: cardio || undefined,
        currentTotalMinutes: cardio ? cur.totalMinutes : undefined,
        prevTotalMinutes: cardio ? prevSum.totalMinutes : undefined,
        verdict,
      });
    }

    const prCount = await mg
      .getRepository(PersonalRecord)
      .createQueryBuilder('p')
      .where('p.userId = :userId AND p.workoutId = :workoutId', { userId, workoutId })
      .andWhere('p.deletedAt IS NULL')
      .getCount();

    const curDur = workout.durationSec ?? Math.floor((Date.now() - workout.startTime.getTime()) / 1000);
    const prevDur = prev.durationSec ?? 0;
    const totalVolumeDelta = curAgg.totalVolume - prevAgg.totalVolume;
    const totalVolumePct = prevAgg.totalVolume > 0 ? (totalVolumeDelta / prevAgg.totalVolume) * 100 : 0;
    const totalSetsDelta = curAgg.totalSets - prevAgg.totalSets;
    const durationDelta = curDur - prevDur;
    const cardioMinDelta = curAgg.totalCardioMin - prevAgg.totalCardioMin;
    const cardioOnly = curAgg.totalVolume === 0 && curAgg.totalCardioMin > 0;

    let headline: string;
    const progress = exercises.filter((e) => e.verdict === 'progress').length;
    const regress = exercises.filter((e) => e.verdict === 'regress').length;
    if (prCount > 0) headline = `${prCount} new personal record${prCount > 1 ? 's' : ''}!`;
    else if (cardioOnly) {
      const min = Math.round(curAgg.totalCardioMin);
      headline = cardioMinDelta > 0
        ? `Longer cardio session — ${min} min, +${Math.round(cardioMinDelta)} min vs last time.`
        : cardioMinDelta < 0
          ? `Shorter cardio session — ${min} min, ${Math.round(cardioMinDelta)} min vs last time.`
          : `Steady cardio session — ${min} min logged.`;
    } else if (totalVolumeDelta > 0 && progress >= regress) headline = `Stronger session — +${Math.round(totalVolumePct)}% volume vs last time.`;
    else if (totalVolumeDelta < 0) headline = `Lighter session — ${Math.round(totalVolumePct)}% volume vs last time.`;
    else headline = 'Solid, consistent session.';

    return {
      generatedAt: Date.now(),
      comparedToWorkoutId: prev.id,
      comparedToDate: prev.date,
      compareMode: mode,
      current: { totalVolume: curAgg.totalVolume, totalSets: curAgg.totalSets, durationSec: curDur, totalCardioMin: curAgg.totalCardioMin },
      previous: { totalVolume: prevAgg.totalVolume, totalSets: prevAgg.totalSets, durationSec: prevDur, totalCardioMin: prevAgg.totalCardioMin },
      totalVolumeDelta,
      totalVolumePct,
      totalSetsDelta,
      durationDelta,
      cardioMinDelta,
      prCount,
      headline,
      exercises,
    };
  }
}
