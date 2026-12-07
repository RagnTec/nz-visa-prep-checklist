/**
 * Core contract for Visa Guides, China Context, Regional Overlays,
 * and structured route comparison facets.
 */

import type { RouteMaturity } from './routeMaturity';

export type RouteNature = 'nonimmigrant' | 'immigrant' | 'dual_intent_or_special';

export type {
  GuideMaturityStatus,
  PreparationMaturityStatus,
  RouteMaturity
} from './routeMaturity';

export type EvidenceLevel =
  | 'official_rule'
  | 'official_process'
  | 'verified_practice';

export interface GuideSource {
  readonly id: string;
  readonly title: string;
  readonly authority: string;
  readonly jurisdiction: string;
  readonly sourceType: string;
  readonly url: string;
  readonly lastVerified: string; // ISO date YYYY-MM-DD
  readonly evidenceLevel: EvidenceLevel;
}

export interface GuideParagraphBlock {
  readonly type: 'paragraph';
  readonly text: string;
  readonly sourceRefs?: readonly string[];
}

export interface GuideCalloutBlock {
  readonly type: 'callout';
  readonly calloutType: 'note' | 'tip' | 'warning' | 'constraint';
  readonly title?: string;
  readonly text: string;
  readonly sourceRefs?: readonly string[];
}

export interface GuideListBlock {
  readonly type: 'list';
  readonly items: readonly string[];
  readonly sourceRefs?: readonly string[];
}

export type GuideContentBlock =
  | GuideParagraphBlock
  | GuideCalloutBlock
  | GuideListBlock;

export interface GuideSection {
  readonly id: string;
  readonly title: string;
  readonly summary?: string;
  readonly blocks: readonly GuideContentBlock[];
  readonly sourceRefs?: readonly string[];
}

export interface GuideQuickOverview {
  readonly whatItIs: string;
  readonly typicalSituations: readonly string[];
  readonly keyPrerequisites: readonly string[];
  readonly importantConstraints: readonly string[];
}

export interface ChinaContextSection {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly applicability?: string;
  readonly blocks: readonly GuideContentBlock[];
  readonly sourceRefs?: readonly string[];
}

export type LocationBasis =
  | 'hukou'
  | 'residence'
  | 'employment'
  | 'study'
  | 'application'
  | 'planned_return'
  | 'document_origin';

export interface RegionalOverlay {
  readonly id: string;
  readonly title: string;
  readonly basis: LocationBasis;
  readonly region: string;
  readonly conditionSummary?: string;
  readonly effectSummary: string;
  readonly sourceRefs?: readonly string[];
}

export interface CompareFacets {
  readonly purpose: string;
  readonly temporaryOrImmigrant: 'temporary' | 'immigrant';
  readonly sponsorDependency: string;
  readonly employerDependency: string;
  readonly workRightsSummary: string;
  readonly familySummary: string;
  readonly quotaOrBulletinDependency: string;
  readonly statusTransitionSummary: string;
  readonly chinaRegionalSensitivity: string;
}

export interface RouteSnapshot {
  /** One-line plain-language explanation of what this visa route is */
  readonly oneLineExplanation: string;
  /** Common real-world reasons why users explore this route */
  readonly commonRealWorldReasons: readonly string[];
  /** Primary purposes this route serves */
  readonly primaryPurposes: readonly string[];
  /** Typical user profiles exploring this route */
  readonly typicalUserProfiles: readonly string[];
  /** Typical application or life scenarios */
  readonly typicalScenarios: readonly string[];
  /** Core prerequisites that must be met */
  readonly corePrerequisites: readonly string[];
  /** Key dependencies (school, sponsor, employer, family) */
  readonly keyDependencies: readonly string[];
  /** Route legal nature */
  readonly routeNature: RouteNature;
  /** What the route is primarily and immediately used for */
  readonly primaryCurrentUsage: string;
  /**
   * Separate neutral summary of possible longer-term planning context.
   * Kept separate from immediate purpose without implying guarantees or incompatibility.
   */
  readonly longerTermPlanningContext: string;
  /** Family member considerations (accompanying spouse, children, work rights) */
  readonly familyConsiderations: string;
  /** Major time, financial, or dependency constraints */
  readonly majorConstraintsSummary: string;
  /** China-mainland specific context summary */
  readonly chinaMainlandContextSummary: string;
  /** Conditions under which exploring this route is worthwhile */
  readonly whenToExplore: readonly string[];
  /** Conditions under which this route may currently be a lower-priority option */
  readonly whenMayBeLowerPriority: readonly string[];
  /** Key facts that still need verification or clarification */
  readonly factsToClarify: readonly string[];
  /** A few major early constraints users must understand upfront */
  readonly earlyMajorConstraints: readonly string[];
}

export interface DiscoverySignals {
  /** Relevant user goals matched by this route */
  readonly relevantUserGoals: readonly string[];
  /** Typical life stages where relevant */
  readonly typicalLifeStages?: readonly string[];
  /** Useful existing assets (school offer, employer offer, sponsor DS-2019, invitation) */
  readonly usefulExistingAssets: readonly string[];
  /** Hard prerequisites that must exist */
  readonly hardPrerequisites: readonly string[];
  /** Important user preferences aligned with this route */
  readonly importantPreferences?: readonly string[];
  /** Long-term goals this route might connect to (neutral, non-guaranteed) */
  readonly longerTermGoals: readonly string[];
  /** Facts that need explicit clarification during discovery */
  readonly factsToClarify: readonly string[];
  /** Signals that indicate this route is likely a mismatch */
  readonly mismatchSignals: readonly string[];
  /** Decision-changing constraints that alter route viability */
  readonly decisionChangingConstraints: readonly string[];
}

export interface VisaGuide {
  readonly routeId: string;
  readonly title: string;
  readonly shortTitle?: string;
  readonly countryOrRegion: string;
  readonly purposeTags: readonly string[];
  readonly routeNature: RouteNature;
  readonly maturity: RouteMaturity;
  readonly quickOverview: GuideQuickOverview;
  readonly sections: readonly GuideSection[];
  readonly chinaContext?: readonly ChinaContextSection[];
  readonly regionalOverlays?: readonly RegionalOverlay[];
  readonly sources: readonly GuideSource[];
  readonly compareFacets?: CompareFacets;
  readonly snapshot?: RouteSnapshot;
  readonly discovery?: DiscoverySignals;
}
