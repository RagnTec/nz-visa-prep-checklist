/**
 * Pure domain contract for user-side Discovery Questionnaire facts.
 * These structured answers represent user-stated goals, assets, practical preferences,
 * and planning context.
 *
 * Keep separate from route-side DiscoverySignals. G1C-3 connects them via explicit matching.
 */

export type DiscoveryGoalId =
  | 'study_degree'
  | 'work_career'
  | 'exchange_training'
  | 'family_accompany'
  | 'experience_living'
  | 'tourism_visit'
  | 'long_term_residence'
  | 'exploring_unclear';

export type DiscoveryAssetId =
  | 'school_offer'
  | 'job_offer'
  | 'sponsor_invitation'
  | 'family_support'
  | 'experience_foundation'
  | 'no_concrete_opportunity';

export type DiscoveryPreferenceId =
  | 'needs_work_rights'
  | 'family_accompanied'
  | 'low_sponsor_dependency'
  | 'avoid_long_wait'
  | 'no_strong_preference';

export type DiscoveryPlanningContextId =
  | 'short_term_experience'
  | 'finish_stage_then_decide'
  | 'keep_long_term_options'
  | 'long_term_residence'
  | 'unclear';

export interface DiscoveryAnswers {
  readonly goals: readonly DiscoveryGoalId[];
  readonly existingAssets: readonly DiscoveryAssetId[];
  readonly practicalPreferences: readonly DiscoveryPreferenceId[];
  readonly planningContext: DiscoveryPlanningContextId | null;
  readonly preferredJurisdictions?: readonly string[];
  readonly applicantPersonId?: string | null;
}

export function createEmptyDiscoveryAnswers(): DiscoveryAnswers {
  return {
    goals: [],
    existingAssets: [],
    practicalPreferences: [],
    planningContext: null,
    preferredJurisdictions: [],
    applicantPersonId: null
  };
}

export const CONCRETE_ASSET_IDS: readonly DiscoveryAssetId[] = [
  'school_offer',
  'job_offer',
  'sponsor_invitation'
];

/**
 * Pure helper to toggle goal selection with soft exclusivity for 'exploring_unclear'.
 */
export function toggleGoalSelection(
  current: readonly DiscoveryGoalId[],
  target: DiscoveryGoalId
): readonly DiscoveryGoalId[] {
  if (current.includes(target)) {
    return current.filter((id) => id !== target);
  }
  if (target === 'exploring_unclear') {
    return ['exploring_unclear'];
  }
  return [...current.filter((id) => id !== 'exploring_unclear'), target];
}

/**
 * Pure helper to toggle asset selection with exclusivity between
 * 'no_concrete_opportunity' and concrete opportunities (school, job, sponsor).
 */
export function toggleAssetSelection(
  current: readonly DiscoveryAssetId[],
  target: DiscoveryAssetId
): readonly DiscoveryAssetId[] {
  if (current.includes(target)) {
    return current.filter((id) => id !== target);
  }
  if (target === 'no_concrete_opportunity') {
    return current
      .filter((id) => !CONCRETE_ASSET_IDS.includes(id))
      .concat('no_concrete_opportunity');
  }
  if (CONCRETE_ASSET_IDS.includes(target)) {
    return current
      .filter((id) => id !== 'no_concrete_opportunity')
      .concat(target);
  }
  return [...current, target];
}

/**
 * Pure helper to toggle practical preference with exclusivity for 'no_strong_preference'.
 */
export function togglePreferenceSelection(
  current: readonly DiscoveryPreferenceId[],
  target: DiscoveryPreferenceId
): readonly DiscoveryPreferenceId[] {
  if (current.includes(target)) {
    return current.filter((id) => id !== target);
  }
  if (target === 'no_strong_preference') {
    return ['no_strong_preference'];
  }
  return [...current.filter((id) => id !== 'no_strong_preference'), target];
}
