import type { ChecklistItem, ChecklistRule, ChecklistStatus, PreparationFieldStatus, SavedProject } from './types';
import type { RoutePack } from './route';
import { generateChecklist } from './checklist';
import { normalizeSurveyAnswers } from './answers';
import {
  deriveEffectiveChecklistStatuses,
  derivePreparationReadiness,
  getActivePreparationFields
} from './preparationReadiness';
import { getSourceReviewState } from './sourceReview';

export type PreparationStage =
  | 'route_selected'
  | 'questionnaire'
  | 'materials'
  | 'form_preparation'
  | 'review';

export interface PreparationFormSnapshot {
  readonly itemId: string;
  readonly title: string;
  readonly preparedCount: number;
  readonly inProgressCount: number;
  readonly needsReviewCount: number;
  readonly pendingCount: number;
  readonly notApplicableCount: number;
  readonly activeCount: number;
}

export interface PreparationSnapshot {
  readonly stage: PreparationStage;
  readonly surveyCompleted: boolean;
  readonly materialProfileIncomplete: boolean;
  readonly completedCount: number;
  readonly totalCount: number;
  readonly percent: number;
  readonly documentCompletedCount: number;
  readonly documentTotalCount: number;
  readonly formCompletedCount: number;
  readonly formTotalCount: number;
  readonly needsReviewCount: number;
  readonly unresolvedItemIds: readonly string[];
  readonly nextActionItemId?: string;
  readonly forms: readonly PreparationFormSnapshot[];
  readonly sourceReviewPendingCount: number;
}

export interface BuildPreparationSnapshotInput {
  readonly pack: RoutePack;
  readonly project?: SavedProject | null;
  readonly items?: readonly ChecklistItem[];
  readonly answers?: Record<string, unknown>;
  readonly statuses?: Record<string, ChecklistStatus>;
  readonly preparationFieldStatuses?: Record<string, PreparationFieldStatus>;
  readonly surveyCompleted?: boolean;
  readonly now?: Date;
}

export function isMaterialProfileIncomplete(
  pack: RoutePack,
  answers: Record<string, unknown>,
  surveyCompleted: boolean
): boolean {
  if (!surveyCompleted) return false;
  const effects = pack.evaluateEffects(normalizeSurveyAnswers(answers), { checklistGenerated: true });
  const derived = effects.answersForChecklist._effects;
  return Boolean(
    derived &&
    typeof derived === 'object' &&
    (derived as Record<string, unknown>).materialProfileIncomplete === true
  );
}

/**
 * Single runtime projection for Hub, workspace, official-form, and report progress.
 * Excludes inactive items/fields from denominators and never counts needs_review as complete.
 * Derived readiness does not imply evidence sufficiency or visa eligibility.
 */
export function buildPreparationSnapshot(input: BuildPreparationSnapshotInput): PreparationSnapshot {
  const answers = input.answers ?? input.project?.answers ?? {};
  const surveyCompleted = input.surveyCompleted ?? input.project?.surveyCompleted ?? Object.keys(answers).length > 0;
  const materialProfileIncomplete = isMaterialProfileIncomplete(input.pack, answers, surveyCompleted);
  const items = input.items ?? (
    surveyCompleted && !materialProfileIncomplete
      ? generateChecklist(
        input.pack.evaluateEffects(normalizeSurveyAnswers(answers), { checklistGenerated: true }).answersForChecklist,
        input.pack.items as ChecklistItem[],
        input.pack.rules as ChecklistRule[]
      )
      : []
  );
  const statuses = input.statuses ?? input.project?.statuses ?? {};
  const preparationFieldStatuses = input.preparationFieldStatuses ?? input.project?.preparationFieldStatuses;
  const effectiveStatuses = deriveEffectiveChecklistStatuses(
    [...items],
    statuses,
    preparationFieldStatuses,
    answers
  );
  const handled = (item: ChecklistItem) =>
    ['prepared', 'not_applicable'].includes(effectiveStatuses[item.id] ?? 'not_started');
  const completedCount = items.filter(handled).length;
  const documentItems = items.filter((item) => item.kind !== 'official_form');
  const documentCompletedCount = documentItems.filter(handled).length;
  const unresolvedItemIds = items.filter((item) => !handled(item)).map((item) => item.id);
  const needsReviewCount = items.filter((item) => effectiveStatuses[item.id] === 'needs_review').length;

  const forms: PreparationFormSnapshot[] = items
    .filter((item) => item.kind === 'official_form')
    .map((item) => {
      const readiness = derivePreparationReadiness(
        item.id,
        getActivePreparationFields(item, answers),
        preparationFieldStatuses,
        effectiveStatuses,
        [...items]
      );
      return {
        itemId: item.id,
        title: item.title,
        preparedCount: readiness.preparedCount,
        inProgressCount: readiness.inProgressCount,
        needsReviewCount: readiness.needsReviewCount ?? 0,
        pendingCount: readiness.pendingCount,
        notApplicableCount: readiness.notApplicableCount,
        activeCount: readiness.activeCount
      };
    });
  const formCompletedCount = forms.reduce((total, form) => total + form.preparedCount + form.notApplicableCount, 0);
  const formTotalCount = forms.reduce((total, form) => total + form.activeCount, 0);
  const pendingFormFields = forms.reduce(
    (total, form) => total + form.pendingCount + form.inProgressCount + form.needsReviewCount,
    0
  );

  let stage: PreparationStage = 'route_selected';
  if (surveyCompleted && !materialProfileIncomplete && items.length > 0) {
    if (unresolvedItemIds.length === 0) stage = 'review';
    else if (pendingFormFields > 0 && documentCompletedCount === documentItems.length) stage = 'form_preparation';
    else stage = 'materials';
  } else if (input.project || Object.keys(answers).length > 0 || surveyCompleted) {
    stage = 'questionnaire';
  }

  const priority: Record<ChecklistStatus, number> = {
    needs_review: 0,
    in_progress: 1,
    not_started: 2,
    prepared: 3,
    not_applicable: 3
  };
  const nextActionItemId = unresolvedItemIds.length > 0
    ? [...items]
      .sort((a, b) => priority[effectiveStatuses[a.id] ?? 'not_started'] - priority[effectiveStatuses[b.id] ?? 'not_started'])[0]?.id
    : undefined;
  const activeSourceIds = new Set(items.flatMap((item) => item.sourceIds));
  const now = input.now ?? new Date();
  const sourceReviewPendingCount = input.pack.sources.filter((source) =>
    activeSourceIds.has(source.id) && getSourceReviewState(source, input.pack.sourceReviewPolicy, now).state === 'needs_review'
  ).length;

  return {
    stage,
    surveyCompleted,
    materialProfileIncomplete,
    completedCount,
    totalCount: items.length,
    percent: items.length ? Math.round((completedCount / items.length) * 100) : 0,
    documentCompletedCount,
    documentTotalCount: documentItems.length,
    formCompletedCount,
    formTotalCount,
    needsReviewCount,
    unresolvedItemIds,
    nextActionItemId,
    forms,
    sourceReviewPendingCount
  };
}
