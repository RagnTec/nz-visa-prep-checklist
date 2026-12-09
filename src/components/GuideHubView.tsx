import React, { useEffect, useMemo, useState } from 'react';
import type { RouteNature } from '../domain/guideTypes';
import { listRouteOverviews, type RouteOverviewEntry } from '../domain/routeOverview';
import type { RouteCategory } from '../domain/route';
import type { DiscoveryAnswers } from '../domain/discoveryTypes';
import type { DiscoveryRouteMatchResult } from '../domain/discoveryMatcherTypes';
import { matchDiscoveryAnswers } from '../domain/discoveryMatcher';
import { ALL_DISCOVERY_ROUTE_PROFILES } from '../domain/discoveryRouteProfiles';
import { buildRouteComparisonEntries } from '../domain/routeComparison';
import { getSourceReviewState } from '../domain/sourceReview';
import { getRoutePack } from '../content/registry';
import { formatRouteEvidence } from './discoveryPresentation';
import { useI18n } from '../i18n/LocaleContext';
import {
  formatJurisdictionLabel,
  formatRouteCategoryLabel,
  formatRouteCategorySectionLabel
} from '../i18n';

export interface GuideHubViewProps {
  readonly onSelectRoute: (routeId: string) => void;
  readonly onBackHome: () => void;
  readonly onStartPreparation?: (routeId: string) => void;
  readonly discoveryAnswers?: DiscoveryAnswers;
  readonly initialMode?: 'related' | 'all';
  readonly onOpenDiscovery?: () => void;
}

function formatRouteNature(nature: RouteNature, locale: 'zh-CN' | 'en'): string {
  switch (nature) {
    case 'nonimmigrant':
      return locale === 'en' ? 'Temporary / Nonimmigrant' : '临时非移民';
    case 'immigrant':
      return locale === 'en' ? 'Permanent / Immigrant' : '永久居留 / 移民';
    case 'dual_intent_or_special':
      return locale === 'en' ? 'Dual Intent / Special' : '双重意图 / 特殊类别';
    default:
      return nature;
  }
}

interface UserFacingPurposeCategory {
  readonly id: 'all' | RouteCategory | 'settlement';
  readonly label: (locale: 'zh-CN' | 'en') => string;
  readonly matcher: (entry: RouteOverviewEntry) => boolean;
}

const BASE_PURPOSE_CATEGORIES: readonly UserFacingPurposeCategory[] = [
  { id: 'all', label: (locale) => (locale === 'en' ? 'All Purposes' : '全部目的'), matcher: () => true },
  {
    id: 'study',
    label: (locale) => formatRouteCategorySectionLabel('study', locale),
    matcher: (entry) => entry.routeCategory === 'study'
  },
  {
    id: 'visit',
    label: (locale) => formatRouteCategorySectionLabel('visit', locale),
    matcher: (entry) => entry.routeCategory === 'visit'
  },
  {
    id: 'work',
    label: (locale) => formatRouteCategorySectionLabel('work', locale),
    matcher: (entry) => entry.routeCategory === 'work'
  }
];

const SETTLEMENT_PURPOSE_CATEGORY: UserFacingPurposeCategory = {
  id: 'settlement',
  label: (locale) => (locale === 'en' ? 'Long-Term / Settlement' : '长期居留'),
  matcher: (entry) => entry.guide?.routeNature === 'immigrant'
};

export const GuideHubView: React.FC<GuideHubViewProps> = ({
  onSelectRoute,
  onBackHome,
  onStartPreparation,
  discoveryAnswers,
  initialMode,
  onOpenDiscovery
}) => {
  const { locale, t, isFallbackContent } = useI18n();
  const allOverviews = useMemo(() => listRouteOverviews(locale), [locale]);
  const overviewById = useMemo(
    () => new Map(allOverviews.map((entry) => [entry.routeId, entry])),
    [allOverviews]
  );

  const purposeCategories = useMemo(() => {
    const hasSettlement = allOverviews.some((entry) => entry.guide?.routeNature === 'immigrant');
    return hasSettlement ? [...BASE_PURPOSE_CATEGORIES, SETTLEMENT_PURPOSE_CATEGORY] : BASE_PURPOSE_CATEGORIES;
  }, [allOverviews]);

  const hasMeaningfulAnswers = useMemo(() => {
    if (!discoveryAnswers) return false;
    return (
      discoveryAnswers.goals.length > 0 ||
      discoveryAnswers.existingAssets.length > 0 ||
      discoveryAnswers.planningContext !== null ||
      discoveryAnswers.practicalPreferences.length > 0
    );
  }, [discoveryAnswers]);

  const [activeMode, setActiveMode] = useState<'related' | 'all'>(
    () => initialMode ?? (hasMeaningfulAnswers ? 'related' : 'all')
  );

  useEffect(() => {
    if (initialMode) {
      setActiveMode(initialMode);
    }
  }, [initialMode]);

  const [selectedCountry, setSelectedCountry] = useState<string>('all');
  const [selectedPurposeId, setSelectedPurposeId] = useState<string>('all');
  const [compareRouteIds, setCompareRouteIds] = useState<string[]>([]);

  const toggleCompareRoute = (routeId: string) => {
    setCompareRouteIds((prev) => {
      if (prev.includes(routeId)) return prev.filter((id) => id !== routeId);
      if (prev.length >= 4) return [...prev.slice(1), routeId];
      return [...prev, routeId];
    });
  };

  const countries = useMemo(() => {
    const set = new Set<string>();
    allOverviews.forEach((entry) => set.add(entry.jurisdiction));
    return Array.from(set);
  }, [allOverviews]);

  const filteredOverviews = useMemo(() => {
    const activeCategory = purposeCategories.find((c) => c.id === selectedPurposeId);
    return allOverviews.filter((entry) => {
      const matchCountry = selectedCountry === 'all' || entry.jurisdiction === selectedCountry;
      const matchPurpose = activeCategory ? activeCategory.matcher(entry) : true;
      return matchCountry && matchPurpose;
    });
  }, [allOverviews, purposeCategories, selectedCountry, selectedPurposeId]);

  // Personalized match results across all 23 routes (21 prep + 2 guide-only)
  const matchResults = useMemo(() => {
    if (!discoveryAnswers) return [];
    return matchDiscoveryAnswers(discoveryAnswers, ALL_DISCOVERY_ROUTE_PROFILES);
  }, [discoveryAnswers]);

  const comparisonEntries = useMemo(
    () => buildRouteComparisonEntries(compareRouteIds, allOverviews, matchResults, locale),
    [compareRouteIds, allOverviews, matchResults, locale]
  );

  const worthExploringMatches = useMemo(
    () => matchResults.filter((m) => m.relevance === 'worth_exploring'),
    [matchResults]
  );

  const possiblyRelevantMatches = useMemo(
    () => matchResults.filter((m) => m.relevance === 'possibly_relevant'),
    [matchResults]
  );

  const longTermPrereqMatches = useMemo(
    () => matchResults.filter((m) => m.relevance === 'long_term_relevant_missing_prerequisite'),
    [matchResults]
  );

  const lowerRelevanceMatches = useMemo(
    () => matchResults.filter((m) => m.relevance === 'lower_current_relevance'),
    [matchResults]
  );

  const isLowInformation =
    !hasMeaningfulAnswers ||
    (worthExploringMatches.length === 0 &&
      possiblyRelevantMatches.length === 0 &&
      longTermPrereqMatches.length === 0);

  const notCoveredCount = useMemo(
    () => allOverviews.filter((entry) => entry.capabilities.discoveryStatus === 'not_covered').length,
    [allOverviews]
  );

  const renderPersonalizedCard = (match: DiscoveryRouteMatchResult) => {
    const entry = overviewById.get(match.routeId);
    if (!entry) return null;

    const guide = entry.guide;
    const isPrepAvailable = entry.capabilities.preparationStatus === 'available';
    const isCompared = compareRouteIds.includes(entry.routeId);
    const pack = isPrepAvailable ? getRoutePack(entry.routeId) : undefined;
    let pendingSources = 0;
    for (const src of entry.sources) {
      if (getSourceReviewState(src, pack?.sourceReviewPolicy).state === 'needs_review') {
        pendingSources++;
      }
    }
    const evidence = formatRouteEvidence(match.evidences, match.routeId, locale);

    return (
      <article
        key={entry.routeId}
        className="guide-route-card-clean"
        aria-labelledby={`personalized-title-${entry.routeId}`}
      >
        <div className="card-top-meta">
          <span className="badge-country">{formatJurisdictionLabel(entry.jurisdiction, locale)}</span>
          <span className={`badge-nature ${guide ? `nature-${guide.routeNature}` : ''}`}>
            {guide
              ? formatRouteNature(guide.routeNature, locale)
              : formatRouteCategoryLabel(entry.routeCategory, locale)}
          </span>
          <span className={`badge-maturity ${isPrepAvailable ? 'status-available' : 'status-planned'}`}>
            {isPrepAvailable
              ? (locale === 'en' ? 'Prep Available' : '可进入准备')
              : (locale === 'en' ? 'Guide Only' : '仅路线指南')}
          </span>
          {pendingSources > 0 ? (
            <span className="badge-maturity status-needs_review">
              {locale === 'en'
                ? `Sources pending review: ${pendingSources}/${entry.sources.length}`
                : `官方来源待复核 ${pendingSources}/${entry.sources.length}`}
            </span>
          ) : null}
        </div>

        <h3 id={`personalized-title-${entry.routeId}`} className="card-route-title">
          {entry.title}
        </h3>

        <p className="card-one-liner">{entry.shortDescription}</p>

        <div className="card-key-facts">
          {entry.coreDependency ? (
            <div className="key-fact-row">
              <span className="fact-label">{locale === 'en' ? 'Core Dependency' : '核心依赖'}</span>
              <span className="fact-value">{entry.coreDependency}</span>
            </div>
          ) : null}
          <div className="key-fact-row">
            <span className="fact-label">{locale === 'en' ? 'Primary Purpose' : '主要目的'}</span>
            <span className="fact-value fact-tag">{entry.primaryPurposeLabel}</span>
          </div>
        </div>

        {/* Explainable evidence block */}
        <div className="route-evidence-box" aria-label={locale === 'en' ? 'Route matching explanation' : '路线与情况关联说明'}>
          {evidence.whyShown.length > 0 && (
            <div className="evidence-block">
              <span className="evidence-label">{locale === 'en' ? 'Why shown:' : '展示原因：'}</span>
              <ul className="evidence-list">
                {evidence.whyShown.map((itemText, idx) => (
                  <li key={idx}>{itemText}</li>
                ))}
              </ul>
            </div>
          )}
          {evidence.confirmedFacts.length > 0 && (
            <div className="evidence-block">
              <span className="evidence-label">{locale === 'en' ? 'Confirmed context:' : '已知情况：'}</span>
              <ul className="evidence-list">
                {evidence.confirmedFacts.map((itemText, idx) => (
                  <li key={idx}>{itemText}</li>
                ))}
              </ul>
            </div>
          )}
          {evidence.mismatches.length > 0 && (
            <div className="evidence-block">
              <span className="evidence-label">{locale === 'en' ? 'Known mismatch:' : '已知不匹配：'}</span>
              <ul className="evidence-list">
                {evidence.mismatches.map((itemText, idx) => (
                  <li key={idx}>{itemText}</li>
                ))}
              </ul>
            </div>
          )}
          {evidence.prerequisitesToClarify.length > 0 && (
            <div className="evidence-block">
              <span className="evidence-label">{locale === 'en' ? 'To confirm:' : '需进一步落实的前提：'}</span>
              <ul className="evidence-list">
                {evidence.prerequisitesToClarify.map((itemText, idx) => (
                  <li key={idx}>{itemText}</li>
                ))}
              </ul>
            </div>
          )}
          {evidence.practicalNotes.length > 0 && (
            <div className="evidence-block">
              <span className="evidence-label">{locale === 'en' ? 'Practical notes:' : '现实考量：'}</span>
              <ul className="evidence-list">
                {evidence.practicalNotes.map((itemText, idx) => (
                  <li key={idx}>{itemText}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="card-action-bar">
          <button
            type="button"
            className="primary btn-card-cta"
            onClick={() => onSelectRoute(entry.routeId)}
            aria-label={
              guide
                ? (locale === 'en' ? `View ${entry.title} 30-second guide` : `查看 ${entry.title} 30 秒速评`)
                : (locale === 'en' ? `View ${entry.title} basic overview` : `查看 ${entry.title} 基础概览`)
            }
          >
            {guide
              ? (locale === 'en' ? '30-Second Guide' : '30 秒速评')
              : (locale === 'en' ? 'Basic Overview' : '查看基础概览')}
          </button>
          <button
            type="button"
            className="secondary btn-card-cta"
            aria-pressed={isCompared}
            onClick={() => toggleCompareRoute(entry.routeId)}
          >
            {isCompared
              ? (locale === 'en' ? 'Added to Compare' : '已选对比')
              : (locale === 'en' ? 'Compare' : '加入对比')}
          </button>
          {isPrepAvailable && onStartPreparation ? (
            <button
              type="button"
              className="secondary btn-card-cta"
              onClick={() => onStartPreparation(entry.routeId)}
            >
              {locale === 'en' ? 'Start Prep' : '开始准备'}
            </button>
          ) : null}
        </div>
      </article>
    );
  };

  return (
    <div className="guide-hub-container" aria-label={locale === 'en' ? t('guideHubTitle') : '签证路线中心'}>
      <div className="guide-hub-header">
        <div className="guide-hub-nav-row">
          <button
            type="button"
            className="secondary btn-sm"
            onClick={onBackHome}
            aria-label={locale === 'en' ? t('guideBackHome') : '返回首页'}
          >
            {t('guideBackHome')}
          </button>
          {hasMeaningfulAnswers && onOpenDiscovery && (
            <button
              type="button"
              className="secondary btn-sm"
              onClick={onOpenDiscovery}
              aria-label={locale === 'en' ? t('discoveryModify') : '修改探索条件'}
            >
              {locale === 'en' ? `${t('discoveryModify')} ✎` : '修改探索条件 ✎'}
            </button>
          )}
        </div>
        <p className="eyebrow">{locale === 'en' ? 'Official policy · 30-second snapshot' : '官方政策 · 30 秒速评'}</p>
        <h1>{locale === 'en' ? t('guideHubTitle') : '查找签证路线'}</h1>
        <p className="guide-hub-lead">
          {locale === 'en'
            ? t('guideHubSubtitle')
            : '浏览已收录的主流签证路线。点击每条卡片的「30 秒速评」，快速了解其法定性质、核心依赖与关键约束。'}
        </p>
      </div>

      {isFallbackContent ? (
        <p className="locale-fallback-notice" role="note">{t('guideFallbackNotice')}</p>
      ) : null}

      {/* Segmented Mode Switcher */}
      <div className="guide-mode-segmented-wrapper">
        <div className="guide-mode-segmented" role="group" aria-label={locale === 'en' ? 'Guide display mode' : '路线查看模式'}>
          <button
            type="button"
            aria-pressed={activeMode === 'related'}
            className={`guide-mode-btn ${activeMode === 'related' ? 'active' : ''}`}
            onClick={() => setActiveMode('related')}
          >
            {locale === 'en' ? t('guideModeRelated') : '与我的情况相关'}
          </button>
          <button
            type="button"
            aria-pressed={activeMode === 'all'}
            className={`guide-mode-btn ${activeMode === 'all' ? 'active' : ''}`}
            onClick={() => setActiveMode('all')}
          >
            {locale === 'en' ? t('guideModeAll') : '浏览全部路线'}
          </button>
        </div>
      </div>

      {/* Route Comparison Panel */}
      {compareRouteIds.length > 0 ? (
        <section
          className="route-comparison-panel"
          aria-label={locale === 'en' ? 'Route Comparison' : '路线对比'}
        >
          <div className="route-comparison-header">
            <h2 style={{ margin: 0, fontSize: '1.05rem' }}>
              {locale === 'en'
                ? `Route Comparison (${compareRouteIds.length}/4)`
                : `路线并排对比（已选 ${compareRouteIds.length}/4 条）`}
            </h2>
            <button
              type="button"
              className="secondary btn-sm"
              onClick={() => setCompareRouteIds([])}
            >
              {locale === 'en' ? 'Clear comparison' : '清空对比'}
            </button>
          </div>
          {comparisonEntries.length < 2 ? (
            <p className="quiet-lower-relevance-text" style={{ margin: '0.5rem 0 0' }}>
              {locale === 'en'
                ? 'Select at least one more route card to compare across jurisdictions and requirements.'
                : '再选择至少 1 条路线卡片即可并排对比（支持跨国家/地区对比，不构成资格或优劣排名）。'}
            </p>
          ) : (
            <div className="route-comparison-grid">
              {comparisonEntries.map((c) => (
                <article key={c.routeId} className="route-comparison-card">
                  <div className="route-comparison-card-head">
                    <span className="badge-country">{c.jurisdictionLabel}</span>
                    <button
                      type="button"
                      className="secondary btn-sm"
                      onClick={() => toggleCompareRoute(c.routeId)}
                    >
                      {locale === 'en' ? 'Remove' : '移除'}
                    </button>
                  </div>
                  <h3 style={{ margin: '0.35rem 0' }}>{c.title}</h3>
                  <dl className="route-comparison-dl">
                    <dt>{locale === 'en' ? 'Purpose' : '申请目的'}</dt>
                    <dd>{c.primaryPurposeLabel}</dd>
                    <dt>{locale === 'en' ? 'Main conditions' : '主要条件/依赖'}</dt>
                    <dd>{c.mainConditions}</dd>
                    <dt>{locale === 'en' ? 'Material categories' : '主要材料类别'}</dt>
                    <dd>{c.materialCategories.join('、')}</dd>
                    <dt>{locale === 'en' ? 'Unresolved / Questions' : '待确认与问卷'}</dt>
                    <dd>{c.unresolvedQuestions.join('；')}</dd>
                    <dt>{locale === 'en' ? 'Official sources' : '官方来源'}</dt>
                    <dd>{c.sourceSummaryLabel}</dd>
                    <dt>{locale === 'en' ? 'Capabilities' : '支持能力'}</dt>
                    <dd>{c.preparationSummaryLabel}</dd>
                  </dl>
                  {c.isPreparationAvailable && onStartPreparation ? (
                    <button
                      type="button"
                      className="primary btn-sm"
                      onClick={() => onStartPreparation(c.routeId)}
                    >
                      {locale === 'en' ? 'Start Quick Prep' : '进入快速准备'}
                    </button>
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {/* Mode Panel: 与我的情况相关 */}
      {activeMode === 'related' && (
        <div className="guide-mode-panel">
          {isLowInformation ? (
            <div className="guide-low-info-card" role="region" aria-label={locale === 'en' ? 'Exploration notice' : '低信息量提示'}>
              <span className="guide-low-info-badge">{locale === 'en' ? 'Exploration Tip' : '探索提示'}</span>
              <h2 className="guide-low-info-title">
                {locale === 'en'
                  ? 'Current inputs are not yet enough to narrow down routes'
                  : '当前信息还不足以明显缩小路线范围'}
              </h2>
              <p className="guide-low-info-desc">
                {locale === 'en'
                  ? 'Add a few more details about your goals or circumstances to refine matching, or browse all supported routes directly.'
                  : '你目前填写的出国目的或手头条件较少。建议补充更多实际情况以获得更精准的路线整理，也可以直接浏览所有已收录的路线。'}
              </p>
              <div className="guide-low-info-actions">
                {onOpenDiscovery && (
                  <button
                    type="button"
                    className="primary"
                    onClick={onOpenDiscovery}
                  >
                    {locale === 'en' ? 'Update Discovery Answers' : '修改探索条件'}
                  </button>
                )}
                <button
                  type="button"
                  className="secondary"
                  onClick={() => setActiveMode('all')}
                >
                  {locale === 'en' ? 'Browse All Routes' : '浏览全部路线'}
                </button>
              </div>
            </div>
          ) : (
            <div className="guide-personalized-sections">
              {worthExploringMatches.length > 0 && (
                <section
                  className="guide-section-group"
                  aria-label={locale === 'en' ? 'Worth Exploring' : '值得进一步了解'}
                >
                  <div className="guide-section-header">
                    <h2 className="guide-section-heading">
                      {locale === 'en' ? 'Worth Exploring' : '值得进一步了解'}
                    </h2>
                    <p className="guide-section-lead">
                      {locale === 'en'
                        ? 'Direct matching signals found in your answers; worth reviewing further.'
                        : '当前回答中存在直接相关信号，值得继续了解。'}
                    </p>
                  </div>
                  <div
                    className="guide-cards-grid-2col"
                    aria-label={locale === 'en' ? 'Worth exploring routes list' : '值得进一步了解路线列表'}
                  >
                    {worthExploringMatches.map(renderPersonalizedCard)}
                  </div>
                </section>
              )}

              {possiblyRelevantMatches.length > 0 && (
                <section
                  className="guide-section-group"
                  aria-label={locale === 'en' ? 'Possibly Relevant' : '可能相关'}
                >
                  <div className="guide-section-header">
                    <h2 className="guide-section-heading">
                      {locale === 'en' ? 'Possibly Relevant' : '可能相关'}
                    </h2>
                    <p className="guide-section-lead">
                      {locale === 'en'
                        ? 'Partial matching signals found; further confirmation is needed.'
                        : '当前回答中存在部分关联，但还需要更多信息确认。'}
                    </p>
                  </div>
                  <div
                    className="guide-cards-grid-2col"
                    aria-label={locale === 'en' ? 'Possibly relevant routes list' : '可能相关路线列表'}
                  >
                    {possiblyRelevantMatches.map(renderPersonalizedCard)}
                  </div>
                </section>
              )}

              {longTermPrereqMatches.length > 0 && (
                <section
                  className="guide-section-group"
                  aria-label={locale === 'en' ? 'Long-Term Relevant (Key Prerequisites Pending)' : '长期目标相关，关键前提待确认'}
                >
                  <div className="guide-section-header">
                    <h2 className="guide-section-heading">
                      {locale === 'en' ? 'Long-Term Relevant (Key Prerequisites Pending)' : '长期目标相关，关键前提待确认'}
                    </h2>
                    <p className="guide-section-lead">
                      {locale === 'en'
                        ? 'Matches your long-term planning, though key prerequisites remain unconfirmed.'
                        : '当前回答显示了相关的长期规划，但关键前提仍需要进一步确认。'}
                    </p>
                  </div>
                  <div
                    className="guide-cards-grid-2col"
                    aria-label={locale === 'en' ? 'Long-term relevant routes list' : '长期目标相关路线列表'}
                  >
                    {longTermPrereqMatches.map(renderPersonalizedCard)}
                  </div>
                </section>
              )}

              {lowerRelevanceMatches.length > 0 && (
                <div className="quiet-lower-relevance-bar">
                  <p className="quiet-lower-relevance-text">
                    {locale === 'en'
                      ? `${lowerRelevanceMatches.length} evaluated route(s) have lower current relevance to your inputs.`
                      : `还有 ${lowerRelevanceMatches.length} 条当前关联较弱的路线（与你当下的目的或条件契合度较低）`}
                  </p>
                  <button
                    type="button"
                    className="secondary btn-sm"
                    onClick={() => setActiveMode('all')}
                  >
                    {locale === 'en' ? `Browse All ${allOverviews.length} Routes ›` : `浏览全部 ${allOverviews.length} 条路线 ›`}
                  </button>
                </div>
              )}

              <div className="quiet-lower-relevance-bar" role="note" aria-label={locale === 'en' ? 'Discovery coverage disclosure' : '路线探索覆盖说明'}>
                <p className="quiet-lower-relevance-text">
                  {notCoveredCount > 0
                    ? (locale === 'en'
                      ? `Discovery matching currently evaluates ${matchResults.length} route(s). ${notCoveredCount} additional supported route(s) are outside current matching coverage (this does not indicate ineligibility or a negative match).`
                      : `当前路线探索匹配仅评估 ${matchResults.length} 条路线；另有 ${notCoveredCount} 条已支持路线暂未纳入匹配覆盖（未纳入不代表不符合资格或否定匹配）。`)
                    : (locale === 'en'
                      ? `Discovery matching evaluates all ${matchResults.length} supported route(s) for relevance only; this does not represent visa eligibility, approval probability, or legal advice.`
                      : `当前路线探索已覆盖全部 ${matchResults.length} 条已支持路线；匹配结果仅反映信息关联度，不构成签证资格评估、获批概率或移民建议。`)}
                </p>
                <button
                  type="button"
                  className="secondary btn-sm"
                  onClick={() => setActiveMode('all')}
                >
                  {locale === 'en' ? `Browse All ${allOverviews.length} Routes ›` : `浏览全部 ${allOverviews.length} 条路线 ›`}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Mode Panel: 浏览全部路线 */}
      {activeMode === 'all' && (
        <div className="guide-mode-panel">
          {/* Simplified Filters Panel with Ordinary Concepts */}
          <div className="guide-filters-panel" role="region" aria-label={locale === 'en' ? 'Filter options' : '筛选选项'}>
            <div className="filter-group">
              <span className="filter-label">{locale === 'en' ? 'Destination:' : '目的国家/地区：'}</span>
              <div className="filter-chips">
                <button
                  type="button"
                  className={`filter-chip ${selectedCountry === 'all' ? 'active' : ''}`}
                  onClick={() => setSelectedCountry('all')}
                >
                  {locale === 'en' ? 'All Destinations' : '全部国家'}
                </button>
                {countries.map((c) => (
                  <button
                    type="button"
                    key={c}
                    className={`filter-chip ${selectedCountry === c ? 'active' : ''}`}
                    onClick={() => setSelectedCountry(c)}
                  >
                    {formatJurisdictionLabel(c, locale)}
                  </button>
                ))}
              </div>
            </div>

            <div className="filter-group">
              <span className="filter-label">{locale === 'en' ? 'Purpose:' : '出国目的：'}</span>
              <div className="filter-chips">
                {purposeCategories.map((cat) => (
                  <button
                    type="button"
                    key={cat.id}
                    className={`filter-chip ${selectedPurposeId === cat.id ? 'active' : ''}`}
                    onClick={() => setSelectedPurposeId(cat.id)}
                  >
                    {cat.label(locale)}
                  </button>
                ))}
              </div>
            </div>

            <p className="quiet-lower-relevance-text" aria-live="polite">
              {locale === 'en'
                ? `Showing ${filteredOverviews.length} of ${allOverviews.length} routes`
                : `当前显示 ${filteredOverviews.length} / ${allOverviews.length} 条路线`}
            </p>
          </div>

          {/* Scannable Route Cards */}
          <div className="guide-cards-grid-2col" aria-label={locale === 'en' ? 'Visa routes list' : '签证路线列表'}>
            {filteredOverviews.length === 0 ? (
              <div className="guide-empty-state">
                <p>
                  {locale === 'en'
                    ? 'No visa routes match the selected filters. Try adjusting the destination or purpose filter.'
                    : '暂无符合筛选条件的签证路线。请调整国家或目的筛选条件。'}
                </p>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    setSelectedCountry('all');
                    setSelectedPurposeId('all');
                  }}
                >
                  {locale === 'en' ? 'Reset Filters' : '重置筛选条件'}
                </button>
              </div>
            ) : (
              filteredOverviews.map((entry) => {
                const hasFullGuide = Boolean(entry.guide);
                const isPrepAvailable = entry.capabilities.preparationStatus === 'available';

                return (
                  <article
                    key={entry.routeId}
                    className="guide-route-card-clean"
                    aria-labelledby={`route-title-${entry.routeId}`}
                  >
                    <div className="card-top-meta">
                      <span className="badge-country">{formatJurisdictionLabel(entry.jurisdiction, locale)}</span>
                      <span className={`badge-nature ${entry.guide ? `nature-${entry.guide.routeNature}` : ''}`}>
                        {entry.guide
                          ? formatRouteNature(entry.guide.routeNature, locale)
                          : formatRouteCategoryLabel(entry.routeCategory, locale)}
                      </span>
                      <span className={`badge-maturity status-${entry.capabilities.guideStatus}`}>
                        {hasFullGuide
                          ? (locale === 'en' ? 'Full Guide: Draft' : '完整指南：草稿')
                          : (locale === 'en' ? 'Basic Overview' : '基础概览')}
                      </span>
                      {isPrepAvailable ? (
                        <span className="badge-maturity status-available">
                          {locale === 'en' ? 'Prep Available' : '材料准备可用'}
                        </span>
                      ) : null}
                    </div>

                    <h2 id={`route-title-${entry.routeId}`} className="card-route-title">
                      {entry.title}
                    </h2>
                    {entry.officialName ? (
                      <p className="eyebrow" style={{ margin: '0 0 0.35rem' }}>{entry.officialName}</p>
                    ) : null}

                    <p className="card-one-liner">{entry.shortDescription}</p>

                    <div className="card-key-facts">
                      {entry.coreDependency ? (
                        <div className="key-fact-row">
                          <span className="fact-label">
                            {locale === 'en' ? 'Core Dependency' : '核心依赖'}
                          </span>
                          <span className="fact-value">{entry.coreDependency}</span>
                        </div>
                      ) : null}
                      {entry.submissionChannelLabel ? (
                        <div className="key-fact-row">
                          <span className="fact-label">
                            {locale === 'en' ? 'Submission Channel' : '递交渠道'}
                          </span>
                          <span className="fact-value">{entry.submissionChannelLabel}</span>
                        </div>
                      ) : null}
                      {entry.authorityName ? (
                        <div className="key-fact-row">
                          <span className="fact-label">
                            {locale === 'en' ? 'Issuing Authority' : '主管机构'}
                          </span>
                          <span className="fact-value">{entry.authorityName}</span>
                        </div>
                      ) : null}
                      <div className="key-fact-row">
                        <span className="fact-label">{locale === 'en' ? 'Primary Purpose' : '主要目的'}</span>
                        <span className="fact-value fact-tag">{entry.primaryPurposeLabel}</span>
                      </div>
                    </div>

                    <div className="card-action-bar">
                      <button
                        type="button"
                        className="primary btn-card-cta"
                        onClick={() => onSelectRoute(entry.routeId)}
                        aria-label={
                          hasFullGuide
                            ? (locale === 'en' ? `View ${entry.title} 30-second guide` : `查看 ${entry.title} 30 秒速评`)
                            : (locale === 'en' ? `View ${entry.title} basic overview` : `查看 ${entry.title} 基础概览`)
                        }
                      >
                        {hasFullGuide
                          ? (locale === 'en' ? '30-Second Guide' : '30 秒速评')
                          : (locale === 'en' ? 'Basic Overview' : '查看基础概览')}
                      </button>
                      <button
                        type="button"
                        className="secondary btn-card-cta"
                        aria-pressed={compareRouteIds.includes(entry.routeId)}
                        onClick={() => toggleCompareRoute(entry.routeId)}
                      >
                        {compareRouteIds.includes(entry.routeId)
                          ? (locale === 'en' ? 'Added to Compare' : '已选对比')
                          : (locale === 'en' ? 'Compare' : '加入对比')}
                      </button>
                      {isPrepAvailable && onStartPreparation ? (
                        <button
                          type="button"
                          className="secondary btn-card-cta"
                          onClick={() => onStartPreparation(entry.routeId)}
                        >
                          {locale === 'en' ? 'Start Prep' : '开始准备'}
                        </button>
                      ) : null}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
