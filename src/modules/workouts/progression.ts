import { ExerciseCategory, Equipment, MuscleGroup } from '../../common/enums/forge.enums';
import { e1rm } from '../analytics/analytics.service';
import { isCardioExercise } from './workout-rules';

export type ProgressionVerdict = 'increase' | 'hold' | 'deload' | 'new';

export interface SessionSnapshot {
  workoutId: string;
  date: string;
  startTime: number;
  workingWeight: number;
  workingSets: number;
  workingReps: number[];
  totalReps: number;
  bestE1rm: number;
  allSetsCompleted: boolean;
  workingMinutes: number[];
  totalMinutes: number;
}

export interface ProgressionSuggestion {
  verdict: ProgressionVerdict;
  weight: number;
  reps: number;
  sets: number;
  minutes?: number;
  isCardio?: boolean;
  prevWeight?: number;
  prevReps?: number;
  prevMinutes?: number;
  reason: string;
  sessionsAnalyzed: number;
}

export interface ComputeOptions {
  targetSets?: number;
  lang?: 'en' | 'vi';
}

export interface ProgressionExercise {
  muscleGroup: MuscleGroup;
  category: ExerciseCategory;
  equipment: Equipment;
}

const median = (xs: number[]): number => {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[m - 1] + s[m]) / 2 : s[m];
};

/** progressionStep khớp frontend. */
function progressionStep(ex?: ProgressionExercise): number {
  if (!ex) return 2.5;
  if (ex.category === ExerciseCategory.Cardio || ex.equipment === Equipment.Bodyweight) return 0;
  if (ex.equipment === Equipment.Barbell && ex.category === ExerciseCategory.Compound) {
    if (
      ex.muscleGroup === MuscleGroup.Quads ||
      ex.muscleGroup === MuscleGroup.Hamstrings ||
      ex.muscleGroup === MuscleGroup.Glutes ||
      ex.muscleGroup === MuscleGroup.Back
    )
      return 5;
    return 2.5;
  }
  if (ex.equipment === Equipment.Machine || ex.equipment === Equipment.Cable) return 2.5;
  if (ex.equipment === Equipment.Dumbbell) return ex.category === ExerciseCategory.Compound ? 2.5 : 1;
  return 2.5;
}

function roundToStep(v: number, step: number): number {
  if (step <= 0) return Math.max(0, Math.round(v));
  return Math.max(0, Math.round(v / step) * step);
}

const roundMinutes = (v: number): number => Math.max(1, Math.round(v * 2) / 2);

interface Localized {
  new: string;
  increaseReady: (w: number) => string;
  increaseStreak: (n: number) => string;
  holdBuild: (reps: number) => string;
  holdConsolidate: string;
  deloadDrop: (pct: number) => string;
  deloadInconsistent: string;
  firstSteady: string;
  cardioNew: string;
  cardioFirstSteady: string;
  cardioIncrease: (min: number) => string;
  cardioHold: (min: number) => string;
  cardioDeload: string;
}

const L: Record<'en' | 'vi', Localized> = {
  en: {
    new: 'First time logging this - start light, focus on form.',
    increaseReady: (w) => `You cleared every set last session - ready to add ${w % 1 === 0 ? w : w.toFixed(1)} kg.`,
    increaseStreak: (n) => `Same weight held clean for ${n} sessions - a small bump is well earned.`,
    holdBuild: (reps) => `Repeat this weight and aim for ${reps}+ reps to unlock progression.`,
    holdConsolidate: 'Reps still climbing at this weight - keep building before adding load.',
    deloadDrop: (pct) => `Reps dropped ~${pct}% last time - hold or lighten to reset the pattern.`,
    deloadInconsistent: 'Recent sessions look uneven - stay at this weight until it feels solid.',
    firstSteady: 'One session on record - repeat the weight and see how it moves.',
    cardioNew: 'First cardio session for this - pick a duration you can hold comfortably.',
    cardioFirstSteady: 'One session on record - repeat the same duration and see how it feels.',
    cardioIncrease: (min) => `You finished every interval - try ${min} min per set today.`,
    cardioHold: (min) => `Hold ${min} min per set and finish every interval to progress.`,
    cardioDeload: 'Last session came up short - stay at this duration until it feels easy.',
  },
  vi: {
    new: 'Lần đầu tập bài này - bắt đầu nhẹ, tập trung vào kỹ thuật.',
    increaseReady: (w) => `Bạn hoàn thành toàn bộ set buổi trước - sẵn sàng tăng ${w % 1 === 0 ? w : w.toFixed(1)} kg.`,
    increaseStreak: (n) => `Giữ cùng mức tạ ${n} buổi - có thể tăng nhẹ để tiến bộ.`,
    holdBuild: (reps) => `Giữ mức này và cố đạt ${reps}+ reps để mở khoá tăng tạ.`,
    holdConsolidate: 'Reps đang tăng dần ở mức này - tiếp tục củng cố trước khi thêm tạ.',
    deloadDrop: (pct) => `Reps giảm ~${pct}% buổi trước - giữ nguyên hoặc giảm để lấy lại nhịp.`,
    deloadInconsistent: 'Vài buổi gần đây chưa ổn định - ở lại mức này cho đến khi thấy chắc.',
    firstSteady: 'Mới có một buổi - lặp lại mức tạ này để xem tiến triển.',
    cardioNew: 'Buổi cardio đầu tiên - chọn thời lượng bạn giữ được thoải mái.',
    cardioFirstSteady: 'Mới có một buổi - lặp lại đúng thời lượng này để xem cảm giác.',
    cardioIncrease: (min) => `Bạn hoàn thành mọi set - thử ${min} phút mỗi set hôm nay.`,
    cardioHold: (min) => `Giữ ${min} phút mỗi set và hoàn thành hết để tiến bộ.`,
    cardioDeload: 'Buổi trước chưa trọn vẹn - giữ thời lượng này cho đến khi thấy nhẹ.',
  },
};

/** cardioSuggestion khớp frontend. */
function cardioSuggestion(
  history: SessionSnapshot[],
  loc: Localized,
  opts: ComputeOptions,
): ProgressionSuggestion {
  const base: Pick<ProgressionSuggestion, 'isCardio' | 'weight' | 'reps'> = { isCardio: true, weight: 0, reps: 0 };
  if (history.length === 0)
    return { ...base, verdict: 'new', minutes: 10, sets: opts.targetSets ?? 1, reason: loc.cardioNew, sessionsAnalyzed: 0 };

  const last = history[0];
  const prevMinutes = roundMinutes(median(last.workingMinutes));
  const targetSets = opts.targetSets ?? Math.max(last.workingSets, 1);

  if (history.length === 1)
    return { ...base, verdict: 'hold', minutes: prevMinutes, sets: targetSets, prevMinutes, reason: loc.cardioFirstSteady, sessionsAnalyzed: 1 };

  const prev = history[1];
  const prevTotal = prev.totalMinutes;
  const dropPct = prevTotal > 0 ? Math.max(0, Math.round(((prevTotal - last.totalMinutes) / prevTotal) * 100)) : 0;

  if (!last.allSetsCompleted || dropPct >= 15)
    return { ...base, verdict: 'deload', minutes: prevMinutes, sets: targetSets, prevMinutes, reason: loc.cardioDeload, sessionsAnalyzed: history.length };

  const prevMedian = roundMinutes(median(prev.workingMinutes));
  const sameDuration = Math.abs(prevMedian - prevMinutes) < 0.001;
  if (prev.allSetsCompleted && sameDuration) {
    const nextMinutes = roundMinutes(prevMinutes + (prevMinutes >= 20 ? 5 : 2));
    return { ...base, verdict: 'increase', minutes: nextMinutes, sets: targetSets, prevMinutes, reason: loc.cardioIncrease(nextMinutes), sessionsAnalyzed: history.length };
  }

  return { ...base, verdict: 'hold', minutes: prevMinutes, sets: targetSets, prevMinutes, reason: loc.cardioHold(prevMinutes), sessionsAnalyzed: history.length };
}

/** computeProgressionSuggestion khớp frontend (Double Progression). */
export function computeProgressionSuggestion(
  exercise: ProgressionExercise | undefined,
  history: SessionSnapshot[],
  opts: ComputeOptions = {},
): ProgressionSuggestion {
  const lang = opts.lang ?? 'en';
  const loc = L[lang];
  const step = progressionStep(exercise);
  const cardio = isCardioExercise(exercise as never);
  const isBodyweight = exercise?.equipment === Equipment.Bodyweight || cardio;

  if (cardio) return cardioSuggestion(history, loc, opts);

  if (history.length === 0)
    return { verdict: 'new', weight: 0, reps: 8, sets: opts.targetSets ?? 3, reason: loc.new, sessionsAnalyzed: 0 };

  const last = history[0];
  const prevWeight = last.workingWeight;
  const prevRepsMedian = Math.round(median(last.workingReps));
  const minReps = Math.min(...last.workingReps);
  const targetSets = opts.targetSets ?? Math.max(last.workingSets, 3);

  if (history.length === 1)
    return { verdict: 'hold', weight: prevWeight, reps: prevRepsMedian, sets: targetSets, prevWeight, prevReps: prevRepsMedian, reason: loc.firstSteady, sessionsAnalyzed: 1 };

  const prev = history[1];
  const repDropPct =
    prev.workingReps.length > 0
      ? Math.max(0, Math.round(((median(prev.workingReps) - median(last.workingReps)) / Math.max(1, median(prev.workingReps))) * 100))
      : 0;
  const weightDropped = last.workingWeight < prev.workingWeight - 0.001;
  const e1rmDropped = last.bestE1rm < prev.bestE1rm * 0.95;

  if (weightDropped || repDropPct >= 15 || e1rmDropped)
    return {
      verdict: 'deload',
      weight: prevWeight,
      reps: prevRepsMedian,
      sets: targetSets,
      prevWeight,
      prevReps: prevRepsMedian,
      reason: repDropPct >= 15 ? loc.deloadDrop(repDropPct) : loc.deloadInconsistent,
      sessionsAnalyzed: history.length,
    };

  const readyRepFloor = exercise?.category === ExerciseCategory.Compound ? 5 : 8;
  const readyRepCeiling = isBodyweight ? 15 : exercise?.category === ExerciseCategory.Compound ? 8 : 12;

  const sessionsAtWeight = (() => {
    let n = 0;
    for (const h of history) {
      if (Math.abs(h.workingWeight - prevWeight) < 0.001) n += 1;
      else break;
    }
    return n;
  })();

  const masteredLast = last.allSetsCompleted && minReps >= readyRepCeiling;
  const prevMin = Math.min(...prev.workingReps);
  const sameWeightPrev = Math.abs(prev.workingWeight - last.workingWeight) < 0.001;
  const masteredPrev = sameWeightPrev && prev.allSetsCompleted && prevMin >= readyRepCeiling;

  if (masteredLast && masteredPrev && sessionsAtWeight >= 2) {
    if (isBodyweight)
      return { verdict: 'increase', weight: prevWeight, reps: prevRepsMedian + 1, sets: targetSets, prevWeight, prevReps: prevRepsMedian, reason: loc.increaseReady(1), sessionsAnalyzed: history.length };
    const nextWeight = roundToStep(prevWeight + step, step);
    return {
      verdict: 'increase',
      weight: nextWeight,
      reps: readyRepFloor,
      sets: targetSets,
      prevWeight,
      prevReps: prevRepsMedian,
      reason: sessionsAtWeight >= 3 ? loc.increaseStreak(sessionsAtWeight) : loc.increaseReady(step),
      sessionsAnalyzed: history.length,
    };
  }

  const nextRepTarget = Math.min(readyRepCeiling, Math.max(prevRepsMedian + 1, readyRepFloor));
  return {
    verdict: 'hold',
    weight: prevWeight,
    reps: nextRepTarget,
    sets: targetSets,
    prevWeight,
    prevReps: prevRepsMedian,
    reason: prevRepsMedian < readyRepCeiling ? loc.holdBuild(readyRepCeiling) : loc.holdConsolidate,
    sessionsAnalyzed: history.length,
  };
}
