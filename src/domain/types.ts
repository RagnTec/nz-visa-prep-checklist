export type ChecklistStatus = 'not_started' | 'in_progress' | 'prepared' | 'needs_review' | 'not_applicable';
export type RuleEvaluation = true | false | 'unknown';

export const CURRENT_SAVED_PROJECT_SCHEMA_VERSION = 7;

export type RequirementType =
  | 'usually_required'
  | 'answer_dependent'
  | 'recommended_supporting'
  | 'may_be_requested'
  | 'genuine_intentions_support'
  | 'product_organisation_guidance';

export type EvidenceLayer =
  | 'inz_visa'
  | 'ircc_visa'
  | 'au_home_affairs_visa'
  | 'us_dos_visa'
  | 'us_ice_sevp'
  | 'ukvi_visa'
  | 'jp_mofa_visa'
  | 'fr_france_visas'
  | 'ie_irish_immigration'
  | 'product_guidance';

export interface OfficialSource {
  id: string;
  title: string;
  publisher: string;
  url: string;
  /** Date the source record was entered or last checked for existence. */
  checkedAt: string;
  /** Optional explicit record-entry date, kept separate from policy verification. */
  recordedAt?: string;
  /** Actual policy verification date; absence must not be treated as verified. */
  verifiedAt?: string;
  reviewStatus?: 'stored' | 'reviewed' | 'needs_review';
}

export interface ChecklistGuidanceBlock {
  id: string;
  title: string;
  steps: string[];
}

export interface ConditionalChecklistGuidanceBlock extends ChecklistGuidanceBlock {
  when: RuleExpression;
}

export type ChecklistItemKind =
  | 'document'
  | 'official_form'
  | 'task';

export interface FormRelation {
  /** Target official form checklist item ID (must have kind: 'official_form') */
  formItemId: string;
  /** Role of this item with respect to the official form */
  role:
    | 'reference'
    | 'upload_attachment'
    | 'generated_output';
  /** Optional timing indication when officially specified */
  timing?:
    | 'before_submit'
    | 'during_fill'
    | 'at_submission'
    | 'post_submission'
    | 'on_request';
}

export interface FormPreparationField {
  /** Stable field key within the form context, e.g. "sevisId" */
  fieldKey: string;
  /** Human-readable label in Chinese, e.g. "SEVIS 编号" */
  label: string;
  /** Optional group name, e.g. "学术信息" */
  group?: string;
  /** Optional canonical fact key reference */
  factKey?: string;
  /** ChecklistItem IDs that serve as evidence/source for this field */
  sourceItemIds?: string[];
  /** Objective finding/filling hint */
  hint?: string;
  /** Optional conditional activation rule */
  when?: RuleExpression;
  /** Optional checklist items whose prepared status satisfies this field */
  readinessSource?: {
    itemIds: string[];
    mode?: 'any' | 'all';
  };
  /** Optional suggestion contract for syncing manual field status to a related checklist item upon user confirmation */
  statusSyncSuggestion?: {
    sourceItemId: string;
    allowedTargetStatuses?: Array<'in_progress' | 'prepared'>;
  };
}

export type PreparationFieldReadiness =
  | 'not_started'
  | 'in_progress'
  | 'prepared'
  | 'needs_review'
  | 'not_applicable';

export interface PreparationFieldStatus {
  /** Readiness status of this preparation field */
  status: PreparationFieldReadiness;
  /** The specific source item ID chosen by user, if applicable */
  sourceItemId?: string;
  /** Local-only user memo (must NOT store canonical sensitive fact values) */
  memo?: string;
}

export interface ChecklistItem {
  id: string;
  category: string;
  title: string;
  requirementType: RequirementType;
  evidenceLayer: EvidenceLayer;
  why: string;
  steps: string[];
  requiredFields?: string[];
  preferredFormat?: string;
  commonMistakes?: string[];
  warnings?: string[];
  guidanceDisclaimer?: string;
  guidanceBlocks?: ChecklistGuidanceBlock[];
  conditionalGuidanceBlocks?: ConditionalChecklistGuidanceBlock[];
  sourceIds: string[];
  defaultIncluded?: boolean;
  /** Classification of item: defaults to 'document' if omitted */
  kind?: ChecklistItemKind;
  /** Relationships to official forms */
  formRelations?: FormRelation[];
  /** Information fields required to prepare when kind === 'official_form' */
  preparationFields?: FormPreparationField[];
}

export interface AtomicRuleCondition {
  field: string;
  operator: 'equals' | 'not_equals' | 'in' | 'truthy' | 'contains';
  value?: unknown;
}

export interface AllRuleExpression {
  all: RuleExpression[];
}

export interface AnyRuleExpression {
  any: RuleExpression[];
}

export interface NotRuleExpression {
  not: RuleExpression;
}

export type RuleExpression = AtomicRuleCondition | AllRuleExpression | AnyRuleExpression | NotRuleExpression;

export interface ChecklistRule {
  id: string;
  when: RuleExpression;
  addChecklistItems: string[];
}

import type { ReusedFactStates } from './applicationFactMaterialization';

export interface InactiveChecklistState {
  readonly itemIds: readonly string[];
  readonly fieldKeys: readonly string[];
}

export interface SavedProject {
  [key: string]: unknown;
  id: string;
  routeId?: string;
  schemaVersion?: number;
  surveyCompleted?: boolean;
  answers: Record<string, unknown>;
  statuses: Record<string, ChecklistStatus>;
  updatedAt: string;
  reusedFactStates?: ReusedFactStates;
  /** Readiness states of form preparation fields keyed by `<formItemId>::<fieldKey>` */
  preparationFieldStatuses?: Record<string, PreparationFieldStatus>;
  /** Persisted invalidation markers; inactive history remains in the status maps above. */
  inactiveChecklistState?: InactiveChecklistState;
}
