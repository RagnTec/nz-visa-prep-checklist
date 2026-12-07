import { useMemo, useState } from 'react';
import type {
  ChecklistItem,
  ChecklistStatus,
  PreparationFieldReadiness,
  PreparationFieldStatus
} from '../domain/types';
import {
  derivePreparationFieldState,
  derivePreparationReadiness,
  deriveRelatedStatusReconciliation,
  getActivePreparationFields,
  groupActivePreparationFields
} from '../domain/preparationReadiness';
import { buildPreparationFieldDomId, buildPreparationFieldKey } from '../domain/preparationFieldState';
import { useI18n } from '../i18n/LocaleContext';

const preparationStatusLabelsZh: Record<PreparationFieldReadiness, string> = {
  not_started: '未准备',
  in_progress: '准备中',
  prepared: '已准备',
  needs_review: '待复核',
  not_applicable: '不适用'
};

const preparationStatusLabelsEn: Record<PreparationFieldReadiness, string> = {
  not_started: 'Not Started',
  in_progress: 'In Progress',
  prepared: 'Prepared',
  needs_review: 'Needs Review',
  not_applicable: 'Not Applicable'
};

interface Props {
  item: ChecklistItem;
  answers: Record<string, unknown> | null | undefined;
  preparationFieldStatuses: Record<string, PreparationFieldStatus> | undefined;
  checklistItemStatuses?: Record<string, ChecklistStatus>;
  activeChecklistItems?: ChecklistItem[];
  onPreparationFieldStatusChange: (
    formItemId: string,
    fieldKey: string,
    status: PreparationFieldReadiness
  ) => void;
  itemsMap: Map<string, ChecklistItem>;
  onNavigateToSource?: (sourceItemId: string, fieldKey: string) => void;
  onConfirmRelatedItemStatusSync?: (
    sourceItemId: string,
    suggestedStatus: 'in_progress' | 'prepared'
  ) => void;
}

export function FormPreparationSection({
  item,
  answers,
  preparationFieldStatuses,
  checklistItemStatuses,
  activeChecklistItems,
  onPreparationFieldStatusChange,
  itemsMap,
  onNavigateToSource,
  onConfirmRelatedItemStatusSync
}: Props) {
  const { locale, messages, t } = useI18n();
  const preparationStatusLabels =
    locale === 'en' ? preparationStatusLabelsEn : preparationStatusLabelsZh;
  const checklistStatusDisplayLabels = messages.checklistStatus;
  const [dismissedSuggestions, setDismissedSuggestions] = useState<Set<string>>(new Set());

  const handleFieldStatusChange = (
    fieldKey: string,
    newStatus: PreparationFieldReadiness
  ) => {
    // Clear any previous dismissal suppressions for this specific field
    setDismissedSuggestions((prev) => {
      const prefix = `${item.id}:${fieldKey}:`;
      let hasMatch = false;
      for (const key of prev) {
        if (key.startsWith(prefix)) {
          hasMatch = true;
          break;
        }
      }
      if (!hasMatch) return prev;
      const next = new Set<string>();
      for (const key of prev) {
        if (!key.startsWith(prefix)) {
          next.add(key);
        }
      }
      return next;
    });

    onPreparationFieldStatusChange(item.id, fieldKey, newStatus);
  };

  const activeFields = useMemo(() => {
    return getActivePreparationFields(item, answers);
  }, [item, answers]);

  const readiness = useMemo(() => {
    return derivePreparationReadiness(
      item.id,
      activeFields,
      preparationFieldStatuses,
      checklistItemStatuses,
      activeChecklistItems
    );
  }, [item.id, activeFields, preparationFieldStatuses, checklistItemStatuses, activeChecklistItems]);

  const groups = useMemo(() => {
    return groupActivePreparationFields(activeFields);
  }, [activeFields]);

  if (activeFields.length === 0) {
    return null;
  }

  const needsReviewCount = readiness.needsReviewCount ?? 0;
  const summaryText =
    locale === 'en'
      ? needsReviewCount > 0
        ? `${needsReviewCount} need review`
        : readiness.pendingCount === 0 && readiness.inProgressCount === 0
        ? t('formPrepAllReady')
        : readiness.inProgressCount > 0
        ? `${readiness.preparedCount} prepared · ${readiness.inProgressCount} in progress · ${readiness.pendingCount} pending`
        : `${readiness.preparedCount} prepared · ${readiness.pendingCount} pending`
      : needsReviewCount > 0
      ? `有 ${needsReviewCount} 项待复核`
      : readiness.pendingCount === 0 && readiness.inProgressCount === 0
      ? t('formPrepAllReady')
      : readiness.inProgressCount > 0
      ? `已准备 ${readiness.preparedCount} 项 · 准备中 ${readiness.inProgressCount} 项 · 还有 ${readiness.pendingCount} 项待确认`
      : `已准备 ${readiness.preparedCount} 项 · 还有 ${readiness.pendingCount} 项待确认`;

  return (
    <section className="form-preparation-section" aria-label={t('formPrepTitle')}>
      <div className="preparation-header">
        <h3 className="preparation-title">{t('formPrepTitle')}</h3>
        <div
          className={`preparation-summary-badge ${
            needsReviewCount === 0 && readiness.pendingCount === 0 && readiness.inProgressCount === 0 ? 'is-ready' : 'has-pending'
          }`}
          aria-live="polite"
        >
          {summaryText}
        </div>
      </div>

      {item.guidanceDisclaimer ? (
        <p className="preparation-disclaimer">{item.guidanceDisclaimer}</p>
      ) : null}

      <div className="preparation-groups">
        {groups.map((group) => (
          <div key={group.name} className="preparation-group">
            <h4 className="preparation-group-title">{group.name}</h4>
            <div className="preparation-field-list">
              {group.fields.map((field) => {
                const fieldState = derivePreparationFieldState(
                  item.id,
                  field,
                  preparationFieldStatuses,
                  checklistItemStatuses,
                  activeChecklistItems
                );
                const inputId = `prep-field-${item.id}-${field.fieldKey}`;
                const rowDomId = buildPreparationFieldDomId(item.id, field.fieldKey);

                // Resolve readable source items with valid active items only
                const resolvedSources = (field.sourceItemIds ?? [])
                  .map((id) => {
                    const sourceItem = itemsMap.get(id);
                    return sourceItem ? { id, title: sourceItem.title } : null;
                  })
                  .filter((entry): entry is { id: string; title: string } => Boolean(entry));

                const derivedSourceTitles = fieldState.derivedFromItemIds
                  .map((id) => itemsMap.get(id)?.title)
                  .filter((title): title is string => Boolean(title));

                const isDerivedPrepared = fieldState.isDerived && fieldState.effectiveStatus === 'prepared';
                const isDerivedInProgress = fieldState.isDerived && fieldState.effectiveStatus === 'in_progress';

                // Derive status reconciliation (only for manual field status and active related items)
                const manualKey = buildPreparationFieldKey(item.id, field.fieldKey);
                const manualStatus = preparationFieldStatuses?.[manualKey]?.status;
                const relatedItemId = field.statusSyncSuggestion?.sourceItemId;
                const relatedItem = relatedItemId ? itemsMap.get(relatedItemId) : undefined;
                const relatedItemStatus: ChecklistStatus = relatedItem
                  ? (checklistItemStatuses?.[relatedItem.id] ?? 'not_started')
                  : 'not_started';
                const reconciliation = relatedItem
                  ? deriveRelatedStatusReconciliation(
                      field,
                      manualStatus,
                      relatedItemStatus
                    )
                  : null;

                const suppressionKey = reconciliation
                  ? `${item.id}:${field.fieldKey}:${reconciliation.itemId}:${reconciliation.fieldStatus}:${reconciliation.itemStatus}`
                  : null;
                const isDismissed = suppressionKey ? dismissedSuggestions.has(suppressionKey) : false;
                const showReconciliation = Boolean(reconciliation && !isDismissed);
                const relatedItemTitle = relatedItem ? relatedItem.title : '';

                return (
                  <div
                    key={field.fieldKey}
                    id={rowDomId}
                    tabIndex={-1}
                    className="preparation-field-row"
                  >
                    <div className="preparation-field-info">
                      <label htmlFor={inputId} className="preparation-field-label">
                        {field.label}
                      </label>
                      {field.hint ? (
                        <p className="preparation-field-hint">{field.hint}</p>
                      ) : null}
                      {resolvedSources.length > 0 ? (
                        <div className="preparation-field-source">
                          <span className="source-label">{t('formPrepSourceLabel')}</span>
                          <span className="source-links">
                            {resolvedSources.map((source, index) => (
                              <span key={source.id} className="source-link-item">
                                {index > 0 ? <span className="source-sep">{locale === 'en' ? ', ' : '、'}</span> : null}
                                {onNavigateToSource ? (
                                  <button
                                    type="button"
                                    className="source-nav-button"
                                    onClick={() => onNavigateToSource(source.id, field.fieldKey)}
                                    title={locale === 'en' ? `Jump to supporting item: ${source.title}` : `定位到材料：${source.title}`}
                                  >
                                    {source.title}
                                  </button>
                                ) : (
                                  <span className="source-nav-text">{source.title}</span>
                                )}
                              </span>
                            ))}
                          </span>
                        </div>
                      ) : null}
                      {isDerivedPrepared ? (
                        <p className="preparation-field-derived-notice">
                          <span className="derived-check">✓</span>{' '}
                          {t('formPrepDerivedPrepared')}
                          {derivedSourceTitles.length > 0 ? `（${derivedSourceTitles.join(locale === 'en' ? ', ' : '、')}）` : ''}
                        </p>
                      ) : null}
                      {isDerivedInProgress ? (
                        <p className="preparation-field-derived-notice notice-in-progress">
                          <span className="derived-dot">●</span>{' '}
                          {t('formPrepDerivedInProgress')}
                          {derivedSourceTitles.length > 0 ? `（${derivedSourceTitles.join(locale === 'en' ? ', ' : '、')}）` : ''}
                        </p>
                      ) : null}
                      {showReconciliation && reconciliation ? (
                        <div
                          className="preparation-status-sync-suggestion no-print"
                          role="region"
                          aria-label={t('formPrepSyncRegionAria')}
                        >
                          <div className="suggestion-text">
                            <span className="suggestion-title">{t('formPrepSyncTitle')}</span>
                            <span className="suggestion-details">
                              {locale === 'en'
                                ? `"${relatedItemTitle}" is ${checklistStatusDisplayLabels[reconciliation.itemStatus]}`
                                : `“${relatedItemTitle}”为「${checklistStatusDisplayLabels[reconciliation.itemStatus]}」`}
                              <span className="suggestion-sep"> · </span>
                              {locale === 'en'
                                ? `"${field.label}" is ${preparationStatusLabels[reconciliation.fieldStatus]}`
                                : `“${field.label}”为「${preparationStatusLabels[reconciliation.fieldStatus]}」`}
                            </span>
                          </div>
                          <div className="suggestion-actions">
                            {reconciliation.syncFieldTo ? (
                              <button
                                type="button"
                                className="suggestion-confirm-btn suggestion-field-sync-btn"
                                onClick={() => {
                                  handleFieldStatusChange(field.fieldKey, reconciliation.syncFieldTo!);
                                }}
                              >
                                {locale === 'en'
                                  ? `Set ${field.label} to ${preparationStatusLabels[reconciliation.syncFieldTo]}`
                                  : `将${field.label}同步为${preparationStatusLabels[reconciliation.syncFieldTo]}`}
                              </button>
                            ) : null}
                            {reconciliation.syncItemTo ? (
                              <button
                                type="button"
                                className="suggestion-confirm-btn suggestion-item-sync-btn"
                                onClick={() => {
                                  onConfirmRelatedItemStatusSync?.(reconciliation.itemId, reconciliation.syncItemTo!);
                                }}
                              >
                                {locale === 'en'
                                  ? `Set ${relatedItemTitle} to ${checklistStatusDisplayLabels[reconciliation.syncItemTo]}`
                                  : `将${relatedItemTitle}同步为${checklistStatusDisplayLabels[reconciliation.syncItemTo]}`}
                              </button>
                            ) : null}
                            <button
                              type="button"
                              className="suggestion-dismiss-btn"
                              onClick={() => {
                                if (suppressionKey) {
                                  setDismissedSuggestions((prev) => new Set(prev).add(suppressionKey));
                                }
                              }}
                            >
                              {t('formPrepKeepUnchanged')}
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>

                    <div className="preparation-field-control">
                      {fieldState.isDerived ? (
                        <span
                          className={`preparation-derived-badge badge-${fieldState.effectiveStatus}`}
                          aria-label={`${field.label} ${
                            isDerivedPrepared ? t('formPrepDerivedPrepared') : t('formPrepDerivedInProgress')
                          }`}
                        >
                          {preparationStatusLabels[fieldState.effectiveStatus]}
                        </span>
                      ) : (
                        <select
                          id={inputId}
                          className={`preparation-status-select status-${fieldState.effectiveStatus}`}
                          value={fieldState.effectiveStatus}
                          aria-label={locale === 'en' ? `${field.label} preparation status` : `${field.label} 准备状态`}
                          onChange={(e) => {
                            handleFieldStatusChange(
                              field.fieldKey,
                              e.target.value as PreparationFieldReadiness
                            );
                          }}
                        >
                          {Object.entries(preparationStatusLabels).map(([val, label]) => (
                            <option key={val} value={val}>
                              {label}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
