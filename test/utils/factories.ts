import {
  Equipment,
  ExerciseCategory,
  MuscleGroup,
  UserRole,
  WorkoutLocation,
} from '../../src/common/enums/forge.enums';

const UUID = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export function makeUser(overrides: Record<string, unknown> = {}) {
  return {
    id: UUID(1),
    email: 'user@example.com',
    name: 'Test User',
    password: 'hashed-password',
    role: UserRole.User,
    emailVerifiedAt: null,
    failedLoginAttempts: 0,
    lockedUntil: null,
    lastLoginAt: null,
    passwordChangedAt: null,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  };
}

export function makeWorkout(overrides: Record<string, unknown> = {}) {
  return {
    id: UUID(10),
    userId: UUID(1),
    templateId: null,
    name: 'Push Day',
    date: '2026-01-02',
    startTime: new Date('2026-01-02T10:00:00Z'),
    endTime: null,
    durationSec: null,
    location: WorkoutLocation.Gym,
    notes: null,
    mood: null,
    energyLevel: null,
    totalVolume: 0,
    totalCardioMin: 0,
    estimatedCalories: null,
    insight: null,
    exercises: [],
    createdAt: new Date('2026-01-02T10:00:00Z'),
    updatedAt: new Date('2026-01-02T10:00:00Z'),
    deletedAt: null,
    ...overrides,
  };
}

export function makeExercise(overrides: Record<string, unknown> = {}) {
  return {
    id: UUID(20),
    userId: null,
    name: 'Bench Press',
    muscleGroup: MuscleGroup.Chest,
    secondaryMuscles: [],
    equipment: Equipment.Barbell,
    category: ExerciseCategory.Compound,
    aliases: [],
    guideImage: null,
    substitutes: [],
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    deletedAt: null,
    ...overrides,
  };
}
