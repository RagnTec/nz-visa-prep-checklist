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
