import { ExerciseCategory, Equipment, MuscleGroup } from '../../common/enums/forge.enums';
import { computeProgressionSuggestion, SessionSnapshot } from './progression';

const compound: { muscleGroup: MuscleGroup; category: ExerciseCategory; equipment: Equipment } = {
  muscleGroup: MuscleGroup.Chest,
  category: ExerciseCategory.Compound,
  equipment: Equipment.Barbell,
};

function snap(partial: Partial<SessionSnapshot>): SessionSnapshot {
  return {
    workoutId: 'w', date: '2026-01-02', startTime: 0, workingWeight: 100, workingSets: 3,
    workingReps: [8, 8, 8], totalReps: 24, bestE1rm: 120, allSetsCompleted: true,
    workingMinutes: [], totalMinutes: 0, ...partial,
  };
}

describe('B5 computeProgressionSuggestion (Double Progression, khớp frontend)', () => {
  it('no history -> new', () => {
    const s = computeProgressionSuggestion(compound, []);
    expect(s.verdict).toBe('new');
    expect(s.weight).toBe(0);
    expect(s.reps).toBe(8);
    expect(s.sets).toBe(3);
  });

  it('1 session -> hold repeat', () => {
    const s = computeProgressionSuggestion(compound, [snap({})]);
    expect(s.verdict).toBe('hold');
    expect(s.weight).toBe(100);
  });

  it('increase only when mastered last + prev + sessionsAtWeight>=2; reset readyRepFloor', () => {
    // readyRepCeiling compound=8; minReps>=8; two consecutive at same weight
    const history = [snap({ workingReps: [8, 8, 8] }), snap({ workingReps: [8, 8, 8] })];
    const s = computeProgressionSuggestion(compound, history);
    expect(s.verdict).toBe('increase');
    expect(s.weight).toBe(102.5); // barbell compound chest -> step 2.5
    expect(s.reps).toBe(5); // readyRepFloor compound
  });

  it('not increase after freshly introduced weight (sessionsAtWeight<2)', () => {
    const history = [snap({ workingReps: [8, 8, 8], workingWeight: 102.5 }), snap({ workingReps: [8, 8, 8], workingWeight: 100 })];
    const s = computeProgressionSuggestion(compound, history);
    expect(s.verdict).not.toBe('increase');
  });

  it('deload on weight drop / repDrop>=15 / e1rm<0.95prev', () => {
    const history = [snap({ workingWeight: 90 }), snap({ workingWeight: 100 })];
    expect(computeProgressionSuggestion(compound, history).verdict).toBe('deload');
  });

  it('cardio duration progression; never load', () => {
    const cardio = { muscleGroup: MuscleGroup.Cardio, category: ExerciseCategory.Cardio, equipment: Equipment.Machine };
    const history = [
      snap({ workingWeight: 0, workingSets: 1, workingReps: [], totalReps: 0, bestE1rm: 0, workingMinutes: [10], totalMinutes: 10 }),
      snap({ workingWeight: 0, workingSets: 1, workingReps: [], totalReps: 0, bestE1rm: 0, workingMinutes: [10], totalMinutes: 10 }),
    ];
    const s = computeProgressionSuggestion(cardio, history);
    expect(s.isCardio).toBe(true);
    expect(s.weight).toBe(0);
    expect(s.reps).toBe(0);
    expect(s.verdict).toBe('increase');
    expect(s.minutes).toBe(12); // +2 under 20
  });

  it('reason localized en/vi', () => {
    expect(computeProgressionSuggestion(compound, [], { lang: 'vi' }).reason).toContain('Lần đầu');
    expect(computeProgressionSuggestion(compound, [], { lang: 'en' }).reason).toContain('First time');
  });
});
