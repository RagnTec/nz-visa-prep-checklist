import type { ChecklistItem } from './types';
import type { RoutePack } from './route';

export type EvidenceModuleId =
  | 'identity'
  | 'travel'
  | 'funding'
  | 'education'
  | 'employment'
  | 'relationship'
  | 'health_character'
  | 'translation'
  | 'official_form'
  | 'sponsor';

export const EVIDENCE_MODULE_IDS: readonly EvidenceModuleId[] = [
  'identity',
  'travel',
  'funding',
  'education',
  'employment',
  'relationship',
  'health_character',
  'translation',
  'official_form',
  'sponsor'
];

const MODULE_PATTERNS: ReadonlyArray<readonly [EvidenceModuleId, RegExp]> = [
  ['identity', /identity|passport|photo|biometric/i],
  ['travel', /travel|itinerary|accommodation|departure|arrival|visit\./i],
  ['funding', /fund|bank|tuition|scholarship|loan|financial/i],
  ['education', /education|study|course|academic|transcript|offer|i-20|ds-2019|sevis/i],
  ['employment', /employ|work|job|occupation|career/i],
  ['relationship', /family|partner|child|spouse|relationship|dependant/i],
  ['health_character', /health|character|police|medical|xray|tuberculosis|\btb\b/i],
  ['translation', /translat|nonenglish|non_english|language/i],
  ['sponsor', /sponsor|guarantee|invitation|invite/i]
];

function inferItemModules(item: ChecklistItem): EvidenceModuleId[] {
  if (item.kind === 'official_form') return ['official_form'];
  const haystack = `${item.id} ${item.category} ${item.title}`;
  return MODULE_PATTERNS.filter(([, pattern]) => pattern.test(haystack)).map(([moduleId]) => moduleId);
}

export function getRouteEvidenceModuleIds(pack: RoutePack): readonly EvidenceModuleId[] {
  const modules = new Set<EvidenceModuleId>(pack.evidenceModuleIds ?? []);
  for (const item of pack.items) inferItemModules(item).forEach((moduleId) => modules.add(moduleId));
  return EVIDENCE_MODULE_IDS.filter((moduleId) => modules.has(moduleId));
}
