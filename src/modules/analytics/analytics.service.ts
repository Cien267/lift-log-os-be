import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { EntityManager, In, Repository } from 'typeorm';
import { MuscleGroup, PrType } from '../../common/enums/forge.enums';
import { Exercise } from '../exercises/entities/exercise.entity';
import { PersonalRecord } from '../records/entities/personal-record.entity';
import { Workout } from '../workouts/entities/workout.entity';
import { WorkoutExercise } from '../workouts/entities/workout-exercise.entity';
import { WorkoutSet } from '../workouts/entities/workout-set.entity';
import { isCardioExercise, roundTo } from '../workouts/workout-rules';

/** Epley estimated 1RM. reps<=0 -> 0. */
export const e1rm = (weight: number, reps: number): number =>
  reps <= 0 ? 0 : weight * (1 + reps / 30);

/** Rough kcal: 5 kcal/min base + 0.04 kcal per kg of volume. */
export const estimateCalories = (durationSec: number, totalVolume: number): number =>
  Math.round((durationSec / 60) * 5 + totalVolume * 0.04);

export interface WorkoutAggregate {
  workoutId: string;
  date: string;
  totalVolume: number;
  totalCardioMin: number;
  totalSets: number;
  durationSec: number;
  /** secondary muscles +50%. warm-up counted (parity B8). */
  muscleVolume: Partial<Record<MuscleGroup, number>>;
  cardioMinutes: Partial<Record<MuscleGroup, number>>;
}

@Injectable()
export class AnalyticsService {
  constructor(
    @InjectRepository(Workout) private readonly workouts: Repository<Workout>,
  ) {}

  /** computeWorkoutAggregate server-side. only completed; warm-up counted (B8 parity); cardio separate. */
  async computeWorkoutAggregate(
    userId: string,
    workoutId: string,
    manager?: EntityManager,
  ): Promise<WorkoutAggregate> {
    const m = manager ?? this.workouts.manager;
    const workout = await m.findOne(Workout, { where: { id: workoutId, userId } });
    const entries = await m.find(WorkoutExercise, { where: { workoutId } });
    const entryIds = entries.map((e) => e.id);
    const allSets = entryIds.length
      ? await m.find(WorkoutSet, { where: { workoutExerciseId: In(entryIds) } })
      : [];
    const exIds = [...new Set(entries.map((e) => e.exerciseId))];
    const exs = exIds.length
      ? await m.createQueryBuilder(Exercise, 'e').withDeleted().where('e.id IN (:...exIds)', { exIds }).getMany()
      : [];
    const exMap = new Map(exs.map((e) => [e.id, e]));

    let totalVolume = 0;
    let totalCardioMin = 0;
    let totalSets = 0;
    const muscleVolume: Partial<Record<MuscleGroup, number>> = {};
    const cardioMinutes: Partial<Record<MuscleGroup, number>> = {};

    for (const entry of entries) {
      const ex = exMap.get(entry.exerciseId);
      if (!ex) continue;
      const cardio = isCardioExercise(ex);
      const entrySets = allSets.filter((s) => s.workoutExerciseId === entry.id);
      for (const s of entrySets) {
        if (!s.completed) continue;
        totalSets += 1;
        if (cardio) {
          const min = s.durationMin ?? 0;
          totalCardioMin += min;
          cardioMinutes[ex.muscleGroup] = (cardioMinutes[ex.muscleGroup] ?? 0) + min;
          continue;
        }
        const vol = s.weight * s.reps;
        totalVolume += vol;
        muscleVolume[ex.muscleGroup] = (muscleVolume[ex.muscleGroup] ?? 0) + vol;
        ex.secondaryMuscles?.forEach((muscle) => {
          muscleVolume[muscle] = (muscleVolume[muscle] ?? 0) + vol * 0.5;
        });
      }
    }

    return {
      workoutId,
      date: workout?.date ?? '',
      totalVolume,
      totalCardioMin,
      totalSets,
      durationSec: workout?.durationSec ?? 0,
      muscleVolume,
      cardioMinutes,
    };
  }

  /** detectPRs server-side. completed non-warmup; strictly greater vs previous; first-ever inserted not celebrated. */
  async detectPRs(userId: string, workoutId: string, manager?: EntityManager): Promise<number> {
    const m = manager ?? this.workouts.manager;
    const w = await m.findOne(Workout, { where: { id: workoutId, userId } });
    if (!w) return 0;
    let added = 0;
    const entries = await m.find(WorkoutExercise, { where: { workoutId } });
    const prRepo = m.getRepository(PersonalRecord);

    for (const entry of entries) {
      const sets = await m.find(WorkoutSet, { where: { workoutExerciseId: entry.id } });
      const completed = sets.filter((s) => s.completed && !s.isWarmup);
      if (completed.length === 0) continue;
      const ex = await m.createQueryBuilder(Exercise, 'e').withDeleted().where('e.id = :id', { id: entry.exerciseId }).getOne();
      const allPrev = await prRepo.find({ where: { userId, exerciseId: entry.exerciseId } });

      const checks: { type: PrType; value: number; weight?: number; reps?: number }[] = [];
      if (isCardioExercise(ex ?? undefined)) {
        const bestMin = Math.max(...completed.map((s) => s.durationMin ?? 0));
        const totalMin = completed.reduce((a, s) => a + (s.durationMin ?? 0), 0);
        if (totalMin <= 0) continue;
        checks.push({ type: PrType.Duration, value: bestMin }, { type: PrType.Volume, value: totalMin });
      } else {
        const bestWeight = Math.max(...completed.map((s) => s.weight));
        const bestE1rm = Math.max(...completed.map((s) => e1rm(s.weight, s.reps)));
        const totalVol = completed.reduce((a, s) => a + s.weight * s.reps, 0);
        checks.push(
          { type: PrType.Weight, value: bestWeight, weight: bestWeight },
          { type: PrType.E1rm, value: bestE1rm },
          { type: PrType.Volume, value: totalVol },
        );
      }

      for (const c of checks) {
        const prev = allPrev.filter((p) => p.type === c.type).sort((a, b) => b.value - a.value)[0];
        if (!prev || c.value > prev.value) {
          await prRepo.save(
            prRepo.create({
              id: randomUUID(),
              userId,
              exerciseId: entry.exerciseId,
              type: c.type,
              value: roundTo(c.value, 2),
              weight: c.weight == null ? null : roundTo(c.weight, 2),
              reps: c.reps == null ? null : Math.round(c.reps),
              date: w.date,
              workoutId,
            }),
          );
          if (prev) added += 1;
        }
      }
    }
    return added;
  }

  // ---------- B6 analytics ----------
  /** Monday, local midnight. */
  getWeekStart(d = new Date()): Date {
    const x = new Date(d);
    const day = (x.getDay() + 6) % 7;
    x.setDate(x.getDate() - day);
    x.setHours(0, 0, 0, 0);
    return x;
  }

  private fmtISO(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  /** overview totals + consistency. */
  async overview(userId: string): Promise<{
    totalWorkouts: number; totalVolume: number; totalCardioMin: number; consistency: number;
  }> {
    const m = this.workouts.manager;
    const workouts = await m.find(Workout, { where: { userId } });
    const done = workouts.filter((w) => w.endTime && !w.deletedAt);
    const totalVolume = done.reduce((a, w) => a + (w.totalVolume ?? 0), 0);
    const totalCardioMin = done.reduce((a, w) => a + (w.totalCardioMin ?? 0), 0);
    return {
      totalWorkouts: done.length,
      totalVolume,
      totalCardioMin,
      consistency: this.computeConsistency(done.map((w) => w.date)),
    };
  }

  /** `hit/12*100` over last 28 days; ~3x/wk. */
  computeConsistency(dates: string[]): number {
    const set = new Set(dates);
    let hit = 0;
    for (let i = 0; i < 28; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      if (set.has(this.fmtISO(d))) hit++;
    }
    return Math.round((hit / 12) * 100);
  }

  /** Weekly volume last 12 weeks (Mon-start; workout.totalVolume; endTime). */
  async weeklyVolume(userId: string, weeks = 12): Promise<{ week: string; volume: number }[]> {
    const m = this.workouts.manager;
    const workouts = await m.find(Workout, { where: { userId } });
    const buckets = new Map<string, number>();
    const today = this.getWeekStart();
    for (let i = weeks - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i * 7);
      buckets.set(this.fmtISO(d), 0);
    }
    for (const w of workouts) {
      if (!w.endTime || !w.totalVolume || w.deletedAt) continue;
      const ws = this.fmtISO(this.getWeekStart(w.startTime));
      if (buckets.has(ws)) buckets.set(ws, (buckets.get(ws) ?? 0) + w.totalVolume);
    }
    return [...buckets.entries()].map(([k, v]) => ({ week: k.slice(5), volume: Math.round(v) }));
  }

  /** Muscle volume last `days` days; completed; +50% secondary; `setVolume`; cardio excluded kg. */
  async muscleVolume(userId: string, days = 30): Promise<{ muscle: MuscleGroup; volume: number }[]> {
    const m = this.workouts.manager;
    const cutoff = new Date(Date.now() - days * 86400_000);
    const workouts = (await m.find(Workout, { where: { userId } })).filter((w) => !w.deletedAt);
    const workoutById = new Map(workouts.map((w) => [w.id, w]));
    const entries = await m.find(WorkoutExercise, { where: { userId } });
    const exIds = [...new Set(entries.map((e) => e.exerciseId))];
    const exs = exIds.length
      ? await m.createQueryBuilder(Exercise, 'e').withDeleted().where('e.id IN (:...exIds)', { exIds }).getMany()
      : [];
    const exMap = new Map(exs.map((e) => [e.id, e]));
    const entryById = new Map(entries.map((e) => [e.id, e]));
    const entryIds = entries.map((e) => e.id);
    const sets = entryIds.length ? await m.find(WorkoutSet, { where: { workoutExerciseId: In(entryIds) } }) : [];

    const map: Partial<Record<MuscleGroup, number>> = {};
    for (const s of sets) {
      if (!s.completed) continue;
      const entry = entryById.get(s.workoutExerciseId);
      if (!entry) continue;
      const w = workoutById.get(entry.workoutId);
      if (!w || w.startTime < cutoff || w.deletedAt) continue;
      const ex = exMap.get(entry.exerciseId);
      if (!ex) continue;
      if (isCardioExercise(ex)) continue; // kg volume excludes cardio
      const v = s.weight * s.reps;
      map[ex.muscleGroup] = (map[ex.muscleGroup] ?? 0) + v;
      ex.secondaryMuscles?.forEach((muscle) => { map[muscle] = (map[muscle] ?? 0) + v * 0.5; });
    }
    return (Object.entries(map) as [MuscleGroup, number][]).map(([muscle, volume]) => ({ muscle, volume: Math.round(volume) }));
  }

  /** Top 3 lifts by session count with best-per-day e1RM trend; non-warmup; completed; finished. */
  async topLifts(userId: string, top = 3): Promise<{ id: string; name: string; points: { date: string; e1rm: number }[] }[]> {
    const m = this.workouts.manager;
    const workouts = (await m.find(Workout, { where: { userId } })).filter((w) => !w.deletedAt);
    const byId = new Map(workouts.map((w) => [w.id, w]));
    const entries = await m.find(WorkoutExercise, { where: { userId } });
    const entryById = new Map(entries.map((e) => [e.id, e]));
    const exIds = [...new Set(entries.map((e) => e.exerciseId))];
    const exs = exIds.length
      ? await m.createQueryBuilder(Exercise, 'e').withDeleted().where('e.id IN (:...exIds)', { exIds }).getMany()
      : [];
    const exMap = new Map(exs.map((e) => [e.id, e]));
    const entryIds = entries.map((e) => e.id);
    const sets = entryIds.length ? await m.find(WorkoutSet, { where: { workoutExerciseId: In(entryIds) } }) : [];

    const byEx = new Map<string, { date: string; e1rm: number }[]>();
    for (const s of sets) {
      if (!s.completed || s.isWarmup) continue;
      const entry = entryById.get(s.workoutExerciseId);
      if (!entry) continue;
      const w = byId.get(entry.workoutId);
      if (!w?.endTime || w.deletedAt) continue;
      const list = byEx.get(entry.exerciseId) ?? [];
      list.push({ date: w.date, e1rm: e1rm(s.weight, s.reps) });
      byEx.set(entry.exerciseId, list);
    }
    const result = [...byEx.entries()]
      .map(([id, points]) => ({ id, name: exMap.get(id)?.name ?? '', points }))
      .sort((a, b) => b.points.length - a.points.length)
      .slice(0, top);
    for (const t of result) {
      const map = new Map<string, number>();
      for (const p of t.points) map.set(p.date, Math.max(map.get(p.date) ?? 0, p.e1rm));
      t.points = [...map.entries()].map(([date, v]) => ({ date, e1rm: Math.round(v) })).sort((a, b) => a.date.localeCompare(b.date));
    }
    return result;
  }

  /** GitHub-style per-day cells `months`; load=volume+cardio*100. */
  async heatmap(userId: string, months = 12): Promise<{ date: string; sessions: number; volume: number; cardioMin: number }[]> {
    const m = this.workouts.manager;
    const workouts = await m.find(Workout, { where: { userId } });
    const byDate = new Map<string, { sessions: number; volume: number; cardioMin: number }>();
    for (const w of workouts) {
      if (!w.endTime || w.deletedAt) continue;
      const cell = byDate.get(w.date) ?? { sessions: 0, volume: 0, cardioMin: 0 };
      cell.sessions += 1;
      cell.volume += w.totalVolume ?? 0;
      cell.cardioMin += w.totalCardioMin ?? 0;
      byDate.set(w.date, cell);
    }
    return [...byDate.entries()].map(([date, c]) => ({ date, ...c })).sort((a, b) => a.date.localeCompare(b.date));
  }

  /** muscle distribution this week; sessions per bucket + volume; BUCKET collapse. */
  async muscleDistribution(userId: string): Promise<{ bucket: string; value: number; sessions: number }[]> {
    const m = this.workouts.manager;
    const weekStart = this.getWeekStart();
    const workouts = (await m.find(Workout, { where: { userId } }))
      .filter((w) => w.endTime && !w.deletedAt && w.startTime >= weekStart);
    const totals: Record<string, number> = {};
    const sessionIds: Record<string, Set<string>> = {};
    const BUCKET: Record<MuscleGroup, string> = {
      quads: 'legs', hamstrings: 'legs', glutes: 'legs', adductors: 'legs', calves: 'legs',
      back: 'back', chest: 'chest', shoulders: 'shoulders', biceps: 'arms', triceps: 'arms',
      forearms: 'arms', core: 'core', cardio: 'cardio',
    };
    for (const w of workouts) {
      const agg = await this.computeWorkoutAggregate(userId, w.id, m);
      const trained = new Set<string>();
      for (const mg of Object.keys(agg.muscleVolume)) trained.add(BUCKET[mg as MuscleGroup]);
      for (const mg of Object.keys(agg.cardioMinutes)) trained.add(BUCKET[mg as MuscleGroup]);
      for (const b of trained) (sessionIds[b] ??= new Set()).add(w.id);
      for (const [mg, vol] of Object.entries(agg.muscleVolume)) {
        const b = BUCKET[mg as MuscleGroup];
        totals[b] = (totals[b] ?? 0) + (vol ?? 0);
      }
    }
    const order = ['legs', 'back', 'chest', 'shoulders', 'arms', 'core', 'cardio'];
    return order
      .map((bucket) => ({ bucket, value: Math.round(totals[bucket] ?? 0), sessions: sessionIds[bucket]?.size ?? 0 }))
      .filter((d) => d.value > 0 || d.sessions > 0);
  }
}

