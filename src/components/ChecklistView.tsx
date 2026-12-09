import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  ChecklistItem,
  ChecklistStatus,
  EvidenceLayer,
  OfficialSource,
  PreparationFieldReadiness,
  PreparationFieldStatus,
  RequirementType
} from '../domain/types';
import { getSavedScrollPosition, setSavedScrollPosition } from '../storage/uiScroll';
import type { RoutePack } from '../domain/route';
import { TrialDisclosure } from './TrialDisclosure';
import { FormPreparationSection } from './FormPreparationSection';
import { PromptPreparationSection } from './PromptPreparationSection';
import { PreparationReportView } from './PreparationReportView';
import {
  deriveEffectiveChecklistStatuses
} from '../domain/preparationReadiness';
import { buildPreparationSnapshot } from '../domain/preparationSnapshot';
import { getSourceReviewState } from '../domain/sourceReview';
import {
  evaluateProgressiveRecommendations,
  getRouteQuestionInventory,
  type PreparationMode
} from '../domain/progressivePreparation';
import {
  buildChecklistItemDomId,
  buildPreparationFieldDomId
} from '../domain/preparationFieldState';
import { useI18n } from '../i18n/LocaleContext';
import { hasUntranslatedRouteContent, localizeRouteText } from '../i18n/routeContent';
import {
  formatPreparationStage,
  statusLabels,
  requirementLabels,
  evidenceLayerLabels
} from '../i18n';

export { statusLabels, requirementLabels, evidenceLayerLabels };

export type PrimaryRequirementLabel = '核心要求' | '按情况要求' | '建议核对' | '建议准备';

export function getPrimaryRequirementLabel(item: ChecklistItem): PrimaryRequirementLabel {
  if (item.evidenceLayer === 'product_guidance') {
    return '建议核对';
  }
  if (item.requirementType === 'recommended_supporting') {
    return requirementLabels.recommended_supporting as PrimaryRequirementLabel;
  }
  if (
    item.requirementType === 'usually_required' ||
    item.id === 'study.offer.pending' ||
    item.id === 'study.tuitionReceipt'
  ) {
    return '核心要求';
  }
  return '按情况要求';
}

function getCardVisualClass(primaryLabel: PrimaryRequirementLabel): string {
  switch (primaryLabel) {
    case '核心要求':
      return 'card-core';
    case '按情况要求':
      return 'card-conditional';
    case '建议核对':
      return 'card-guidance';
    case '建议准备':
      return 'card-recommended';
  }
}

function getChipVisualClass(primaryLabel: PrimaryRequirementLabel): string {
  switch (primaryLabel) {
    case '核心要求':
      return 'chip-core';
    case '按情况要求':
      return 'chip-conditional';
    case '建议核对':
      return 'chip-guidance';
    case '建议准备':
      return 'chip-recommended';
  }
}

export function getStatusVisualClass(status: ChecklistStatus): string {
  switch (status) {
    case 'not_started':
      return 'status-not-started';
    case 'in_progress':
      return 'status-in-progress';
    case 'needs_review':
      return 'status-needs-review';
    case 'prepared':
      return 'status-prepared';
    case 'not_applicable':
      return 'status-not-applicable';
  }
}

interface SourceNavigationContext {
  originFormItemId: string;
  originFieldKey: string;
  targetItemId: string;
  view: 'source' | 'origin';
}

interface Props {
  items: ChecklistItem[];
  statuses: Record<string, ChecklistStatus>;
  sources: OfficialSource[];
  onStatusChange: (id: string, status: ChecklistStatus) => void;
  onRestart: () => void;
  onExport: () => void;
  answers?: Record<string, unknown> | null;
  preparationFieldStatuses?: Record<string, PreparationFieldStatus>;
  onPreparationFieldStatusChange?: (
    formItemId: string,
    fieldKey: string,
    status: PreparationFieldReadiness
  ) => void;
  isNewGeneration?: boolean;
  projectId?: string;
  eyebrow?: string;
  authorityName?: string;
  disclaimerFooter?: string;
  applicantDisplayName?: string;
  onViewProfile?: () => void;
  onViewHub?: () => void;
  routePack?: RoutePack;
  onOpenQuestionnaire?: (mode: PreparationMode, focusField?: string) => void;
}

export function ChecklistView({
  items,
  statuses,
  sources,
  onStatusChange,
  onRestart,
  onExport,
  answers,
  preparationFieldStatuses,
  onPreparationFieldStatusChange,
  isNewGeneration = false,
  projectId = 'default',
  eyebrow = '签证材料准备',
  authorityName = '相关官方机构',
  disclaimerFooter = '本工具不评估签证资格或申请风险，不预测申请结果，不判断哪些信息应披露或省略，也不会替你生成说明信。请以当前官方指引和在线申请要求为准；如需结合个人情况获得移民建议，请咨询持牌移民顾问或依法可提供相关建议的人士。',
  applicantDisplayName,
  onViewProfile,
  onViewHub,
  routePack,
  onOpenQuestionnaire
}: Props) {
  const { locale, messages, t } = useI18n();
  const rootRef = useRef<HTMLElement>(null);
  const printStateRef = useRef<Array<{ element: HTMLDetailsElement; open: boolean }> | null>(null);
  const hasInitializedScroll = useRef(false);

  const progressive = useMemo(
    () => (routePack ? evaluateProgressiveRecommendations(answers ?? {}, routePack, locale) : null),
    [answers, routePack, locale]
  );
  const routeQuestionInventory = useMemo(
    () => (routePack ? getRouteQuestionInventory(routePack) : null),
    [routePack]
  );

  const [selectedRequirement, setSelectedRequirement] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [sourceNavContext, setSourceNavContext] = useState<SourceNavigationContext | null>(null);
  const [activeTaskItemId, setActiveTaskItemId] = useState<string | null>(null);
  const [activeDraftItemId, setActiveDraftItemId] = useState<string | null>(null);
  const [isReportOpen, setIsReportOpen] = useState(false);

  const effectiveStatuses = useMemo(() => {
    return deriveEffectiveChecklistStatuses(items, statuses, preparationFieldStatuses, answers);
  }, [items, statuses, preparationFieldStatuses, answers]);

  const snapshot = useMemo(() => {
    if (routePack) {
      return buildPreparationSnapshot({
        pack: routePack,
        items,
        answers: answers ?? {},
        statuses,
        preparationFieldStatuses,
        surveyCompleted: true
      });
    }
    const isComplete = (item: ChecklistItem) => {
      const s = effectiveStatuses[item.id] ?? 'not_started';
      return s === 'prepared' || s === 'not_applicable';
    };
    const docItems = items.filter((item) => item.kind !== 'official_form');
    const needsReviewCount = items.filter(
      (item) => (effectiveStatuses[item.id] ?? 'not_started') === 'needs_review'
    ).length;
    const completedCount = items.filter(isComplete).length;
    const totalCount = items.length;
    const unresolved = items.filter((item) => !isComplete(item)).map((item) => item.id);
    return {
      stage: totalCount > 0 && completedCount === totalCount ? ('review' as const) : ('materials' as const),
      surveyCompleted: true,
      materialProfileIncomplete: false,
      completedCount,
      totalCount,
      percent: totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0,
      documentCompletedCount: docItems.filter(isComplete).length,
      documentTotalCount: docItems.length,
      formCompletedCount: 0,
      formTotalCount: 0,
      needsReviewCount,
      unresolvedItemIds: unresolved,
      nextActionItemId: unresolved[0],
      forms: [],
      sourceReviewPendingCount: 0
    };
  }, [routePack, items, answers, statuses, preparationFieldStatuses, effectiveStatuses]);

  const complete = snapshot.completedCount;
  const sourceMap = new Map(sources.map((source) => [source.id, source]));
  const itemsMap = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
  const showFallbackNotice = routePack ? hasUntranslatedRouteContent(routePack, locale) : false;

  const jumpToItem = (targetItemId: string) => {
    setActiveTaskItemId(targetItemId);
    setTimeout(() => {
      const targetDomId = buildChecklistItemDomId(targetItemId);
      const targetElement = document.getElementById(targetDomId) as HTMLDetailsElement | null;
      if (targetElement) {
        targetElement.open = true;
        if (typeof targetElement.scrollIntoView === 'function') {
          targetElement.scrollIntoView({ block: 'center', behavior: 'auto' });
        }
        const summary = targetElement.querySelector('summary');
        if (summary && typeof summary.focus === 'function') {
          summary.focus();
        }
      }
    }, 0);
  };

  // 1. Initial scroll positioning & scroll restoration
  useEffect(() => {
    if (hasInitializedScroll.current) return;
    hasInitializedScroll.current = true;

    if (isNewGeneration) {
      if (typeof window !== 'undefined') {
        try {
          window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        } catch {
          window.scrollTo(0, 0);
        }
      }
    } else {
      const savedTop = getSavedScrollPosition(projectId);
      if (savedTop !== null && savedTop > 0 && typeof window !== 'undefined') {
        window.requestAnimationFrame(() => {
          try {
            window.scrollTo({ top: savedTop, left: 0, behavior: 'instant' });
          } catch {
            window.scrollTo(0, savedTop);
          }
        });
      }
    }
  }, [isNewGeneration, projectId]);

  // 2. Continuous scroll position persistence (throttled)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    let frameId: number | null = null;
    const handleScroll = () => {
      if (frameId !== null) return;
      frameId = window.requestAnimationFrame(() => {
        frameId = null;
        setSavedScrollPosition(window.scrollY, projectId);
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (frameId !== null) window.cancelAnimationFrame(frameId);
    };
  }, [projectId]);

  // 3. Print expansion & restoration
  useEffect(() => {
    const expandDetailsForPrint = () => {
      if (!rootRef.current || printStateRef.current) return;
      const details = Array.from(
        rootRef.current.querySelectorAll<HTMLDetailsElement>('details.checklist-item')
      );
      printStateRef.current = details.map((element) => ({ element, open: element.open }));
      details.forEach((element) => {
        element.open = true;
      });
    };
    const restoreDetailsAfterPrint = () => {
      printStateRef.current?.forEach(({ element, open }) => {
        element.open = open;
      });
      printStateRef.current = null;
    };

    window.addEventListener('beforeprint', expandDetailsForPrint);
    window.addEventListener('afterprint', restoreDetailsAfterPrint);
    return () => {
      window.removeEventListener('beforeprint', expandDetailsForPrint);
      window.removeEventListener('afterprint', restoreDetailsAfterPrint);
      restoreDetailsAfterPrint();
    };
  }, []);

  // 4. Filtering visible items (with sourceNav target/origin inclusion)
  const matchesCurrentFilter = (item: ChecklistItem): boolean => {
    const primaryLabel = getPrimaryRequirementLabel(item);
    if (selectedRequirement !== 'all' && primaryLabel !== selectedRequirement) {
      return false;
    }
    const status = effectiveStatuses[item.id] ?? 'not_started';
    if (selectedStatus !== 'all' && status !== selectedStatus) {
      return false;
    }
    return true;
  };

  const visibleItems = useMemo(() => {
    const filtered = items.filter(matchesCurrentFilter);
    if (sourceNavContext) {
      if (
        sourceNavContext.view === 'source' &&
        !filtered.some((i) => i.id === sourceNavContext.targetItemId)
      ) {
        const forcedTarget = itemsMap.get(sourceNavContext.targetItemId);
        if (forcedTarget) filtered.push(forcedTarget);
      }
      if (!filtered.some((i) => i.id === sourceNavContext.originFormItemId)) {
        const forcedOrigin = itemsMap.get(sourceNavContext.originFormItemId);
        if (forcedOrigin) filtered.push(forcedOrigin);
      }
    }
    if (activeTaskItemId && !filtered.some((i) => i.id === activeTaskItemId)) {
      const forcedActive = itemsMap.get(activeTaskItemId);
      if (forcedActive) filtered.push(forcedActive);
    }
    return filtered;
  }, [items, effectiveStatuses, selectedRequirement, selectedStatus, sourceNavContext, activeTaskItemId, itemsMap]);

  const groupedVisible = useMemo(() => {
    return visibleItems.reduce<Record<string, ChecklistItem[]>>((groups, item) => {
      (groups[item.category] ??= []).push(item);
      return groups;
    }, {});
  }, [visibleItems]);

  const hasActiveFilter = selectedRequirement !== 'all' || selectedStatus !== 'all';

  const nextActionItem = useMemo(() => {
    if (!hasActiveFilter) {
      return snapshot.nextActionItemId ? itemsMap.get(snapshot.nextActionItemId) : undefined;
    }
    const priority: Record<ChecklistStatus, number> = {
      needs_review: 0,
      in_progress: 1,
      not_started: 2,
      prepared: 3,
      not_applicable: 3
    };
    const eligible = items
      .filter(matchesCurrentFilter)
      .filter((item) => {
        const status = effectiveStatuses[item.id] ?? 'not_started';
        return status !== 'prepared' && status !== 'not_applicable';
      })
      .sort(
        (a, b) =>
          priority[effectiveStatuses[a.id] ?? 'not_started'] -
          priority[effectiveStatuses[b.id] ?? 'not_started']
      );
    return eligible[0];
  }, [hasActiveFilter, snapshot.nextActionItemId, itemsMap, items, effectiveStatuses, selectedRequirement, selectedStatus]);

  const expandAllVisible = () => {
    if (!rootRef.current) return;
    const details = rootRef.current.querySelectorAll<HTMLDetailsElement>('details.checklist-item');
    details.forEach((el) => {
      el.open = true;
    });
  };

  const collapseAllVisible = () => {
    if (!rootRef.current) return;
    const details = rootRef.current.querySelectorAll<HTMLDetailsElement>('details.checklist-item');
    details.forEach((el) => {
      el.open = false;
    });
  };

  const clearFilters = () => {
    setSelectedRequirement('all');
    setSelectedStatus('all');
    setSourceNavContext(null);
    setActiveTaskItemId(null);
  };

  // 5. Source Navigation handlers
  const handleNavigateToSource = (sourceItemId: string, fieldKey: string) => {
    const targetItem = itemsMap.get(sourceItemId);
    if (!targetItem) return;

    // Determine current origin item (the official form being prepared)
    const originFormItem = items.find((candidate) =>
      candidate.kind === 'official_form' &&
      candidate.preparationFields?.some((f) => f.fieldKey === fieldKey)
    );
    if (!originFormItem) return;

    setSourceNavContext({
      originFormItemId: originFormItem.id,
      originFieldKey: fieldKey,
      targetItemId: sourceItemId,
      view: 'source'
    });

    // Schedule DOM scroll and focus after render
    setTimeout(() => {
      const targetDomId = buildChecklistItemDomId(sourceItemId);
      const targetElement = document.getElementById(targetDomId) as HTMLDetailsElement | null;
      if (targetElement) {
        targetElement.open = true;
        targetElement.scrollIntoView({ block: 'center', behavior: 'auto' });
        const summary = targetElement.querySelector('summary');
        if (summary && typeof summary.focus === 'function') {
          summary.focus();
        }
      }
    }, 0);
  };

  const handleReturnToOrigin = () => {
    if (!sourceNavContext) return;
    const { originFormItemId, originFieldKey } = sourceNavContext;

    setSourceNavContext((prev) => (prev ? { ...prev, view: 'origin' } : null));

    setTimeout(() => {
      const originDomId = buildChecklistItemDomId(originFormItemId);
      const originElement = document.getElementById(originDomId) as HTMLDetailsElement | null;
      if (originElement) {
        originElement.open = true;
      }

      const fieldRowDomId = buildPreparationFieldDomId(originFormItemId, originFieldKey);
      const fieldRow = document.getElementById(fieldRowDomId);
      if (fieldRow) {
        fieldRow.scrollIntoView({ block: 'center', behavior: 'auto' });
        if (typeof fieldRow.focus === 'function') {
          fieldRow.focus();
        }
      }
    }, 0);
  };

  return (
    <main ref={rootRef} className="app-shell">
      <TrialDisclosure />
      <section className="hero compact">
        <p className="eyebrow">{eyebrow}</p>
        <h1>{t('checklistTitle')}</h1>
        <p>
          {locale === 'en'
            ? `Completed ${complete} / ${snapshot.totalCount} active items. This tracks preparation progress and does not imply sufficiency to ${authorityName}.`
            : `已完成 ${complete}/${snapshot.totalCount} 项。这里记录准备进度，不代表材料已被 ${authorityName} 认定为充分。`}
        </p>
        <div className="progress">
          <span style={{ width: `${snapshot.totalCount ? (complete / snapshot.totalCount) * 100 : 0}%` }} />
        </div>
        <div className="checklist-actions no-print">
          <div className="checklist-routine-actions">
            <button type="button" className="checklist-action-btn secondary" onClick={onExport}>
              {t('checklistExportJson')}
            </button>
            <button type="button" className="checklist-action-btn secondary" onClick={() => window.print()}>
              {t('checklistPrintPdf')}
            </button>
            {routePack ? (
              <button
                type="button"
                className="checklist-action-btn secondary"
                onClick={() => setIsReportOpen((prev) => !prev)}
                aria-expanded={isReportOpen}
              >
                {t('checklistReportBtn')}
              </button>
            ) : null}
            {onViewHub ? (
              <button type="button" className="checklist-action-btn secondary" onClick={onViewHub}>
                {t('checklistViewHub')}
              </button>
            ) : null}
            {onViewProfile && applicantDisplayName ? (
              <button type="button" className="checklist-action-btn secondary" onClick={onViewProfile}>
                {t('checklistViewProfile')} ({applicantDisplayName})
              </button>
            ) : null}
            {onOpenQuestionnaire ? (
              <button
                type="button"
                className="checklist-action-btn secondary"
                onClick={() =>
                  onOpenQuestionnaire(routeQuestionInventory?.hasDetailedQuestions ? 'detailed' : 'quick')
                }
              >
                {locale === 'en' ? 'Edit / Expand Questionnaire' : '补充 / 修改问卷'}
              </button>
            ) : null}
          </div>
          <div className="checklist-danger-actions">
            <button type="button" className="destructive-action-btn secondary" onClick={onRestart}>
              {t('checklistRestart')}
            </button>
          </div>
        </div>
      </section>

      {showFallbackNotice ? (
        <p className="locale-fallback-notice no-print" role="note">
          {t('checklistFallbackNotice')}
        </p>
      ) : null}

      {/* Compact Preparation Dashboard powered by buildPreparationSnapshot() */}
      {progressive && (progressive.needsConfirmation.length > 0 || progressive.nonApplicableItems.length > 0 || routeQuestionInventory?.hasDetailedQuestions) ? (
        <section
          className="progressive-confirmation-panel no-print"
          aria-label={locale === 'en' ? 'Progressive Recommendation Status' : '渐进式材料适用与待确认状态'}
        >
          <div className="progressive-confirmation-summary">
            <span>
              {locale === 'en'
                ? `Applicable: ${progressive.applicableItems.length} (${progressive.applicableItems.filter((i) => i.evidenceLayer !== 'product_guidance').length} official-linked, ${progressive.applicableItems.filter((i) => i.evidenceLayer === 'product_guidance').length} product guidance) · Needs confirmation: ${progressive.needsConfirmation.length} · Not applicable: ${progressive.nonApplicableItems.length}`
                : `已适用材料：${progressive.applicableItems.length} 项（官方要求 ${progressive.applicableItems.filter((i) => i.evidenceLayer !== 'product_guidance').length} 项 / 产品整理建议 ${progressive.applicableItems.filter((i) => i.evidenceLayer === 'product_guidance').length} 项）· 待补充确认：${progressive.needsConfirmation.length} 项 · 当前不适用：${progressive.nonApplicableItems.length} 项`}
              {progressive.sourceReview.reviewPendingCount > 0
                ? locale === 'en'
                  ? ` · Official sources pending review: ${progressive.sourceReview.reviewPendingCount}/${progressive.sourceReview.totalSources}`
                  : ` · 官方来源待复核：${progressive.sourceReview.reviewPendingCount}/${progressive.sourceReview.totalSources}`
                : ''}
            </span>
            {progressive.needsConfirmation.length > 0 && onOpenQuestionnaire ? (
              <button
                type="button"
                className="secondary"
                onClick={() =>
                  onOpenQuestionnaire(
                    routeQuestionInventory?.hasDetailedQuestions ? 'detailed' : 'quick',
                    progressive.needsConfirmation[0]?.missingFields[0]
                  )
                }
              >
                {locale === 'en' ? 'Complete missing info to confirm' : '补充信息以确认适用性'}
              </button>
            ) : null}
          </div>
          {progressive.needsConfirmation.length > 0 ? (
            <details className="progressive-confirmation-details">
              <summary>
                {locale === 'en'
                  ? `View ${progressive.needsConfirmation.length} item(s) awaiting confirmation (missing answers are never treated as not applicable)`
                  : `查看 ${progressive.needsConfirmation.length} 项待补充信息确认的潜在材料（未填写信息不会静默视为不适用）`}
              </summary>
              <ul>
                {progressive.needsConfirmation.map(({ item, missingFields }) => (
                  <li key={item.id}>
                    <span>
                      {routePack ? localizeRouteText(routePack, item.category, locale).text : item.category} —{' '}
                      {routePack ? localizeRouteText(routePack, item.title, locale).text : item.title}
                    </span>
                    {onOpenQuestionnaire && missingFields[0] ? (
                      <button
                        type="button"
                        className="secondary"
                        style={{ marginLeft: '0.5rem' }}
                        onClick={() =>
                          onOpenQuestionnaire(
                            routeQuestionInventory?.hasDetailedQuestions ? 'detailed' : 'quick',
                            missingFields[0]
                          )
                        }
                      >
                        {locale === 'en' ? 'Fill info' : '去补充'}
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </section>
      ) : null}
      <section className="preparation-dashboard no-print" aria-label={t('checklistDashboardTitle')}>
        <div className="preparation-dashboard-header">
          <span className="hub-stage-chip">{formatPreparationStage(snapshot.stage, locale)}</span>
          {nextActionItem ? (
            <div className="preparation-next-action">
              <span className="next-action-label">{t('checklistNextActionLabel')}:</span>
              <strong className="next-action-title">
                {routePack ? localizeRouteText(routePack, nextActionItem.title, locale).text : nextActionItem.title}
              </strong>
              <button
                type="button"
                className="secondary small-btn"
                onClick={() => jumpToItem(nextActionItem.id)}
              >
                {t('checklistFocusNextBtn')}
              </button>
            </div>
          ) : null}
        </div>
        <div className="preparation-dashboard-grid">
          <div className="preparation-stat-card">
            <span className="stat-label">{t('checklistDocProgressLabel')}</span>
            <strong className="stat-value">
              {snapshot.documentCompletedCount} / {snapshot.documentTotalCount}
            </strong>
          </div>
          {snapshot.formTotalCount > 0 ? (
            <div className="preparation-stat-card">
              <span className="stat-label">{t('checklistFormProgressLabel')}</span>
              <strong className="stat-value">
                {snapshot.formCompletedCount} / {snapshot.formTotalCount}
              </strong>
            </div>
          ) : null}
          <div className="preparation-stat-card">
            <span className="stat-label">{t('checklistReviewPendingLabel')}</span>
            <strong className="stat-value">{snapshot.needsReviewCount}</strong>
          </div>
          {routePack ? (
            <div className="preparation-stat-card">
              <span className="stat-label">{t('checklistSourceReviewLabel')}</span>
              <strong className="stat-value">{snapshot.sourceReviewPendingCount}</strong>
            </div>
          ) : null}
        </div>
      </section>

      {isReportOpen && routePack ? (
        <PreparationReportView
          pack={routePack}
          items={items}
          answers={answers ?? {}}
          statuses={statuses}
          preparationFieldStatuses={preparationFieldStatuses}
          onClose={() => setIsReportOpen(false)}
        />
      ) : null}

      {/* Checklist Toolbar: Filters and Expand/Collapse Controls */}
      <section className="checklist-toolbar no-print" aria-label={t('checklistFilterAria')}>
        <div className="filter-group">
          <label htmlFor="filter-requirement">
            {t('checklistFilterNature')}
            <select
              id="filter-requirement"
              value={selectedRequirement}
              onChange={(e) => {
                setSelectedRequirement(e.target.value);
                setSourceNavContext(null);
                setActiveTaskItemId(null);
              }}
            >
              <option value="all">{t('checklistFilterAllNature')}</option>
              <option value="核心要求">{locale === 'en' ? messages.requirementType.usually_required : '核心要求'}</option>
              <option value="按情况要求">{locale === 'en' ? messages.requirementType.answer_dependent : '按情况要求'}</option>
              <option value={requirementLabels.recommended_supporting}>{messages.requirementType.recommended_supporting}</option>
              <option value="建议核对">{locale === 'en' ? 'Advisory Check' : '建议核对'}</option>
            </select>
          </label>

          <label htmlFor="filter-status">
            {t('checklistFilterStatus')}
            <select
              id="filter-status"
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value);
                setSourceNavContext(null);
                setActiveTaskItemId(null);
              }}
            >
              <option value="all">{t('checklistFilterAllStatus')}</option>
              {Object.entries(messages.checklistStatus).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="toolbar-actions">
          <span className="result-count" aria-live="polite">
            {locale === 'en'
              ? hasActiveFilter
                ? `Showing ${visibleItems.length} / ${items.length}`
                : `${items.length} items`
              : hasActiveFilter
              ? `显示 ${visibleItems.length} / ${items.length} 项`
              : `共 ${items.length} 项`}
          </span>
          <button type="button" className="secondary small-btn" onClick={expandAllVisible}>
            {t('checklistExpandAll')}
          </button>
          <button type="button" className="secondary small-btn" onClick={collapseAllVisible}>
            {t('checklistCollapseAll')}
          </button>
        </div>
      </section>

      {/* Filtered Checklist Sections */}
      <div role="region" aria-label={t('checklistActionableRegionAria')}>
      {visibleItems.length === 0 ? (
        <section className="checklist-section empty-state" aria-label={t('checklistEmptyTitle')}>
          <p>{t('checklistEmptyMessage')}</p>
          <button type="button" className="secondary" onClick={clearFilters}>
            {t('checklistClearFilters')}
          </button>
        </section>
      ) : (
        Object.entries(groupedVisible).map(([category, categoryItems]) => (
          <section key={category} className="checklist-section">
            <h2>{category}</h2>
            {(categoryItems ?? []).map((item) => {
              const primaryLabel = getPrimaryRequirementLabel(item);
              const cardClass = getCardVisualClass(primaryLabel);
              const chipClass = getChipVisualClass(primaryLabel);
              const itemStatus = effectiveStatuses[item.id] ?? 'not_started';
              const statusClass = getStatusVisualClass(itemStatus);

              const isNavTarget =
                sourceNavContext?.view === 'source' &&
                sourceNavContext.targetItemId === item.id;
              const isForcedVisible = isNavTarget && !matchesCurrentFilter(item);
              const originItem = sourceNavContext ? itemsMap.get(sourceNavContext.originFormItemId) : undefined;
              const originTitle = originItem ? originItem.title : '申请表';

              const itemDomId = buildChecklistItemDomId(item.id);

              const matchingGenerationTask = routePack?.generationTasks?.find(
                (t) => t.targetRef?.kind === 'checklist_item' && t.targetRef.targetId === item.id
              );
              const matchingPromptTemplate = matchingGenerationTask
                ? routePack?.promptTemplates?.find(
                    (tpl) => tpl.templateKey === matchingGenerationTask.templateKey
                  )
                : undefined;

              return (
                <details
                  key={item.id}
                  id={itemDomId}
                  className={`checklist-item ${cardClass} ${isNavTarget ? 'source-nav-highlight' : ''}`}
                  onToggle={(e) => {
                    if (!e.currentTarget.open) {
                      if (activeTaskItemId === item.id) {
                        setActiveTaskItemId(null);
                      }
                      if (activeDraftItemId === item.id) {
                        setActiveDraftItemId(null);
                      }
                    }
                  }}
                >
                  <summary>
                    <span className="item-title">
                      {routePack ? localizeRouteText(routePack, item.title, locale).text : item.title}
                    </span>
                    <span className="item-labels">
                      <span className={`primary-label-chip ${chipClass}`}>
                        {locale === 'en'
                          ? primaryLabel === '核心要求'
                            ? messages.requirementType.usually_required
                            : primaryLabel === '按情况要求'
                            ? messages.requirementType.answer_dependent
                            : primaryLabel === '建议核对'
                            ? 'Advisory Check'
                            : messages.requirementType.recommended_supporting
                          : primaryLabel}
                      </span>
                      <span className={`status-chip ${statusClass}`}>{messages.checklistStatus[itemStatus]}</span>
                    </span>
                  </summary>
                  <div className="detail-body">
                    {isNavTarget ? (
                      <div className="source-nav-return-banner no-print">
                        <div className="source-nav-return-info">
                          <span className="source-nav-return-badge">{t('checklistSourceNavBadge')}</span>
                          {isForcedVisible ? (
                            <span className="source-nav-forced-notice">{t('checklistSourceNavForcedNotice')}</span>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          className="source-nav-return-button"
                          onClick={handleReturnToOrigin}
                          title={
                            locale === 'en'
                              ? `Return to ${originTitle} pre-filling preparation`
                              : `返回到 ${originTitle} 填写前准备`
                          }
                        >
                          {locale === 'en'
                            ? `← Return to ${originTitle} pre-filling preparation`
                            : `← 返回 ${originTitle} 填写前准备`}
                        </button>
                      </div>
                    ) : null}
                    <p className="item-nature">
                      <strong>
                        {item.evidenceLayer === 'product_guidance'
                          ? t('checklistEvidenceNatureLabel')
                          : t('checklistReqNatureLabel')}
                      </strong>
                      {messages.evidenceLayer[item.evidenceLayer]}
                    </p>
                    <p>
                      <strong>{t('checklistRuleWhyLabel')}</strong>
                      {item.why}
                    </p>
                    {item.kind === 'official_form' && item.preparationFields?.length ? (
                      <FormPreparationSection
                        item={item}
                        answers={answers}
                        preparationFieldStatuses={preparationFieldStatuses}
                        checklistItemStatuses={effectiveStatuses}
                        activeChecklistItems={items}
                        onPreparationFieldStatusChange={(formItemId, fieldKey, status) => {
                          setActiveTaskItemId(formItemId);
                          onPreparationFieldStatusChange?.(formItemId, fieldKey, status);
                        }}
                        itemsMap={itemsMap}
                        onNavigateToSource={handleNavigateToSource}
                        onConfirmRelatedItemStatusSync={(sourceItemId, suggestedStatus) => {
                          setActiveTaskItemId(sourceItemId);
                          onStatusChange(sourceItemId, suggestedStatus);
                        }}
                      />
                    ) : null}
                    <h3>{t('checklistHowToPrepare')}</h3>
                    <ol>
                      {item.steps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                    {item.requiredFields?.length ? (
                      <>
                        <h3>{t('checklistRequiredInfo')}</h3>
                        <ul>
                          {item.requiredFields.map((field) => (
                            <li key={field}>{field}</li>
                          ))}
                        </ul>
                      </>
                    ) : null}
                    {item.preferredFormat ? (
                      <p>
                        <strong>{t('checklistPreferredFormat')}</strong>
                        {item.preferredFormat}
                      </p>
                    ) : null}
                    {item.commonMistakes?.length ? (
                      <>
                        <h3>{t('checklistCommonMistakes')}</h3>
                        <ul>
                          {item.commonMistakes.map((mistake) => (
                            <li key={mistake}>{mistake}</li>
                          ))}
                        </ul>
                      </>
                    ) : null}
                    {item.warnings?.length ? (
                      <div className="warning">
                        {item.warnings.map((warning) => (
                          <p key={warning}>{warning}</p>
                        ))}
                      </div>
                    ) : null}
                    {item.guidanceBlocks?.length ? (
                      <div className="guidance">
                        {item.guidanceDisclaimer && item.kind !== 'official_form' ? (
                          <p>{item.guidanceDisclaimer}</p>
                        ) : null}
                        {item.guidanceBlocks.map((block) => (
                          <section key={block.id}>
                            <h3>{block.title}</h3>
                            <ul>
                              {block.steps.map((step) => (
                                <li key={step}>{step}</li>
                              ))}
                            </ul>
                          </section>
                        ))}
                      </div>
                    ) : null}
                    {matchingGenerationTask && matchingPromptTemplate && routePack ? (
                      <PromptPreparationSection
                        key={`${projectId}-${item.id}`}
                        task={matchingGenerationTask}
                        template={matchingPromptTemplate}
                        route={routePack}
                        answers={answers}
                        isOpen={activeDraftItemId === item.id}
                        onToggleOpen={() => {
                          if (activeDraftItemId === item.id) {
                            setActiveDraftItemId(null);
                            setActiveTaskItemId(null);
                          } else {
                            setActiveDraftItemId(item.id);
                            setActiveTaskItemId(item.id);
                          }
                        }}
                      />
                    ) : null}
                    {item.kind === 'official_form' ? (
                      <div className="official-form-status-display no-print">
                        <span className="status-label">{t('checklistCurrentStatus')}: </span>
                        <span className={`status-chip ${statusClass}`}>{messages.checklistStatus[itemStatus]}</span>
                        <span className="official-form-status-note">{t('checklistFormAutoNote')}</span>
                      </div>
                    ) : (
                      <label className="status-select no-print">
                        {t('checklistCurrentStatus')}
                        <select
                          value={statuses[item.id] ?? 'not_started'}
                          onChange={(event) => {
                            setActiveTaskItemId(item.id);
                            onStatusChange(item.id, event.target.value as ChecklistStatus);
                          }}
                        >
                          {Object.entries(messages.checklistStatus).map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    <div className="sources">
                      {item.sourceIds.map((sourceId) => {
                        const source = sourceMap.get(sourceId);
                        if (!source) return null;
                        const sourcePrefix =
                          locale === 'en'
                            ? item.evidenceLayer === 'product_guidance'
                              ? 'Official reference: '
                              : 'Official source: '
                            : item.evidenceLayer === 'product_guidance'
                            ? '参考官方信息：'
                            : '依据来源：';
                        const review = getSourceReviewState(source, routePack?.sourceReviewPolicy);
                        return (
                          <a key={sourceId} href={source.url} target="_blank" rel="noreferrer">
                            {sourcePrefix}
                            {source.publisher} · {source.title}
                            {locale === 'en' ? ` (Checked ${source.checkedAt})` : `（核验于 ${source.checkedAt}）`}{' '}
                            <span className={`source-review-badge state-${review.state}`}>
                              {review.state === 'stored'
                                ? t('checklistSourceVerifiedBadge')
                                : t('checklistSourceNeedsReviewBadge')}
                            </span>
                            <span className="source-url">{source.url}</span>
                          </a>
                        );
                      })}
                    </div>
                  </div>
                </details>
              );
            })}
          </section>
        ))
      )}
      </div>
      <footer>
        {disclaimerFooter}
      </footer>
    </main>
  );
}
