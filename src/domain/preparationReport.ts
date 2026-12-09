import type { RoutePack } from './route';
import type {
  ChecklistItem,
  ChecklistStatus,
  OfficialSource,
  PreparationFieldStatus
} from './types';
import {
  deriveEffectiveChecklistStatuses,
  derivePreparationFieldState,
  getActivePreparationFields
} from './preparationReadiness';
import { getAnswerValue } from './applicationFactMaterialization';
import { buildPreparationSnapshot, type PreparationStage } from './preparationSnapshot';
import {
  buildProgressiveEvidenceTraces,
  type MaterialEvidenceTrace
} from './progressivePreparation';
import { getSourceReviewState, isSafeOfficialSourceUrl, type SourceReviewPolicy } from './sourceReview';
import type { SupportedLocale } from '../i18n/types';

export interface ReportFact {
  readonly key: string;
  readonly label: string;
  readonly value: string;
}

export interface ReportFormField {
  readonly key: string;
  readonly label: string;
  readonly group?: string;
  readonly status: string;
  readonly hint?: string;
  readonly sourceTitles: readonly string[];
}

export interface ReportForm {
  readonly itemId: string;
  readonly title: string;
  readonly fields: readonly ReportFormField[];
}

export interface PreparationReport {
  readonly schemaVersion: 1;
  readonly generatedAt: string;
  readonly locale: SupportedLocale;
  readonly route: {
    readonly id: string;
    readonly title: string;
    readonly officialName?: string;
    readonly jurisdiction: string;
    readonly category: string;
    readonly disclaimer?: string;
  };
  readonly progress: {
    readonly completed: number;
    readonly total: number;
    readonly percent: number;
  };
  readonly stage: PreparationStage;
  readonly needsReviewCount: number;
  readonly sourceReviewPendingCount: number;
  readonly sourceReviewPolicy?: SourceReviewPolicy;
  readonly categories: ReadonlyArray<{
    readonly name: string;
    readonly completed: number;
    readonly total: number;
  }>;
  readonly items: readonly ChecklistItem[];
  readonly statuses: Readonly<Record<string, ChecklistStatus>>;
  readonly forms: readonly ReportForm[];
  readonly availableFacts: readonly ReportFact[];
  readonly facts: readonly ReportFact[];
  readonly factsIncluded: boolean;
  readonly unresolvedItemIds: readonly string[];
  readonly sources: readonly OfficialSource[];
  readonly progressiveTraceSummary?: {
    readonly applicableCount: number;
    readonly needsConfirmationCount: number;
    readonly nonApplicableCount: number;
    readonly productGuidanceCount: number;
    readonly traces: readonly MaterialEvidenceTrace[];
  };
}

export interface BuildPreparationReportInput {
  readonly pack: RoutePack;
  readonly items: readonly ChecklistItem[];
  readonly answers: Record<string, unknown>;
  readonly statuses: Record<string, ChecklistStatus>;
  readonly preparationFieldStatuses?: Record<string, PreparationFieldStatus>;
  readonly locale?: SupportedLocale;
  readonly includeFacts?: boolean;
  readonly generatedAt?: string;
  readonly now?: Date;
}

/**
 * Explicit allowlist of non-PII categorical/boolean questionnaire keys permitted in
 * opt-in preparation reports. Unlisted keys and free-text values are excluded.
 */
export const REPORT_FACT_ALLOWLIST: ReadonlySet<string> = new Set([
  'scope.routeAcknowledgement',
  'scope.routeConfirmed',
  'scope.standardVisitorRouteConfirmed',
  'scope.mainDestinationStatus',
  'scope.mainDestinationCountry',
  'scope.firstEntryCountryStatus',
  'scope.firstEntryCountry',
  'scope.applicationChannel',
  'scope.applicationContext',
  'scope.studyType',
  'scope.visitPurpose',
  'visit.primaryPurpose',
  'visit.hasHostOrInviter',
  'visit.hasInviterOrHost',
  'travel.itineraryStatus',
  'travel.accommodationStatus',
  'travel.multiCountryItinerary',
  'travel.countriesPlanned',
  'travel.returnOrOnwardEvidence',
  'travel.hasPreviousInternationalTravel',
  'travel.hasPreviousUkTravel',
  'funding.payer',
  'funding.source',
  'funding.fundingSource',
  'funding.sponsorRelationship',
  'funding.arrangementType',
  'documents.hasNonEnglishDocuments',
  'documents.nonEnglish',
  'documents.translationStatus',
  'documents.officialChecklistStatus',
  'application.formStatus',
  'application.appointmentStatus',
  'application.biometricsStatus',
  'application.finalReviewStatus',
  'application.ds160Status',
  'application.interviewStatus',
  'application.sevisFeeStatus',
  'application.visaFeeStatus'
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function collectAllowlistedFacts(
  pack: RoutePack,
  answers: Record<string, unknown>,
  locale: SupportedLocale
): ReportFact[] {
  const facts: ReportFact[] = [];
  const pages = Array.isArray(pack.questions?.pages) ? pack.questions.pages : [];

  for (const page of pages) {
    if (!isRecord(page) || !Array.isArray(page.elements)) continue;
    for (const element of page.elements) {
      if (!isRecord(element) || typeof element.name !== 'string') continue;
      const key = element.name;
      if (!REPORT_FACT_ALLOWLIST.has(key)) continue;

      const rawValue = getAnswerValue(answers, key);
      if (rawValue === undefined || rawValue === null || rawValue === '') continue;

      const label = typeof element.title === 'string' && element.title.trim() ? element.title.trim() : key;
      const choices = Array.isArray(element.choices) ? element.choices : [];
      const choiceMap = new Map<unknown, string>();
      for (const choice of choices) {
        if (isRecord(choice) && 'value' in choice && typeof choice.text === 'string') {
          choiceMap.set(choice.value, choice.text);
        }
      }

      if (typeof rawValue === 'boolean') {
        facts.push({
          key,
          label,
          value: locale === 'en' ? (rawValue ? 'Yes' : 'No') : (rawValue ? '是' : '否')
        });
        continue;
      }

      if (Array.isArray(rawValue)) {
        // Multi-select: every item must match a declared choice value (never arbitrary free text)
        if (choiceMap.size === 0 || rawValue.length === 0) continue;
        const formatted: string[] = [];
        let allValid = true;
        for (const entry of rawValue) {
          const text = choiceMap.get(entry);
          if (text === undefined) {
            allValid = false;
            break;
          }
          formatted.push(text);
        }
        if (allValid) {
          facts.push({ key, label, value: formatted.join(locale === 'en' ? ', ' : '、') });
        }
        continue;
      }

      // Single enum: must match a declared choice value (excludes unapproved free text / identifiers)
      if (choiceMap.size > 0 && choiceMap.has(rawValue)) {
        facts.push({ key, label, value: choiceMap.get(rawValue)! });
      }
    }
  }

  return facts;
}

/**
 * Builds a privacy-minimized structured preparation report consuming the same
 * snapshot and readiness projections used by Application Hub and future UI views.
 * Applicant facts are excluded by default (`includeFacts = false`).
 */
export function buildPreparationReport(input: BuildPreparationReportInput): PreparationReport {
  const locale: SupportedLocale = input.locale ?? 'zh-CN';
  const includeFacts = input.includeFacts === true;
  const now = input.now ?? new Date();
  const generatedAt = input.generatedAt ?? now.toISOString();

  const snapshot = buildPreparationSnapshot({
    pack: input.pack,
    items: input.items,
    answers: input.answers,
    statuses: input.statuses,
    preparationFieldStatuses: input.preparationFieldStatuses,
    surveyCompleted: true,
    now
  });

  const effectiveStatuses = deriveEffectiveChecklistStatuses(
    [...input.items],
    input.statuses,
    input.preparationFieldStatuses,
    input.answers
  );
  const itemMap = new Map(input.items.map((item) => [item.id, item]));

  const categoryMap = new Map<string, { completed: number; total: number }>();
  for (const item of input.items) {
    const entry = categoryMap.get(item.category) ?? { completed: 0, total: 0 };
    entry.total += 1;
    if (['prepared', 'not_applicable'].includes(effectiveStatuses[item.id] ?? 'not_started')) {
      entry.completed += 1;
    }
    categoryMap.set(item.category, entry);
  }
  const categories = [...categoryMap.entries()].map(([name, counts]) => ({
    name,
    completed: counts.completed,
    total: counts.total
  }));

  const forms: ReportForm[] = input.items
    .filter((item) => item.kind === 'official_form')
    .map((item) => {
      const activeFields = getActivePreparationFields(item, input.answers);
      return {
        itemId: item.id,
        title: item.title,
        fields: activeFields.map((field) => {
          const state = derivePreparationFieldState(
            item.id,
            field,
            input.preparationFieldStatuses,
            effectiveStatuses,
            [...input.items]
          );
          const sourceTitles = (field.sourceItemIds ?? [])
            .map((id) => itemMap.get(id)?.title)
            .filter((title): title is string => Boolean(title));
          return {
            key: field.fieldKey,
            label: field.label,
            ...(field.group ? { group: field.group } : {}),
            status: state.effectiveStatus,
            ...(field.hint ? { hint: field.hint } : {}),
            sourceTitles
          };
        })
      };
    });

  const activeSourceIds = new Set(input.items.flatMap((item) => item.sourceIds));
  const sources = input.pack.sources.filter((source) => activeSourceIds.has(source.id));
  const availableFacts = collectAllowlistedFacts(input.pack, input.answers, locale);
  const traces = buildProgressiveEvidenceTraces(input.answers, input.pack, locale === 'en' ? 'en' : 'zh-CN');
  const progressiveTraceSummary = {
    applicableCount: traces.filter((t) => t.applicability === 'applicable').length,
    needsConfirmationCount: traces.filter((t) => t.applicability === 'needs_confirmation').length,
    nonApplicableCount: traces.filter((t) => t.applicability === 'non_applicable').length,
    productGuidanceCount: traces.filter((t) => t.applicability === 'applicable' && t.isProductGuidance).length,
    traces
  };

  return {
    schemaVersion: 1,
    generatedAt,
    locale,
    route: {
      id: input.pack.id,
      title: input.pack.title,
      ...(input.pack.eyebrow ? { officialName: input.pack.eyebrow } : {}),
      jurisdiction: input.pack.jurisdiction,
      category: input.pack.routeCategory,
      ...(input.pack.disclaimerFooter ? { disclaimer: input.pack.disclaimerFooter } : {})
    },
    progress: {
      completed: snapshot.completedCount,
      total: snapshot.totalCount,
      percent: snapshot.percent
    },
    stage: snapshot.stage,
    needsReviewCount: snapshot.needsReviewCount,
    sourceReviewPendingCount: snapshot.sourceReviewPendingCount,
    ...(input.pack.sourceReviewPolicy ? { sourceReviewPolicy: input.pack.sourceReviewPolicy } : {}),
    categories,
    items: input.items,
    statuses: effectiveStatuses,
    forms,
    availableFacts,
    facts: includeFacts ? availableFacts : [],
    factsIncluded: includeFacts,
    unresolvedItemIds: snapshot.unresolvedItemIds,
    sources,
    progressiveTraceSummary
  };
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Renders a self-contained, escaped local HTML document for a PreparationReport.
 * Only renders clickable links for verified HTTPS official source URLs.
 */
export function renderPreparationReportHtml(
  report: PreparationReport,
  now: Date = new Date()
): string {
  const isEn = report.locale === 'en';
  const title = escapeHtml(report.route.title);
  const subtitle = report.route.officialName ? `<p>${escapeHtml(report.route.officialName)}</p>` : '';

  const factsSection = report.factsIncluded && report.facts.length > 0
    ? `<section><h2>${isEn ? 'Selected Preparation Context' : '已勾选的准备背景摘要'}</h2><ul>${
      report.facts.map((fact) => `<li><strong>${escapeHtml(fact.label)}:</strong> ${escapeHtml(fact.value)}</li>`).join('')
    }</ul></section>`
    : '';

  const itemsList = report.items
    .map((item) => {
      const status = escapeHtml(report.statuses[item.id] ?? 'not_started');
      return `<li><strong>${escapeHtml(item.title)}</strong> [${escapeHtml(item.category)}] — ${status}</li>`;
    })
    .join('');

  const formsSection = report.forms.length > 0
    ? `<section><h2>${isEn ? 'Official Form Preparation' : '官方申请表准备'}</h2>${
      report.forms.map((form) =>
        `<h3>${escapeHtml(form.title)}</h3><ul>${
          form.fields.map((f) => `<li>${escapeHtml(f.label)} — ${escapeHtml(f.status)}</li>`).join('')
        }</ul>`
      ).join('')
    }</section>`
    : '';

  const sourcesList = report.sources
    .map((source) => {
      const review = getSourceReviewState(source, report.sourceReviewPolicy, now);
      const badge = review.state === 'stored'
        ? (isEn ? 'verified' : '已核验')
        : (isEn ? 'needs review' : '待复核');
      const label = escapeHtml(source.title);
      const renderedTitle = isSafeOfficialSourceUrl(source)
        ? `<a href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer">${label}</a>`
        : label;
      return `<li>${renderedTitle} (${escapeHtml(source.publisher)} · ${badge})</li>`;
    })
    .join('');

  const disclaimer = report.route.disclaimer
    ? `<footer><p>${escapeHtml(report.route.disclaimer)}</p></footer>`
    : '';

  return `<!doctype html>
<html lang="${escapeHtml(report.locale)}">
<head>
<meta charset="utf-8">
<title>${title}</title>
</head>
<body>
<header>
<h1>${title}</h1>
${subtitle}
<p>${isEn ? 'Generated' : '生成时间'}: ${escapeHtml(report.generatedAt)} · ${report.progress.completed}/${report.progress.total} (${report.progress.percent}%)</p>
</header>
${factsSection}
<section><h2>${isEn ? 'Checklist Items' : '材料清单'}</h2><ul>${itemsList}</ul></section>
${formsSection}
<section><h2>${isEn ? 'Official Sources' : '官方来源'}</h2><ul>${sourcesList}</ul></section>
${disclaimer}
</body>
</html>`;
}
