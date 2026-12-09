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
  readonly jurisdiction?: string;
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
  jurisdiction: 'nz',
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
  jurisdiction: 'us',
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
  jurisdiction: 'us',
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

const STANDARD_STUDY_PROFILE = (
  routeId: string,
  jurisdiction: string
): DiscoveryRouteProfile => ({
  routeId,
  jurisdiction,
  directGoals: ['study_degree'],
  secondaryGoals: [],
  corePrerequisiteAssets: ['school_offer'],
  usefulSupportingAssets: ['experience_foundation', 'family_support'],
  directPlanningContexts: [],
  compatiblePlanningContexts: [
    'finish_stage_then_decide',
    'keep_long_term_options',
    'unclear'
  ],
  contextPreferences: ['family_accompanied'],
  constraintPreferences: []
});

const STANDARD_VISIT_PROFILE = (
  routeId: string,
  jurisdiction: string,
  supportsFamilyVisit = false
): DiscoveryRouteProfile => ({
  routeId,
  jurisdiction,
  directGoals: ['tourism_visit', 'experience_living'],
  secondaryGoals: supportsFamilyVisit ? ['family_accompany'] : [],
  corePrerequisiteAssets: [],
  usefulSupportingAssets: ['family_support', 'experience_foundation'],
  directPlanningContexts: ['short_term_experience'],
  compatiblePlanningContexts: ['short_term_experience', 'unclear'],
  contextPreferences: [],
  constraintPreferences: []
});

const EMPLOYER_WORK_PROFILE = (
  routeId: string,
  jurisdiction: string
): DiscoveryRouteProfile => ({
  routeId,
  jurisdiction,
  directGoals: ['work_career'],
  secondaryGoals: [],
  corePrerequisiteAssets: ['job_offer'],
  usefulSupportingAssets: ['experience_foundation'],
  directPlanningContexts: ['finish_stage_then_decide', 'keep_long_term_options'],
  compatiblePlanningContexts: ['finish_stage_then_decide', 'keep_long_term_options', 'unclear'],
  contextPreferences: ['needs_work_rights', 'family_accompanied'],
  constraintPreferences: ['low_sponsor_dependency']
});

const POST_STUDY_WORK_PROFILE = (
  routeId: string,
  jurisdiction: string
): DiscoveryRouteProfile => ({
  routeId,
  jurisdiction,
  directGoals: ['work_career'],
  secondaryGoals: ['study_degree'],
  corePrerequisiteAssets: ['experience_foundation'],
  usefulSupportingAssets: ['school_offer'],
  directPlanningContexts: ['finish_stage_then_decide', 'keep_long_term_options'],
  compatiblePlanningContexts: ['finish_stage_then_decide', 'keep_long_term_options', 'unclear'],
  contextPreferences: ['needs_work_rights', 'low_sponsor_dependency'],
  constraintPreferences: []
});

export const ALL_DISCOVERY_ROUTE_PROFILES: readonly DiscoveryRouteProfile[] = [
  NZ_STUDENT_ROUTE_PROFILE,
  STANDARD_VISIT_PROFILE('nz-visitor', 'nz', true),
  STANDARD_STUDY_PROFILE('ca-study-permit', 'ca'),
  STANDARD_VISIT_PROFILE('ca-visitor', 'ca', false),
  STANDARD_VISIT_PROFILE('au-visitor', 'au', false),
  EMPLOYER_WORK_PROFILE('nz-aewv', 'nz'),
  {
    routeId: 'nz-china-working-holiday',
    jurisdiction: 'nz',
    directGoals: ['experience_living', 'work_career'],
    secondaryGoals: ['tourism_visit'],
    corePrerequisiteAssets: [],
    usefulSupportingAssets: ['experience_foundation'],
    directPlanningContexts: ['short_term_experience'],
    compatiblePlanningContexts: ['short_term_experience', 'finish_stage_then_decide', 'unclear'],
    contextPreferences: ['needs_work_rights', 'low_sponsor_dependency'],
    constraintPreferences: []
  },
  POST_STUDY_WORK_PROFILE('nz-post-study-work', 'nz'),
  EMPLOYER_WORK_PROFILE('ca-employer-specific-work-permit', 'ca'),
  STANDARD_STUDY_PROFILE('us-f1-student', 'us'),
  STANDARD_VISIT_PROFILE('us-b-visitor', 'us', true),
  STANDARD_VISIT_PROFILE('uk-standard-visitor', 'uk', true),
  STANDARD_STUDY_PROFILE('uk-student', 'uk'),
  STANDARD_STUDY_PROFILE('au-student-500', 'au'),
  POST_STUDY_WORK_PROFILE('ca-post-graduation-work-permit', 'ca'),
  STANDARD_VISIT_PROFILE('jp-short-term-tourism', 'jp', false),
  STANDARD_VISIT_PROFILE('fr-schengen-short-stay', 'fr', false),
  STANDARD_VISIT_PROFILE('ie-short-stay-tourist', 'ie', false),
  STANDARD_STUDY_PROFILE('ie-long-stay-study', 'ie'),
  {
    routeId: 'nz-partner-of-student-work',
    jurisdiction: 'nz',
    directGoals: ['family_accompany', 'work_career'],
    secondaryGoals: [],
    corePrerequisiteAssets: ['family_support'],
    usefulSupportingAssets: ['experience_foundation'],
    directPlanningContexts: [],
    compatiblePlanningContexts: ['finish_stage_then_decide', 'keep_long_term_options', 'unclear'],
    contextPreferences: ['needs_work_rights', 'family_accompanied'],
    constraintPreferences: []
  },
  {
    routeId: 'nz-dependent-child-student',
    jurisdiction: 'nz',
    directGoals: ['family_accompany', 'study_degree'],
    secondaryGoals: [],
    corePrerequisiteAssets: ['family_support'],
    usefulSupportingAssets: ['school_offer'],
    directPlanningContexts: [],
    compatiblePlanningContexts: ['finish_stage_then_decide', 'keep_long_term_options', 'unclear'],
    contextPreferences: ['family_accompanied'],
    constraintPreferences: []
  },
  US_J1_ROUTE_PROFILE,
  US_EB3_OTHER_WORKERS_ROUTE_PROFILE
];

const profileMap: ReadonlyMap<string, DiscoveryRouteProfile> = new Map(
  ALL_DISCOVERY_ROUTE_PROFILES.map((p) => [p.routeId, p])
);

export function getRouteDiscoveryProfile(routeId: string): DiscoveryRouteProfile | undefined {
  return profileMap.get(routeId);
}
