import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { MuscleGroup } from '../../../common/enums/forge.enums';
import {
  AliasesRule,
  ExerciseName,
  GuideImageRule,
  SecondaryMusclesRule,
  SubstituteIdsRule,
} from './exercise.rules';

function errors(cls: new () => object, value: unknown, property: string) {
  const instance = plainToInstance(cls, { [property]: value });
  return validateSync(instance, { skipMissingProperties: true }).filter(
    (e) => e.property === property,
  );
}

class ExerciseNameDto {
  @ExerciseName()
  name!: string;
}

class SecondaryMusclesDto {
  @SecondaryMusclesRule()
  secondaryMuscles!: MuscleGroup[];
}

class AliasesDto {
  @AliasesRule()
  aliases!: string[];
}

class SubstituteIdsDto {
  @SubstituteIdsRule()
  substituteIds!: string[];
}

class GuideImageDto {
  @GuideImageRule()
  guideImage!: string;
}

describe('exercise.rules', () => {
  describe('ExerciseName', () => {
    it('trims whitespace', () => {
      const dto = plainToInstance(ExerciseNameDto, { name: '  Bench Press  ' });
      expect(dto.name).toBe('Bench Press');
    });

    it('rejects too short', () => {
      expect(errors(ExerciseNameDto, 'a', 'name').length).toBeGreaterThan(0);
    });

    it('rejects too long', () => {
      expect(
        errors(ExerciseNameDto, 'x'.repeat(121), 'name').length,
      ).toBeGreaterThan(0);
    });

    it('rejects non-string', () => {
      expect(errors(ExerciseNameDto, 123, 'name').length).toBeGreaterThan(0);
    });
  });

  describe('SecondaryMusclesRule', () => {
    it('accepts valid muscle enums', () => {
      expect(
        errors(
          SecondaryMusclesDto,
          [MuscleGroup.Chest, MuscleGroup.Back],
          'secondaryMuscles',
        ),
      ).toEqual([]);
    });

    it('rejects unknown muscle', () => {
      expect(
        errors(SecondaryMusclesDto, ['nope'], 'secondaryMuscles').length,
      ).toBeGreaterThan(0);
    });

    it('rejects > 5', () => {
      const six = Array(6).fill(MuscleGroup.Chest);
      expect(
        errors(SecondaryMusclesDto, six, 'secondaryMuscles').length,
      ).toBeGreaterThan(0);
    });

    it('rejects duplicates', () => {
      expect(
        errors(
          SecondaryMusclesDto,
          [MuscleGroup.Chest, MuscleGroup.Chest],
          'secondaryMuscles',
        ).length,
      ).toBeGreaterThan(0);
    });
  });

  describe('AliasesRule', () => {
    it('trims each string', () => {
      const dto = plainToInstance(AliasesDto, { aliases: ['  a  ', ' b '] });
      expect(dto.aliases).toEqual(['a', 'b']);
    });

    it('rejects case-insensitive duplicates', () => {
      expect(
        errors(AliasesDto, ['Bench', 'bench'], 'aliases').length,
      ).toBeGreaterThan(0);
    });

    it('rejects empty string', () => {
      expect(errors(AliasesDto, [''], 'aliases').length).toBeGreaterThan(0);
    });

    it('rejects > 10', () => {
      expect(
        errors(AliasesDto, Array(11).fill('x'), 'aliases').length,
      ).toBeGreaterThan(0);
    });
  });

  describe('SubstituteIdsRule', () => {
    const uuid = '00000000-0000-4000-8000-000000000001';

    it('accepts uuids', () => {
      expect(errors(SubstituteIdsDto, [uuid], 'substituteIds')).toEqual([]);
    });

    it('rejects non-uuid', () => {
      expect(
        errors(SubstituteIdsDto, ['nope'], 'substituteIds').length,
      ).toBeGreaterThan(0);
    });

    it('rejects duplicates', () => {
      expect(
        errors(SubstituteIdsDto, [uuid, uuid], 'substituteIds').length,
      ).toBeGreaterThan(0);
    });
  });

  describe('GuideImageRule', () => {
    it.each(['https://example.com/a.png', '/images/x.png', '/a', '/'])(
      'accepts %p',
      (value) => {
        expect(errors(GuideImageDto, value, 'guideImage')).toEqual([]);
      },
    );

    it.each([
      'http://example.com/a.png', // http not allowed
      'javascript:alert(1)',
      'data:image/png;base64,xxx',
      '//evil.com/x', // protocol-relative
      '/\\evil.com', // backslash
      '//',
      'nope',
      'https://exa mple.com',
    ])('rejects %p', (value) => {
      expect(errors(GuideImageDto, value, 'guideImage').length).toBeGreaterThan(
        0,
      );
    });

    it('rejects > 255 chars', () => {
      const long = 'https://example.com/' + 'x'.repeat(300);
      expect(errors(GuideImageDto, long, 'guideImage').length).toBeGreaterThan(
        0,
      );
    });
  });
});
