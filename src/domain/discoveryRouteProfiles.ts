import type {
  DiscoveryAssetId,
  DiscoveryGoalId,
  DiscoveryPlanningContextId,
  DiscoveryPreferenceId
} from './discoveryTypes';

/**
 * Lightweight semantic profile mapping a specific visa route to Discovery facts.
 *
 * Explicit machine-readable mapping only:
 * - NO string matching against VisaGuide text.
 * - NO generic rules engine or policy claims duplication.
 * - Constraint preferences only inform explanation notes, never downgrade relevance directly.
 */
export interface DiscoveryRouteProfile {
  readonly routeId: string;
  readonly directGoals: readonly DiscoveryGoalId[];
  readonly secondaryGoals: readonly DiscoveryGoalId[];
  readonly corePrerequisiteAssets: readonly DiscoveryAssetId[];
  readonly usefulSupportingAssets: readonly DiscoveryAssetId[];
  readonly directPlanningContexts: readonly DiscoveryPlanningContextId[];
  readonly compatiblePlanningContexts: readonly DiscoveryPlanningContextId[];
  readonly contextPreferences: readonly DiscoveryPreferenceId[];
  readonly constraintPreferences: readonly DiscoveryPreferenceId[];
}

export const NZ_STUDENT_ROUTE_PROFILE: DiscoveryRouteProfile = {
  routeId: 'nz-student-fee-paying',
  directGoals: ['study_degree'],
  secondaryGoals: [],
  corePrerequisiteAssets: ['school_offer'],
  usefulSupportingAssets: ['experience_foundation', 'family_support'],
  directPlanningContexts: [],
  compatiblePlanningContexts: [
    'short_term_experience',
    'finish_stage_then_decide',
    'keep_long_term_options',
    'long_term_residence',
    'unclear'
  ],
  contextPreferences: ['needs_work_rights', 'family_accompanied'],
  constraintPreferences: []
};

export const US_J1_ROUTE_PROFILE: DiscoveryRouteProfile = {
  routeId: 'us-j1-exchange-visitor',
  directGoals: ['exchange_training'],
  secondaryGoals: ['study_degree'],
  corePrerequisiteAssets: ['sponsor_invitation'],
  usefulSupportingAssets: ['experience_foundation', 'school_offer'],
  directPlanningContexts: [],
  compatiblePlanningContexts: [
    'short_term_experience',
    'finish_stage_then_decide',
    'keep_long_term_options',
    'unclear'
  ],
  contextPreferences: ['family_accompanied'],
  constraintPreferences: []
};

export const US_EB3_OTHER_WORKERS_ROUTE_PROFILE: DiscoveryRouteProfile = {
  routeId: 'us-eb3-other-workers',
  directGoals: ['work_career'],
  secondaryGoals: [],
  corePrerequisiteAssets: ['job_offer'],
  usefulSupportingAssets: ['experience_foundation'],
  directPlanningContexts: ['long_term_residence'],
  compatiblePlanningContexts: ['keep_long_term_options', 'long_term_residence'],
  contextPreferences: ['family_accompanied'],
  constraintPreferences: ['avoid_long_wait', 'low_sponsor_dependency']
};

export const PILOT_ROUTE_PROFILES: readonly DiscoveryRouteProfile[] = [
  NZ_STUDENT_ROUTE_PROFILE,
  US_J1_ROUTE_PROFILE,
  US_EB3_OTHER_WORKERS_ROUTE_PROFILE
];

const profileMap: ReadonlyMap<string, DiscoveryRouteProfile> = new Map(
  PILOT_ROUTE_PROFILES.map((p) => [p.routeId, p])
);

export function getRouteDiscoveryProfile(routeId: string): DiscoveryRouteProfile | undefined {
  return profileMap.get(routeId);
}
