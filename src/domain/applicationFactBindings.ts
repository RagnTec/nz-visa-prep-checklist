import { getAnswerValue, isMeaningfulAnswerValue } from './applicationFactMaterialization';

/**
 * Explicit binding between an application answer path and a canonical application-scoped fact key.
 *
 * NOTE: Survey answers in SavedProject.answers are not automatically exposed as application facts.
 * Only explicitly bound answers are recognized as reusable application facts.
 */
export interface ApplicationFactBinding {
  /** The dot-notated application answer path in the RoutePack (e.g. "study.sevisId") */
  readonly applicationPath: string;
  /** The canonical reusable application fact key (e.g. "sevisId", "institutionDli") */
  readonly factKey: string;
}

export function createApplicationFactBinding(
  applicationPath: string,
  factKey: string
): ApplicationFactBinding {
  const trimmedPath = typeof applicationPath === 'string' ? applicationPath.trim() : '';
  const trimmedKey = typeof factKey === 'string' ? factKey.trim() : '';
  if (!trimmedPath) {
    throw new Error('applicationPath must be a non-empty string.');
  }
  if (!trimmedKey) {
    throw new Error('factKey must be a non-empty string.');
  }
  return {
    applicationPath: trimmedPath,
    factKey: trimmedKey
  };
}

export function validateApplicationFactBinding(
  binding: unknown
): { readonly valid: boolean; readonly error?: string } {
  if (!binding || typeof binding !== 'object') {
    return { valid: false, error: 'Binding must be an object.' };
  }
  const b = binding as Partial<ApplicationFactBinding>;
  if (typeof b.applicationPath !== 'string' || !b.applicationPath.trim()) {
    return { valid: false, error: 'applicationPath must be a non-empty string.' };
  }
  if (typeof b.factKey !== 'string' || !b.factKey.trim()) {
    return { valid: false, error: 'factKey must be a non-empty string.' };
  }
  return { valid: true };
}

/**
 * Derives application-scoped reusable facts from application answers using explicit bindings.
 *
 * IMPORTANT BOUNDARIES:
 * 1. Raw answers in SavedProject.answers must never be automatically exposed
 *    to FormPreparationField, Document Assistant, or Prompt Builder. Only answers that are
 *    explicitly bound via ApplicationFactBinding are exposed as reusable facts.
 * 2. Phase A boundary: Application-scoped facts are currently derived on the fly
 *    from current application answers without an independent persistence store or IndexedDB table.
 *    If future phases introduce application data that does not originate from survey answers,
 *    requires cross-document editing lifecycles, or needs independent persistence, a dedicated
 *    application fact store can be evaluated then.
 */
export function deriveApplicationFacts(
  answers: Record<string, unknown> | undefined,
  bindings: readonly ApplicationFactBinding[] | undefined
): Record<string, unknown> {
  if (!answers || typeof answers !== 'object' || !bindings || bindings.length === 0) {
    return {};
  }
  const result: Record<string, unknown> = {};
  for (const binding of bindings) {
    const val = getAnswerValue(answers, binding.applicationPath);
    if (isMeaningfulAnswerValue(val)) {
      result[binding.factKey] = val;
    }
  }
  return result;
}
