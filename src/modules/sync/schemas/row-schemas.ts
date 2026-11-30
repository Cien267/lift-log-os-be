import { z } from 'zod';
import {
  AppLanguage,
  Equipment,
  ExerciseCategory,
  MuscleGroup,
  NotificationType,
  PrType,
  ThemePreference,
  WeightUnit,
  WorkoutLocation,
} from '../../../common/enums/forge.enums';
import {
  GUIDE_IMAGE_REGEX,
  SETTINGS_ROW_ID,
} from '../constants/sync.constants';

/**
 * Các schema dưới đây mô tả đúng dạng dòng của Dexie (db.ts), không phải dạng của entity phía server.
 * Cố ý khoan dung hơn các API REST: đồng bộ không được làm mất dữ liệu người dùng đã nhập, nên chỉ
 * từ chối những gì chắc chắn không lưu được. Trường lạ bị bỏ qua (không báo lỗi).
 */
const id = z.guid();
const int = (min: number, max: number) => z.number().int().min(min).max(max);
const num = (min: number, max: number) => z.number().min(min).max(max);
const text = (max: number) => z.string().max(max);
const muscle = z.enum(MuscleGroup);

export const exerciseRow = z.object({
  id,
  name: z.string().trim().min(2).max(120),
  muscleGroup: muscle,
  secondaryMuscles: z.array(muscle).max(5).nullish(),
  equipment: z.enum(Equipment),
  category: z.enum(ExerciseCategory),
  aliases: z.array(z.string().trim().min(1).max(60)).max(10).nullish(),
  substituteIds: z.array(id).max(10).nullish(),
  custom: z.boolean().nullish(),
  guideImage: z.string().max(255).regex(GUIDE_IMAGE_REGEX).nullish(),
});

export const templateRow = z.object({
  id,
  name: z.string().trim().min(1).max(120),
  description: text(500).nullish(),
  location: z.enum(WorkoutLocation),
  order: int(0, 10_000).nullish(),
  exercises: z
    .array(
      z.object({
        exerciseId: id,
        order: int(0, 10_000),
        targetSets: int(1, 100),
        targetRepsMin: int(1, 100).nullish(),
        targetRepsMax: int(1, 100).nullish(),
        restPreset: int(0, 900).nullish(),
        supersetGroup: int(1, 99).nullish(),
      }),
    )
    .max(50),
});

export const workoutRow = z.object({
  id,
  date: z.string(),
  startTime: z.number().int(),
  endTime: z.number().int().nullish(),
  durationSec: int(0, 31_536_000).nullish(),
  location: z.enum(WorkoutLocation),
  templateId: id.nullish(),
  name: text(120).nullish(),
  notes: text(2000).nullish(),
  mood: int(1, 5).nullish(),
  energyLevel: int(1, 5).nullish(),
  totalVolume: num(0, 100_000_000).nullish(),
  totalCardioMin: num(0, 100_000).nullish(),
  estimatedCalories: int(0, 20_000).nullish(),
  insight: z.record(z.string(), z.unknown()).nullish(),
});

export const workoutExerciseRow = z.object({
  id,
  workoutId: id,
  exerciseId: id,
  order: int(0, 10_000),
  restPreset: int(0, 900).nullish(),
  notes: text(1000).nullish(),
  supersetGroup: int(1, 99).nullish(),
  targetSets: int(1, 100).nullish(),
});

export const workoutSetRow = z.object({
  id,
  exerciseEntryId: id,
  weight: num(0, 1000),
  reps: num(0, 1000),
  durationMin: num(0, 1440).nullish(),
  rir: num(0, 10).nullish(),
  rpe: num(0, 10).nullish(),
  restTime: num(0, 3600).nullish(),
  completed: z.boolean(),
  isWarmup: z.boolean().nullish(),
  notes: text(500).nullish(),
  timestamp: z.number().int(),
});

export const prRow = z.object({
  id,
  exerciseId: id,
  type: z.enum(PrType),
  value: num(0, 100_000_000),
  weight: num(0, 1000).nullish(),
  reps: num(0, 1000).nullish(),
  date: z.string(),
  workoutId: id,
});

export const measurementRow = z.object({
  id,
  date: z.string(),
  weight: num(0.01, 999).nullish(),
  height: num(0, 999).nullish(),
  bodyFat: num(0, 100).nullish(),
  chest: num(0, 999).nullish(),
  waist: num(0, 999).nullish(),
  arm: num(0, 999).nullish(),
  thigh: num(0, 999).nullish(),
  shoulder: num(0, 999).nullish(),
  hip: num(0, 999).nullish(),
  notes: text(2000).nullish(),
});

export const recoveryRow = z.object({
  id,
  date: z.string(),
  sorenessByGroup: z.partialRecord(muscle, num(0, 5)).nullish(),
  sleepHours: num(0, 24).nullish(),
  sleepQuality: num(1, 5).nullish(),
  fatigue: num(1, 5).nullish(),
  notes: text(2000).nullish(),
});

export const notificationRow = z.object({
  id,
  type: z.enum(NotificationType),
  key: text(100).nullish(),
  title: text(200),
  subtitle: text(500).nullish(),
  payload: z.record(z.string(), z.unknown()).nullish(),
  read: z.boolean().nullish(), // Dexie `read` ↔ db `is_read`
  createdAt: z.number().int().nullish(), // epoch ms
});

export const settingsRow = z.object({
  id: z.literal(SETTINGS_ROW_ID),
  unit: z.enum(WeightUnit),
  theme: z.enum(ThemePreference),
  language: z.enum(AppLanguage).nullish(),
  defaultRest: int(0, 3600),
  notificationsEnabled: z.boolean(),
  availableEquipment: z.array(z.enum(Equipment)).max(20),
  weeklyGoal: int(0, 14).nullish(),
  targetWeight: num(0, 500).nullish(),
  userName: z.string().trim().min(2).max(100).nullish(),
  trainingAssistant: z.boolean().nullish(),
});
