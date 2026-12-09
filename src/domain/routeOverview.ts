import {
  SUPPORTED_ROUTE_OPTIONS,
  getRoutePack,
  isRegisteredRouteId,
  type RouteOption
} from '../content/registry';
import {
  DEFAULT_LOCALE,
  formatJurisdictionLabel,
  formatRouteCategoryLabel,
  formatRouteDisplayName
} from '../i18n';
import type { AvailableLocale } from '../i18n/types';
import { getRouteDiscoveryProfile } from './discoveryRouteProfiles';
import { getVisaGuide, listVisaGuides } from './guideRegistry';
import type { VisaGuide } from './guideTypes';
import type { RouteCategory, RoutePack } from './route';
import type { RouteCapabilities } from './routeMaturity';
import type { OfficialSource } from './types';

export interface RouteOverviewEntry {
  readonly routeId: string;
  readonly jurisdiction: string;
  readonly jurisdictionLabel: string;
  readonly routeCategory: RouteCategory;
  readonly title: string;
  readonly officialName?: string;
  readonly authorityName?: string;
  readonly shortDescription: string;
  readonly primaryPurposeLabel: string;
  readonly coreDependency?: string;
  readonly submissionChannelLabel?: string;
  readonly keyConsiderations: readonly string[];
  readonly disclaimerFooter?: string;
  readonly sources: readonly OfficialSource[];
  readonly capabilities: RouteCapabilities;
  readonly guide?: VisaGuide;
}

function inferGuideCategory(guide: VisaGuide): RouteCategory {
  if (guide.purposeTags.some((t) => /学习|留学|学生/.test(t))) {
    return 'study';
  }
  if (guide.purposeTags.some((t) => /旅游|访问|探亲/.test(t))) {
    return 'visit';
  }
  return 'work';
}

function mapGuideSources(guide: VisaGuide): readonly OfficialSource[] {
  return guide.sources.map((src) => ({
    id: src.id,
    title: src.title,
    publisher: src.authority,
    url: src.url,
    checkedAt: src.lastVerified
  }));
}

function buildCapabilities(
  routeId: string,
  pack: RoutePack | undefined,
  guide: VisaGuide | undefined
): RouteCapabilities {
  const hasPreparation = isRegisteredRouteId(routeId);
  const hasOfficialForm = Boolean(pack?.items.some((item) => item.kind === 'official_form'));
  const hasGenerationTask = (pack?.generationTasks?.length ?? 0) > 0;

  return {
    basicOverviewStatus: 'available',
    guideStatus: guide?.maturity.guideStatus ?? pack?.maturity?.guideStatus ?? 'planned',
    discoveryStatus: getRouteDiscoveryProfile(routeId) ? 'supported' : 'not_covered',
    preparationStatus: hasPreparation
      ? (pack?.maturity?.preparationStatus ?? 'available')
      : (guide?.maturity.preparationStatus ?? 'planned'),
    officialFormStatus: hasOfficialForm ? 'available' : 'planned',
    generationAssistanceStatus: hasGenerationTask ? 'available' : 'planned'
  };
}

function buildEntryFromOption(
  option: RouteOption,
  locale: AvailableLocale
): RouteOverviewEntry {
  const pack = getRoutePack(option.routeId);
  const guide = getVisaGuide(option.routeId);
  const capabilities = buildCapabilities(option.routeId, pack, guide);
  const localizedTitle =
    locale === 'en'
      ? formatRouteDisplayName(option.routeId, locale)
      : (guide?.title ?? formatRouteDisplayName(option.routeId, locale));

  const shortDescription =
    locale === 'en'
      ? (pack.descriptionEn ?? guide?.snapshot?.oneLineExplanation ?? guide?.quickOverview.whatItIs ?? option.description)
      : (guide?.snapshot?.oneLineExplanation ?? guide?.quickOverview.whatItIs ?? option.description);

  const primaryPurposeLabel =
    locale === 'en'
      ? formatRouteCategoryLabel(option.routeCategory, locale)
      : (guide?.snapshot?.primaryPurposes?.[0] ??
          guide?.purposeTags[0] ??
          formatRouteCategoryLabel(option.routeCategory, locale));

  const coreDependency =
    guide?.snapshot?.keyDependencies?.[0] ??
    guide?.snapshot?.corePrerequisites?.[0];

  const submissionChannelLabel = pack.applicationContext?.submissionChannel;

  const derivedConsiderations: string[] = [];
  if (pack.applicationContext?.consularJurisdictionNote) {
    derivedConsiderations.push(pack.applicationContext.consularJurisdictionNote);
  }
  if (pack.applicationContext?.issuanceFormat) {
    derivedConsiderations.push(
      locale === 'en'
        ? `Issuance format: ${pack.applicationContext.issuanceFormat}`
        : `签发形式：${pack.applicationContext.issuanceFormat}`
    );
  }

  const keyConsiderations =
    guide?.snapshot?.earlyMajorConstraints ??
    guide?.quickOverview.importantConstraints ??
    derivedConsiderations;

  return {
    routeId: option.routeId,
    jurisdiction: option.jurisdiction,
    jurisdictionLabel: formatJurisdictionLabel(option.jurisdiction, locale),
    routeCategory: option.routeCategory,
    title: localizedTitle,
    officialName: pack.eyebrow ?? option.eyebrow,
    authorityName: pack.authorityName,
    shortDescription,
    primaryPurposeLabel,
    coreDependency,
    submissionChannelLabel,
    keyConsiderations,
    disclaimerFooter: pack.disclaimerFooter,
    sources: pack.sources,
    capabilities,
    guide
  };
}

function buildEntryFromGuideOnly(
  guide: VisaGuide,
  locale: AvailableLocale
): RouteOverviewEntry {
  const routeCategory = inferGuideCategory(guide);
  const capabilities = buildCapabilities(guide.routeId, undefined, guide);
  const localizedTitle =
    locale === 'en' ? formatRouteDisplayName(guide.routeId, locale) : guide.title;

  return {
    routeId: guide.routeId,
    jurisdiction: guide.countryOrRegion,
    jurisdictionLabel: formatJurisdictionLabel(guide.countryOrRegion, locale),
    routeCategory,
    title: localizedTitle,
    officialName: guide.shortTitle,
    authorityName: guide.sources[0]?.authority,
    shortDescription: guide.snapshot?.oneLineExplanation ?? guide.quickOverview.whatItIs,
    primaryPurposeLabel:
      locale === 'en'
        ? formatRouteCategoryLabel(routeCategory, locale)
        : (guide.snapshot?.primaryPurposes?.[0] ??
            guide.purposeTags[0] ??
            formatRouteCategoryLabel(routeCategory, locale)),
    coreDependency:
      guide.snapshot?.keyDependencies?.[0] ??
      guide.snapshot?.corePrerequisites?.[0],
    keyConsiderations:
      guide.snapshot?.earlyMajorConstraints ??
      guide.quickOverview.importantConstraints,
    sources: mapGuideSources(guide),
    capabilities,
    guide
  };
}

/**
 * Projects all routes from the shared route authority (`SUPPORTED_ROUTE_OPTIONS`)
 * plus any canonical-only registered `VisaGuide` entries not present in the prep registry.
 * Public exports sanitize `guideRegistry`, so public projections contain strictly the approved routes.
 */
export function listRouteOverviews(
  locale: AvailableLocale = DEFAULT_LOCALE
): readonly RouteOverviewEntry[] {
  const entries = SUPPORTED_ROUTE_OPTIONS.map((option) =>
    buildEntryFromOption(option, locale)
  );
  const seenIds = new Set(entries.map((e) => e.routeId));

  for (const guide of listVisaGuides()) {
    if (!seenIds.has(guide.routeId)) {
      entries.push(buildEntryFromGuideOnly(guide, locale));
      seenIds.add(guide.routeId);
    }
  }

  return entries;
}

export function getRouteOverview(
  routeId: string,
  locale: AvailableLocale = DEFAULT_LOCALE
): RouteOverviewEntry | undefined {
  return listRouteOverviews(locale).find((entry) => entry.routeId === routeId);
}
