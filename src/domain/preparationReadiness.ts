import type {
  ChecklistItem,
  ChecklistStatus,
  FormPreparationField,
  PreparationFieldReadiness,
  PreparationFieldStatus
} from './types';
import { conditionMatches } from './checklist';
import { buildPreparationFieldKey } from './preparationFieldState';

export interface PreparationReadinessSummary {
  preparedCount: number;
  inProgressCount: number;
  needsReviewCount?: number;
  pendingCount: number;
  notApplicableCount: number;
  activeCount: number;
  resolvedCount: number;
}

export interface ActivePreparationGroup {
  name: string;
  fields: FormPreparationField[];
}

export interface EffectivePreparationFieldState {
  effectiveStatus: PreparationFieldReadiness;
  isDerived: boolean;
  derivedFromItemIds: string[];
}

/**
 * Derives the effective readiness state of a single preparation field.
 *
 * Precedence:
 * 1. Manual 'not_applicable' has absolute precedence.
 * 2. Manual 'needs_review' blocks stale derived or manual completion.
 * 3. Derived 'prepared' precedes manual 'prepared'.
 * 4. Derived 'in_progress' precedes manual 'in_progress'.
 * 5. Otherwise the manual status is retained.
 */
export function derivePreparationFieldState(
  formItemId: string,
  field: FormPreparationField,
  preparationFieldStatuses: Record<string, PreparationFieldStatus> | undefined,
  checklistItemStatuses: Record<string, ChecklistStatus> | undefined,
  activeChecklistItems: ChecklistItem[] | undefined
): EffectivePreparationFieldState {
  const activeItemIdSet = new Set((activeChecklistItems ?? []).map((item) => item.id));
  const readinessSource = field.readinessSource;

  let derivedResult: { status: 'prepared' | 'in_progress'; itemIds: string[] } | null = null;

  if (readinessSource && readinessSource.itemIds.length > 0) {
    const mode = readinessSource.mode ?? 'any';

    if (mode === 'all') {
      const preparedItemIds: string[] = [];
      const activeProgressItemIds: string[] = [];

      const allPrepared = readinessSource.itemIds.every((id) => {
        const isPresent = activeItemIdSet.has(id);
        const status = checklistItemStatuses?.[id];
        if (isPresent && (status === 'prepared' || status === 'in_progress' || status === 'needs_review')) {
          activeProgressItemIds.push(id);
        }
        if (isPresent && status === 'prepared') {
          preparedItemIds.push(id);
          return true;
        }
        return false;
      });

      if (allPrepared) {
        derivedResult = { status: 'prepared', itemIds: preparedItemIds };
      } else if (activeProgressItemIds.length > 0) {
        derivedResult = { status: 'in_progress', itemIds: activeProgressItemIds };
      }
    } else {
      // mode === 'any'
      const preparedItemIds: string[] = [];
      const inProgressItemIds: string[] = [];

      for (const id of readinessSource.itemIds) {
        const isPresent = activeItemIdSet.has(id);
        const status = checklistItemStatuses?.[id];
        if (isPresent && status === 'prepared') {
          preparedItemIds.push(id);
        } else if (isPresent && (status === 'in_progress' || status === 'needs_review')) {
          inProgressItemIds.push(id);
        }
      }

      if (preparedItemIds.length > 0) {
        derivedResult = { status: 'prepared', itemIds: preparedItemIds };
      } else if (inProgressItemIds.length > 0) {
        derivedResult = { status: 'in_progress', itemIds: inProgressItemIds };
      }
    }
  }

  const key = buildPreparationFieldKey(formItemId, field.fieldKey);
  const manualStatus: PreparationFieldReadiness =
    preparationFieldStatuses?.[key]?.status ?? 'not_started';

  // Absolute priority 1: manual not_applicable cannot be overridden by derived or manual progress
  if (manualStatus === 'not_applicable') {
    return {
      effectiveStatus: 'not_applicable',
      isDerived: false,
      derivedFromItemIds: []
    };
  }

  // Priority 2: manual needs_review blocks stale derived or manual completion
  if (manualStatus === 'needs_review') {
    return {
      effectiveStatus: 'needs_review',
      isDerived: false,
      derivedFromItemIds: []
    };
  }

  // Priority 2: derived prepared
  if (derivedResult?.status === 'prepared') {
    return {
      effectiveStatus: 'prepared',
      isDerived: true,
      derivedFromItemIds: derivedResult.itemIds
    };
  }

  // Priority 3: manual prepared
  if (manualStatus === 'prepared') {
    return {
      effectiveStatus: 'prepared',
      isDerived: false,
      derivedFromItemIds: []
    };
  }

  // Priority 4: derived in_progress
  if (derivedResult?.status === 'in_progress') {
    return {
      effectiveStatus: 'in_progress',
      isDerived: true,
      derivedFromItemIds: derivedResult.itemIds
    };
  }

  // Priority 5 & 6: manual in_progress or fallback not_started
  return {
    effectiveStatus: manualStatus,
    isDerived: false,
    derivedFromItemIds: []
  };
}

/**
 * Filters preparation fields of an official form item based on current answers and `field.when`.
 * Inactive fields (when evaluate to false) are excluded from display and denominator.
 */
export function getActivePreparationFields(
  item: ChecklistItem,
  answers: Record<string, unknown> | null | undefined
): FormPreparationField[] {
  const fields = item.preparationFields;
  if (!fields || fields.length === 0) {
    return [];
  }
  const safeAnswers = answers ?? {};
  return fields.filter((field) => {
    if (!field.when) return true;
    return conditionMatches(field.when, safeAnswers);
  });
}

/**
 * Calculates runtime readiness counters for active preparation fields using effective readiness.
 * Not persisted to storage; derived strictly at runtime.
 */
export function derivePreparationReadiness(
  formItemId: string,
  activeFields: FormPreparationField[],
  preparationFieldStatuses: Record<string, PreparationFieldStatus> | undefined,
  checklistItemStatuses?: Record<string, ChecklistStatus>,
  activeChecklistItems?: ChecklistItem[]
): PreparationReadinessSummary {
  let preparedCount = 0;
  let inProgressCount = 0;
  let needsReviewCount = 0;
  let pendingCount = 0;
  let notApplicableCount = 0;

  for (const field of activeFields) {
    const { effectiveStatus } = derivePreparationFieldState(
      formItemId,
      field,
      preparationFieldStatuses,
      checklistItemStatuses,
      activeChecklistItems
    );

    if (effectiveStatus === 'prepared') {
      preparedCount++;
    } else if (effectiveStatus === 'in_progress') {
      inProgressCount++;
    } else if (effectiveStatus === 'needs_review') {
      needsReviewCount++;
    } else if (effectiveStatus === 'not_applicable') {
      notApplicableCount++;
    } else {
      pendingCount++;
    }
  }

  return {
    preparedCount,
    inProgressCount,
    needsReviewCount,
    pendingCount,
    notApplicableCount,
    activeCount: activeFields.length,
    resolvedCount: preparedCount + notApplicableCount
  };
}

/**
 * Groups active preparation fields by their `group` attribute.
 * Fields without group are placed in a neutral default group ("基本信息").
 */
export function groupActivePreparationFields(
  activeFields: FormPreparationField[]
): ActivePreparationGroup[] {
  const groupMap = new Map<string, FormPreparationField[]>();

  for (const field of activeFields) {
    const groupName = field.group?.trim() || '基本信息';
    let list = groupMap.get(groupName);
    if (!list) {
      list = [];
      groupMap.set(groupName, list);
    }
    list.push(field);
  }

  const result: ActivePreparationGroup[] = [];
  for (const [name, fields] of groupMap.entries()) {
    result.push({ name, fields });
  }
  return result;
}

/**
 * Derives external ChecklistStatus for an official form item from its active preparation field readiness.
 * Pure deterministic roll-up:
 * - activeCount === 0 || (resolvedCount === 0 && inProgressCount === 0) -> 'not_started'
 * - resolvedCount === activeCount -> 'prepared'
 * - otherwise (any preparation activity exists) -> 'in_progress'
 */
export function deriveOfficialFormChecklistStatus(
  readiness: PreparationReadinessSummary
): ChecklistStatus {
  if ((readiness.needsReviewCount ?? 0) > 0) {
    return 'needs_review';
  }
  if (readiness.activeCount === 0 || (readiness.resolvedCount === 0 && readiness.inProgressCount === 0)) {
    return 'not_started';
  }
  if (readiness.resolvedCount === readiness.activeCount) {
    return 'prepared';
  }
  return 'in_progress';
}

/**
 * Derives runtime effective checklist statuses for all items in a checklist.
 * - Ordinary items (kind !== 'official_form'): uses raw persisted status (or 'not_started')
 * - Official forms (kind === 'official_form'): derives status from active preparation field readiness
 *
 * Single shared pure domain projection for UI progress, cards, filters, and context bar.
 */
export function deriveEffectiveChecklistStatuses(
  items: ChecklistItem[],
  rawStatuses: Record<string, ChecklistStatus> | undefined,
  preparationFieldStatuses: Record<string, PreparationFieldStatus> | undefined,
  answers: Record<string, unknown> | null | undefined
): Record<string, ChecklistStatus> {
  const result: Record<string, ChecklistStatus> = { ...rawStatuses };
  for (const item of items) {
    if (item.kind === 'official_form' && item.preparationFields?.length) {
      const activeFields = getActivePreparationFields(item, answers);
      const readiness = derivePreparationReadiness(
        item.id,
        activeFields,
        preparationFieldStatuses,
        rawStatuses,
        items
      );
      result[item.id] = deriveOfficialFormChecklistStatus(readiness);
    } else if (!(item.id in result)) {
      result[item.id] = 'not_started';
    }
  }
  return result;
}

export interface RelatedStatusReconciliation {
  itemId: string;
  itemStatus: ChecklistStatus;
  fieldStatus: PreparationFieldReadiness;
  syncItemTo?: 'in_progress' | 'prepared';
  syncFieldTo?: 'not_started' | 'in_progress';
}

export type RelatedItemStatusSuggestion = RelatedStatusReconciliation;

/**
 * Phase C2e.3: Derives bidirectional status reconciliation between a PreparationField
 * and its explicitly configured related ChecklistItem.
 *
 * Rules:
 * - Only evaluated if field has statusSyncSuggestion configured with a valid sourceItemId.
 * - Only compares explicit manual status ('in_progress' or 'prepared').
 *   (Derived-only fields, missing manual statuses, 'not_started', or 'not_applicable' never trigger reconciliation).
 * - Protected states: if item is 'needs_review', 'not_applicable', or 'prepared' -> null.
 * - Protected field state: if field manual status is 'not_applicable' -> null.
 * - Field -> Item forward-only allowed directions:
 *   - manual 'in_progress' + item 'not_started' -> syncItemTo: 'in_progress'
 *   - manual 'prepared' + item 'not_started' | 'in_progress' -> syncItemTo: 'prepared'
 *   - Filtered by field.statusSyncSuggestion.allowedTargetStatuses.
 * - Item -> Field allowed directions:
 *   - item 'not_started' + field 'in_progress' | 'prepared' -> syncFieldTo: 'not_started'
 *   - item 'in_progress' + field 'prepared' -> syncFieldTo: 'in_progress'
 * - If neither syncItemTo nor syncFieldTo is viable -> returns null.
 */
export function deriveRelatedStatusReconciliation(
  field: FormPreparationField,
  manualStatus: PreparationFieldReadiness | undefined,
  relatedItemStatus: ChecklistStatus
): RelatedStatusReconciliation | null {
  const suggestionConfig = field.statusSyncSuggestion;
  if (!suggestionConfig || !suggestionConfig.sourceItemId) {
    return null;
  }

  // Reconciliation only evaluates explicit manual status of in_progress or prepared
  if (!manualStatus || manualStatus === 'not_started' || manualStatus === 'needs_review' || manualStatus === 'not_applicable') {
    return null;
  }

  // Protected states: if item is needs_review, not_applicable, or prepared -> no reconciliation
  if (
    relatedItemStatus === 'needs_review' ||
    relatedItemStatus === 'not_applicable' ||
    relatedItemStatus === 'prepared'
  ) {
    return null;
  }

  // If already matching (e.g. in_progress === in_progress) -> no reconciliation
  if (manualStatus === relatedItemStatus) {
    return null;
  }

  let syncItemTo: 'in_progress' | 'prepared' | undefined;
  let syncFieldTo: 'not_started' | 'in_progress' | undefined;

  // 1. Field -> Item forward-only allowed directions
  if (manualStatus === 'in_progress') {
    if (relatedItemStatus === 'not_started') {
      syncItemTo = 'in_progress';
    }
  } else if (manualStatus === 'prepared') {
    if (relatedItemStatus === 'not_started' || relatedItemStatus === 'in_progress') {
      syncItemTo = 'prepared';
    }
  }

  // Filter syncItemTo by allowedTargetStatuses if configured
  if (syncItemTo) {
    const allowedStatuses = suggestionConfig.allowedTargetStatuses ?? ['in_progress', 'prepared'];
    if (!allowedStatuses.includes(syncItemTo)) {
      syncItemTo = undefined;
    }
  }

  // 2. Item -> Field allowed directions
  if (relatedItemStatus === 'not_started') {
    if (manualStatus === 'in_progress' || manualStatus === 'prepared') {
      syncFieldTo = 'not_started';
    }
  } else if (relatedItemStatus === 'in_progress') {
    if (manualStatus === 'prepared') {
      syncFieldTo = 'in_progress';
    }
  }

  if (!syncItemTo && !syncFieldTo) {
    return null;
  }

  return {
    itemId: suggestionConfig.sourceItemId,
    itemStatus: relatedItemStatus,
    fieldStatus: manualStatus,
    syncItemTo,
    syncFieldTo
  };
}

export const deriveRelatedItemStatusSuggestion = deriveRelatedStatusReconciliation;
