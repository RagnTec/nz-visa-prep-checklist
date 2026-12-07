import { describe, expect, it } from 'vitest';
import {
  createApplicationFactBinding,
  deriveApplicationFacts,
  validateApplicationFactBinding,
  type ApplicationFactBinding
} from '../src/domain/applicationFactBindings';

describe('Application Fact Bindings contract', () => {
  describe('deriveApplicationFacts', () => {
    it('extracts only explicitly bound answers and excludes unbound answers', () => {
      const answers: Record<string, unknown> = {
        study: {
          sevisId: 'N0012345678',
          unboundInternalFlag: true
        },
        branching: {
          randomChoice: 'yes'
        }
      };

      const bindings: ApplicationFactBinding[] = [
        createApplicationFactBinding('study.sevisId', 'sevisId')
      ];

      const derived = deriveApplicationFacts(answers, bindings);

      // Explicitly bound fact must be present
      expect(derived).toEqual({
        sevisId: 'N0012345678'
      });

      // Unbound branching or internal answers must NOT be exposed
      expect(derived).not.toHaveProperty('unboundInternalFlag');
      expect(derived).not.toHaveProperty('randomChoice');
      expect(derived).not.toHaveProperty('branching');
    });

    it('resolves both top-level and nested dot-notated applicationPath', () => {
      const answers: Record<string, unknown> = {
        topLevelField: 'top-value',
        nested: {
          deep: {
            field: 'deep-value'
          }
        }
      };

      const bindings: ApplicationFactBinding[] = [
        createApplicationFactBinding('topLevelField', 'topFact'),
        createApplicationFactBinding('nested.deep.field', 'deepFact')
      ];

      const derived = deriveApplicationFacts(answers, bindings);

      expect(derived).toEqual({
        topFact: 'top-value',
        deepFact: 'deep-value'
      });
    });

    it('filters out non-meaningful values according to existing meaningfulness rules', () => {
      const answers: Record<string, unknown> = {
        emptyStr: '',
        blankStr: '   ',
        emptyArr: [],
        emptyObj: {},
        nullVal: null,
        validZero: 0,
        validFalse: false,
        validText: 'valid',
        validList: ['a'],
        validMap: { k: 'v' }
      };

      const bindings: ApplicationFactBinding[] = [
        createApplicationFactBinding('emptyStr', 'emptyStrFact'),
        createApplicationFactBinding('blankStr', 'blankStrFact'),
        createApplicationFactBinding('emptyArr', 'emptyArrFact'),
        createApplicationFactBinding('emptyObj', 'emptyObjFact'),
        createApplicationFactBinding('nullVal', 'nullValFact'),
        createApplicationFactBinding('validZero', 'validZeroFact'),
        createApplicationFactBinding('validFalse', 'validFalseFact'),
        createApplicationFactBinding('validText', 'validTextFact'),
        createApplicationFactBinding('validList', 'validListFact'),
        createApplicationFactBinding('validMap', 'validMapFact')
      ];

      const derived = deriveApplicationFacts(answers, bindings);

      expect(derived).toEqual({
        validZeroFact: 0,
        validFalseFact: false,
        validTextFact: 'valid',
        validListFact: ['a'],
        validMapFact: { k: 'v' }
      });
    });

    it('safely returns an empty object when answers or bindings are empty or undefined', () => {
      const validBindings = [createApplicationFactBinding('study.sevisId', 'sevisId')];
      const validAnswers = { study: { sevisId: 'N123' } };

      expect(deriveApplicationFacts(undefined, validBindings)).toEqual({});
      expect(deriveApplicationFacts(validAnswers, undefined)).toEqual({});
      expect(deriveApplicationFacts(validAnswers, [])).toEqual({});
      expect(deriveApplicationFacts(undefined, undefined)).toEqual({});
    });
  });

  describe('createApplicationFactBinding & validateApplicationFactBinding', () => {
    it('creates and validates a valid application fact binding', () => {
      const binding = createApplicationFactBinding('study.dliNumber', 'institutionDli');

      expect(binding).toEqual({
        applicationPath: 'study.dliNumber',
        factKey: 'institutionDli'
      });

      const validation = validateApplicationFactBinding(binding);
      expect(validation.valid).toBe(true);
      expect(validation.error).toBeUndefined();
    });

    it('trims whitespace on creation', () => {
      const binding = createApplicationFactBinding('  study.dliNumber  ', '  institutionDli  ');
      expect(binding.applicationPath).toBe('study.dliNumber');
      expect(binding.factKey).toBe('institutionDli');
    });

    it('throws on empty or whitespace arguments during creation', () => {
      expect(() => createApplicationFactBinding('', 'sevisId')).toThrow(
        /applicationPath must be a non-empty string/
      );
      expect(() => createApplicationFactBinding('   ', 'sevisId')).toThrow(
        /applicationPath must be a non-empty string/
      );
      expect(() => createApplicationFactBinding('study.sevisId', '')).toThrow(
        /factKey must be a non-empty string/
      );
      expect(() => createApplicationFactBinding('study.sevisId', '   ')).toThrow(
        /factKey must be a non-empty string/
      );
    });

    it('validates binding objects and catches missing or invalid properties', () => {
      expect(validateApplicationFactBinding(null).valid).toBe(false);
      expect(validateApplicationFactBinding(undefined).valid).toBe(false);
      expect(validateApplicationFactBinding('string').valid).toBe(false);
      expect(validateApplicationFactBinding({}).valid).toBe(false);

      expect(
        validateApplicationFactBinding({
          applicationPath: '   ',
          factKey: 'sevisId'
        }).valid
      ).toBe(false);

      expect(
        validateApplicationFactBinding({
          applicationPath: 'study.sevisId',
          factKey: '   '
        }).valid
      ).toBe(false);

      expect(
        validateApplicationFactBinding({
          applicationPath: 'study.sevisId',
          factKey: 123
        }).valid
      ).toBe(false);
    });
  });
});
