import { getRoutePack, isRegisteredRouteId } from '../content/registry';
import type { AvailableLocale } from '../i18n/types';
import type { DiscoveryRouteMatchResult } from './discoveryMatcherTypes';
import { getRouteQuestionInventory } from './progressivePreparation';
import type { RouteOverviewEntry } from './routeOverview';
import { getSourceReviewState } from './sourceReview';
import { formatRouteEvidence } from '../components/discoveryPresentation';

export interface RouteComparisonEntry {
  readonly routeId: string;
  readonly title: string;
  readonly officialName?: string;
  readonly jurisdictionLabel: string;
  readonly primaryPurposeLabel: string;
  readonly mainConditions: string;
  readonly materialCategories: readonly string[];
  readonly unresolvedQuestions: readonly string[];
  readonly sourceSummaryLabel: string;
  readonly sourceTitles: readonly string[];
  readonly preparationSummaryLabel: string;
  readonly isPreparationAvailable: boolean;
}

export function buildRouteComparisonEntries(
  routeIds: readonly string[],
  overviews: readonly RouteOverviewEntry[],
  matchResults: readonly DiscoveryRouteMatchResult[],
  locale: AvailableLocale
): readonly RouteComparisonEntry[] {
  const overviewById = new Map(overviews.map((o) => [o.routeId, o]));
  const matchById = new Map(matchResults.map((m) => [m.routeId, m]));
  const isEn = locale === 'en';

  return routeIds
    .map((routeId) => overviewById.get(routeId))
    .filter((entry): entry is RouteOverviewEntry => Boolean(entry))
    .map((entry) => {
      const isPrep = isRegisteredRouteId(entry.routeId);
      const pack = isPrep ? getRoutePack(entry.routeId) : undefined;
      const match = matchById.get(entry.routeId);
      const evidence = match ? formatRouteEvidence(match.evidences, entry.routeId, locale) : null;

      const materialCategories = pack
        ? Array.from(new Set(pack.items.map((item) => item.category))).slice(0, 6)
        : [isEn ? 'Guide only (no preparation checklist)' : '仅路线指南（暂无材料清单）'];

      const unresolvedQuestions: string[] = [];
      if (evidence?.prerequisitesToClarify.length) {
        unresolvedQuestions.push(...evidence.prerequisitesToClarify);
      }
      if (pack) {
        const inv = getRouteQuestionInventory(pack);
        unresolvedQuestions.push(
          isEn
            ? `Quick Prep: ${inv.quickQuestionCount} key questions · Detailed: ${inv.detailedQuestionCount}`
            : `快速准备 ${inv.quickQuestionCount} 题 · 详细问卷共 ${inv.detailedQuestionCount} 题`
        );
      } else {
        unresolvedQuestions.push(isEn ? 'Guide-only route (no interactive questionnaire)' : '仅提供指南说明（无交互问卷）');
      }

      let reviewPendingCount = 0;
      for (const source of entry.sources) {
        if (getSourceReviewState(source, pack?.sourceReviewPolicy).state === 'needs_review') {
          reviewPendingCount++;
        }
      }
      const sourceSummaryLabel =
        entry.sources.length === 0
          ? isEn
            ? 'No official sources recorded'
            : '暂无记录的官方来源'
          : reviewPendingCount > 0
          ? isEn
            ? `${entry.sources.length} source(s) (${reviewPendingCount} pending review)`
            : `${entry.sources.length} 条官方来源（${reviewPendingCount} 条待复核）`
          : isEn
          ? `${entry.sources.length} stored official source(s)`
          : `${entry.sources.length} 条已记录官方来源`;

      const mainConditions =
        entry.coreDependency ??
        (entry.keyConsiderations[0] ||
          (isEn ? 'Not explicitly summarized — check official sources' : '暂未摘要 — 请对照官方来源确认'));

      const preparationSummaryLabel = isPrep
        ? entry.capabilities.officialFormStatus === 'available'
          ? isEn
            ? 'Quick & Detailed Prep + Official Form'
            : '支持快速/详细准备及官方表格辅助'
          : isEn
          ? 'Quick & Detailed Prep'
          : '支持快速/详细材料准备'
        : isEn
        ? 'Guide Only'
        : '仅提供指南（不可创建准备档案）';

      return {
        routeId: entry.routeId,
        title: entry.title,
        officialName: entry.officialName,
        jurisdictionLabel: entry.jurisdictionLabel,
        primaryPurposeLabel: entry.primaryPurposeLabel,
        mainConditions,
        materialCategories,
        unresolvedQuestions,
        sourceSummaryLabel,
        sourceTitles: entry.sources.slice(0, 3).map((s) => `${s.title} (${s.publisher})`),
        preparationSummaryLabel,
        isPreparationAvailable: isPrep
      };
    });
}
