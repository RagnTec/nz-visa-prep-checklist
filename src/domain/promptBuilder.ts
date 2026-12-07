import type {
  CanonicalPromptResult,
  GenerationContext,
  GenerationRequest,
  GenerationTaskDefinition,
  PromptTemplateDefinition
} from './generationTypes';

/**
 * Replaces tokens in the form `{{tokenName}}` within the template string.
 *
 * Distinguishes three distinct cases:
 * A. Declared factKey and known with value: inserts formattedValue.
 * B. Declared factKey, but fact is missing:
 *    - required: inserts `[NEEDS USER INPUT: <label>]`.
 *    - optional: inserts `[NOT PROVIDED: <label>]`.
 * C. Undeclared factKey in template (template configuration error):
 *    - inserts `[UNKNOWN TEMPLATE FACT: <token>]`.
 *    - adds warning to output.
 */
function interpolatePromptTemplate(
  template: string,
  task: GenerationTaskDefinition,
  context: GenerationContext
): { readonly prompt: string; readonly warnings: readonly string[] } {
  const declaredKeySet = new Set(task.factRequirements.map((r) => r.factKey));
  const knownMap = new Map(context.knownFacts.map((f) => [f.factKey, f]));
  const missingMap = new Map(context.missingFacts.map((f) => [f.factKey, f]));
  const warnings: string[] = [];

  const prompt = template.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_match, token) => {
    // Case C: Undeclared placeholder in task -> configuration error, NOT a user missing fact
    if (!declaredKeySet.has(token)) {
      warnings.push(`Unknown prompt placeholder: ${token}`);
      return `[UNKNOWN TEMPLATE FACT: ${token}]`;
    }

    // Case A: Declared and known with value
    const known = knownMap.get(token);
    if (known) {
      return known.formattedValue;
    }

    // Case B: Declared but missing
    const missing = missingMap.get(token);
    if (missing) {
      if (missing.required) {
        return `[NEEDS USER INPUT: ${missing.label}]`;
      }
      return `[NOT PROVIDED: ${missing.label}]`;
    }

    warnings.push(`Unresolved prompt placeholder: ${token}`);
    return `[UNRESOLVED FACT: ${token}]`;
  });

  return { prompt, warnings };
}

/**
 * Pure builder for assembling the canonical prompt result shared across Copy, Local, and Remote.
 * Validates task/context and task/template identity invariants deterministically.
 */
export function buildCanonicalPrompt(
  task: GenerationTaskDefinition,
  context: GenerationContext,
  template: PromptTemplateDefinition,
  targetLanguage?: 'zh-CN' | 'en'
): CanonicalPromptResult {
  if (context.taskKey !== task.taskKey) {
    throw new Error(
      `Generation context task mismatch: expected "${task.taskKey}", received "${context.taskKey}"`
    );
  }
  if (template.templateKey !== task.templateKey) {
    throw new Error(
      `Generation template mismatch: expected "${task.templateKey}", received "${template.templateKey}"`
    );
  }

  const { prompt: userPrompt, warnings } = interpolatePromptTemplate(
    template.userPromptTemplate,
    task,
    context
  );
  const missingRequired = context.missingFacts.filter((f) => f.required);
  const languageInstruction = targetLanguage === 'en'
    ? 'Write the final draft in English. Preserve all user-provided facts and free text exactly; translate only semantic category labels when needed.'
    : targetLanguage === 'zh-CN'
      ? '请使用简体中文输出最终草稿。保留用户提供的事实和自由文本原文；仅在必要时翻译语义类别标签。'
      : '';

  return {
    taskKey: task.taskKey,
    templateKey: template.templateKey,
    ...(targetLanguage ? { targetLanguage } : {}),
    systemInstruction: template.systemInstruction,
    userPrompt: languageInstruction ? `${languageInstruction}\n\n${userPrompt}` : userPrompt,
    hasMissingRequiredFacts: missingRequired.length > 0,
    missingRequiredFactKeys: missingRequired.map((f) => f.factKey),
    warnings
  };
}

/**
 * Builds a provider-agnostic GenerationRequest payload for Local Model or Remote API execution.
 * Preserves fact -> sensitivity mapping in metadata.
 * Validates task/prompt/context identity integrity.
 * Completely decoupled from API credentials, SavedProject persistence, or UI states.
 */
export function createGenerationRequest(
  task: GenerationTaskDefinition,
  prompt: CanonicalPromptResult,
  context: GenerationContext
): GenerationRequest {
  if (task.taskKey !== prompt.taskKey) {
    throw new Error(
      `Generation request task mismatch with prompt: expected "${task.taskKey}", received "${prompt.taskKey}"`
    );
  }
  if (task.taskKey !== context.taskKey) {
    throw new Error(
      `Generation request task mismatch with context: expected "${task.taskKey}", received "${context.taskKey}"`
    );
  }
  if (task.templateKey !== prompt.templateKey) {
    throw new Error(
      `Generation request template mismatch with prompt: expected "${task.templateKey}", received "${prompt.templateKey}"`
    );
  }

  const includedFacts = context.knownFacts.map((f) => ({
    factKey: f.factKey,
    sensitivity: f.sensitivity
  }));

  return {
    taskKey: task.taskKey,
    prompt,
    metadata: {
      routeId: context.routeId,
      includedFacts
    }
  };
}
