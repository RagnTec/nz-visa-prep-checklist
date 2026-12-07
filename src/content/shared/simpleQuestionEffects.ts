import type { EvaluateQuestionEffects, QuestionEffects } from '../../domain/route';

export interface SimpleScopeEffectConfig {
  readonly scopeField?: string;
  readonly outOfScopeValue?: string;
  readonly outOfScopeMessage: string;
  readonly immediateFields?: readonly string[];
}

export function createSimpleQuestionEffects(
  config: SimpleScopeEffectConfig
): {
  readonly immediateQuestionEffectFields: readonly string[];
  readonly evaluateQuestionEffects: EvaluateQuestionEffects;
} {
  const scopeField = config.scopeField ?? 'scope.isInScope';
  const outOfScopeValue = config.outOfScopeValue ?? 'no';
  const immediateFields = config.immediateFields ?? [scopeField];

  const evaluateQuestionEffects: EvaluateQuestionEffects = (answers): QuestionEffects => {
    const validationErrors: Record<string, string> = {};
    const parts = scopeField.split('.');
    let current: unknown = answers;
    for (const part of parts) {
      if (!current || typeof current !== 'object') {
        current = undefined;
        break;
      }
      current = (current as Record<string, unknown>)[part];
    }

    if (current === outOfScopeValue) {
      validationErrors[scopeField] = config.outOfScopeMessage;
    }

    return {
      answersForChecklist: answers,
      validationErrors,
      warnings: {}
    };
  };

  return {
    immediateQuestionEffectFields: immediateFields,
    evaluateQuestionEffects
  };
}
