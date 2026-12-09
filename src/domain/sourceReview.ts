import type { RoutePack } from './route';
import type { OfficialSource } from './types';

export interface SourceReviewPolicy {
  readonly staleAfterDays?: number;
}

export type SourceReviewState = 'stored' | 'needs_review';

export interface SourceReviewResult {
  readonly state: SourceReviewState;
  readonly daysSinceVerified?: number;
  readonly reason: 'stored' | 'unverified' | 'invalid_date' | 'future_date' | 'stale' | 'explicit_review';
}

const OFFICIAL_SOURCE_HOSTS = new Set([
  'china.usembassy-china.org.cn',
  'france-visas.gouv.fr',
  'home-affairs.ec.europa.eu',
  'immi.homeaffairs.gov.au',
  'studyinthestates.dhs.gov',
  'travel.state.gov',
  'www.canada.ca',
  'www.consilium.europa.eu',
  'www.dol.gov',
  'www.gov.uk',
  'www.ice.gov',
  'www.immigration.govt.nz',
  'www.irishimmigration.ie',
  'www.mofa.go.jp',
  'www.uscis.gov'
]);

export function getSourceReviewState(
  source: OfficialSource,
  policy: SourceReviewPolicy = {},
  now: Date = new Date()
): SourceReviewResult {
  if (source.reviewStatus === 'needs_review') {
    return { state: 'needs_review', reason: 'explicit_review' };
  }
  if (!source.verifiedAt) return { state: 'needs_review', reason: 'unverified' };
  const verifiedAt = Date.parse(source.verifiedAt);
  if (!Number.isFinite(verifiedAt)) return { state: 'needs_review', reason: 'invalid_date' };
  if (verifiedAt > now.getTime()) return { state: 'needs_review', reason: 'future_date' };
  const daysSinceVerified = Math.max(0, Math.floor((now.getTime() - verifiedAt) / 86_400_000));
  const staleAfterDays = policy.staleAfterDays ?? 180;
  return daysSinceVerified > staleAfterDays
    ? { state: 'needs_review', daysSinceVerified, reason: 'stale' }
    : { state: 'stored', daysSinceVerified, reason: 'stored' };
}

export function isSafeOfficialSourceUrl(source: Pick<OfficialSource, 'url'>): boolean {
  try {
    const url = new URL(source.url);
    return url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      OFFICIAL_SOURCE_HOSTS.has(url.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export interface SourceGovernanceRecord {
  readonly source: OfficialSource;
  readonly routeId: string;
  readonly jurisdiction: string;
  readonly safeOfficialUrl: boolean;
  readonly reviewResult: SourceReviewResult;
  readonly linkedItemIds: readonly string[];
  readonly linkedRuleIds: readonly string[];
  readonly isReferencedByChecklist: boolean;
}

export interface RouteSourceGovernanceAudit {
  readonly routeId: string;
  readonly jurisdiction: string;
  readonly totalSources: number;
  readonly storedCount: number;
  readonly needsReviewCount: number;
  readonly unverifiedCount: number;
  readonly staleCount: number;
  readonly unsafeUrlCount: number;
  readonly unreferencedSourceIds: readonly string[];
  readonly itemsWithoutAnySourceIds: readonly string[];
  readonly itemsWithoutVerifiedSourceIds: readonly string[];
  readonly records: readonly SourceGovernanceRecord[];
}

/**
 * Audits all official sources for a RoutePack without mutating or promoting
 * URL existence/host checks into verification status.
 */
export function auditRouteSources(
  pack: RoutePack,
  now: Date = new Date()
): RouteSourceGovernanceAudit {
  const records: SourceGovernanceRecord[] = [];
  const verifiedSourceIds = new Set<string>();
  let storedCount = 0;
  let needsReviewCount = 0;
  let unverifiedCount = 0;
  let staleCount = 0;
  let unsafeUrlCount = 0;
  const unreferencedSourceIds: string[] = [];

  for (const source of pack.sources) {
    const safeOfficialUrl = isSafeOfficialSourceUrl(source);
    const reviewResult = getSourceReviewState(source, pack.sourceReviewPolicy, now);
    const linkedItemIds = pack.items
      .filter((item) => item.sourceIds.includes(source.id))
      .map((item) => item.id);
    const linkedItemSet = new Set(linkedItemIds);
    const linkedRuleIds = pack.rules
      .filter((rule) => rule.addChecklistItems.some((id) => linkedItemSet.has(id)))
      .map((rule) => rule.id);

    if (!safeOfficialUrl) unsafeUrlCount++;
    if (reviewResult.state === 'stored') {
      storedCount++;
      verifiedSourceIds.add(source.id);
    } else {
      needsReviewCount++;
      if (reviewResult.reason === 'unverified' || reviewResult.reason === 'explicit_review') {
        unverifiedCount++;
      } else if (reviewResult.reason === 'stale') {
        staleCount++;
      }
    }
    if (linkedItemIds.length === 0) {
      unreferencedSourceIds.push(source.id);
    }

    records.push({
      source,
      routeId: pack.id,
      jurisdiction: pack.jurisdiction,
      safeOfficialUrl,
      reviewResult,
      linkedItemIds,
      linkedRuleIds,
      isReferencedByChecklist: linkedItemIds.length > 0
    });
  }

  const itemsWithoutAnySourceIds = pack.items
    .filter(
      (item) =>
        item.evidenceLayer !== 'product_guidance' &&
        item.sourceIds.length === 0
    )
    .map((item) => item.id);

  const itemsWithoutVerifiedSourceIds = pack.items
    .filter(
      (item) =>
        item.evidenceLayer !== 'product_guidance' &&
        !item.sourceIds.some((id) => verifiedSourceIds.has(id))
    )
    .map((item) => item.id);

  return {
    routeId: pack.id,
    jurisdiction: pack.jurisdiction,
    totalSources: pack.sources.length,
    storedCount,
    needsReviewCount,
    unverifiedCount,
    staleCount,
    unsafeUrlCount,
    unreferencedSourceIds,
    itemsWithoutAnySourceIds,
    itemsWithoutVerifiedSourceIds,
    records
  };
}

export function auditAllRouteSources(
  packs: readonly RoutePack[],
  now: Date = new Date()
): readonly RouteSourceGovernanceAudit[] {
  return packs.map((pack) => auditRouteSources(pack, now));
}
