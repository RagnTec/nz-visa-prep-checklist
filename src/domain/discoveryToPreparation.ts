import type { DiscoveryAnswers } from './discoveryTypes';

export interface DiscoverySeedMappingResult {
  readonly seedAnswers: Record<string, unknown>;
  readonly mappedFields: readonly string[];
  readonly skippedConflicts: readonly string[];
}

function getNestedValue(record: Record<string, unknown> | null | undefined, path: string): unknown {
  if (!record) return undefined;
  let current: unknown = record;
  for (const part of path.split('.')) {
    if (!current || typeof current !== 'object' || !Object.prototype.hasOwnProperty.call(current, part)) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

function setNestedValue(target: Record<string, unknown>, path: string, value: unknown): void {
  const parts = path.split('.');
  let current = target;
  for (let i = 0; i < parts.length - 1; i++) {
    const key = parts[i];
    if (!current[key] || typeof current[key] !== 'object' || Array.isArray(current[key])) {
      current[key] = {};
    }
    current = current[key] as Record<string, unknown>;
  }
  current[parts[parts.length - 1]] = value;
}

interface ExplicitDiscoveryBinding {
  readonly routeId: string;
  readonly targetPath: string;
  readonly deriveValue: (answers: DiscoveryAnswers) => unknown;
}

const DISCOVERY_TO_PREP_BINDINGS: readonly ExplicitDiscoveryBinding[] = [
  {
    routeId: 'nz-student-fee-paying',
    targetPath: 'study.hasOffer',
    deriveValue: (answers) => {
      if (answers.existingAssets.includes('school_offer')) return true;
      if (answers.existingAssets.includes('no_concrete_opportunity')) return false;
      return undefined;
    }
  },
  {
    routeId: 'nz-visitor',
    targetPath: 'visit.primaryPurpose',
    deriveValue: (answers) => {
      if (answers.goals.includes('tourism_visit')) return 'tourism_holiday';
      if (answers.goals.includes('family_accompany')) return 'visiting_family_friends';
      return undefined;
    }
  },
  {
    routeId: 'ca-visitor',
    targetPath: 'scope.confirmedTouristPurpose',
    deriveValue: (answers) => (answers.goals.includes('tourism_visit') ? 'yes' : undefined)
  },
  {
    routeId: 'au-visitor',
    targetPath: 'scope.confirmedTouristPurpose',
    deriveValue: (answers) => (answers.goals.includes('tourism_visit') ? 'yes' : undefined)
  },
  {
    routeId: 'us-b-visitor',
    targetPath: 'scope.visitPurpose',
    deriveValue: (answers) => {
      if (answers.goals.includes('tourism_visit')) return 'tourism_or_vacation';
      if (answers.goals.includes('family_accompany')) return 'visit_friends_or_relatives';
      return undefined;
    }
  }
];

/**
 * Maps unambiguous Discovery answers to route-compatible initial preparation
 * answers without overwriting any conflicting non-empty existing answers.
 */
export function mapDiscoveryAnswersToRouteSeed(
  routeId: string,
  discoveryAnswers: DiscoveryAnswers,
  existingAnswers?: Record<string, unknown> | null
): DiscoverySeedMappingResult {
  const seedAnswers: Record<string, unknown> = {};
  const mappedFields: string[] = [];
  const skippedConflicts: string[] = [];

  for (const binding of DISCOVERY_TO_PREP_BINDINGS) {
    if (binding.routeId !== routeId) continue;
    const derived = binding.deriveValue(discoveryAnswers);
    if (derived === undefined) continue;

    const existing = getNestedValue(existingAnswers, binding.targetPath);
    if (existing !== undefined && existing !== null && existing !== '') {
      if (existing !== derived) {
        skippedConflicts.push(binding.targetPath);
      }
      continue;
    }

    setNestedValue(seedAnswers, binding.targetPath, derived);
    mappedFields.push(binding.targetPath);
  }

  return {
    seedAnswers,
    mappedFields,
    skippedConflicts
  };
}
