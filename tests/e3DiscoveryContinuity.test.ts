import { describe, expect, it } from 'vitest';
import { SUPPORTED_ROUTE_OPTIONS, isRegisteredRouteId } from '../src/content/registry';
import { matchDiscoveryAnswers } from '../src/domain/discoveryMatcher';
import {
  ALL_DISCOVERY_ROUTE_PROFILES,
  getRouteDiscoveryProfile
} from '../src/domain/discoveryRouteProfiles';
import { mapDiscoveryAnswersToRouteSeed } from '../src/domain/discoveryToPreparation';
import { createEmptyDiscoveryAnswers } from '../src/domain/discoveryTypes';
import { listRouteOverviews } from '../src/domain/routeOverview';
import { buildRouteComparisonEntries } from '../src/domain/routeComparison';
import { formatRouteEvidence } from '../src/components/discoveryPresentation';

describe('E3 Discovery, Comparison, and Application Continuity', () => {
  it('covers all 21 preparation routes and 2 guide-only routes in Discovery profiles', () => {
    expect(ALL_DISCOVERY_ROUTE_PROFILES).toHaveLength(23);
    for (const option of SUPPORTED_ROUTE_OPTIONS) {
      expect(getRouteDiscoveryProfile(option.routeId)).toBeDefined();
    }
    expect(getRouteDiscoveryProfile('us-j1-exchange-visitor')).toBeDefined();
    expect(getRouteDiscoveryProfile('us-eb3-other-workers')).toBeDefined();
  });

  it('filters by preferredJurisdictions with explicit confirmed vs mismatch evidences', () => {
    const answers = {
      ...createEmptyDiscoveryAnswers(),
      goals: ['tourism_visit' as const],
      preferredJurisdictions: ['jp', 'fr']
    };

    const results = matchDiscoveryAnswers(answers, ALL_DISCOVERY_ROUTE_PROFILES);
    const jpResult = results.find((r) => r.routeId === 'jp-short-term-tourism')!;
    const nzVisitorResult = results.find((r) => r.routeId === 'nz-visitor')!;

    expect(jpResult.relevance).toBe('worth_exploring');
    expect(jpResult.evidences.some((e) => e.kind === 'confirmed_jurisdiction')).toBe(true);

    expect(nzVisitorResult.relevance).toBe('lower_current_relevance');
    expect(nzVisitorResult.evidences.some((e) => e.kind === 'jurisdiction_mismatch')).toBe(true);
  });

  it('maps Discovery answers to route-compatible seeds without overwriting existing conflicts', () => {
    const discovery = {
      ...createEmptyDiscoveryAnswers(),
      goals: ['study_degree' as const, 'tourism_visit' as const],
      existingAssets: ['school_offer' as const]
    };

    const freshSeed = mapDiscoveryAnswersToRouteSeed('nz-student-fee-paying', discovery, {});
    expect(freshSeed.seedAnswers).toEqual({ study: { hasOffer: true } });
    expect(freshSeed.mappedFields).toEqual(['study.hasOffer']);
    expect(freshSeed.skippedConflicts).toEqual([]);

    const conflictSeed = mapDiscoveryAnswersToRouteSeed('nz-student-fee-paying', discovery, {
      study: { hasOffer: false }
    });
    expect(conflictSeed.seedAnswers).toEqual({});
    expect(conflictSeed.skippedConflicts).toEqual(['study.hasOffer']);
  });

  it('builds structured cross-jurisdiction comparisons distinguishing prep vs guide-only routes', () => {
    const overviews = listRouteOverviews('zh-CN');
    const answers = {
      ...createEmptyDiscoveryAnswers(),
      goals: ['study_degree' as const]
    };
    const matches = matchDiscoveryAnswers(answers, ALL_DISCOVERY_ROUTE_PROFILES);

    const compared = buildRouteComparisonEntries(
      ['nz-student-fee-paying', 'uk-student', 'us-j1-exchange-visitor'],
      overviews,
      matches,
      'zh-CN'
    );

    expect(compared).toHaveLength(3);
    expect(compared[0].isPreparationAvailable).toBe(true);
    expect(compared[1].isPreparationAvailable).toBe(true);
    expect(compared[1].sourceSummaryLabel).toContain('待复核');
    expect(compared[2].isPreparationAvailable).toBe(false);
    expect(compared[2].preparationSummaryLabel).toContain('仅提供指南');
    expect(isRegisteredRouteId('us-j1-exchange-visitor')).toBe(false);
  });

  it('formats matching explanations in English when locale is en', () => {
    const answers = {
      ...createEmptyDiscoveryAnswers(),
      goals: ['study_degree' as const],
      existingAssets: ['no_concrete_opportunity' as const]
    };
    const matches = matchDiscoveryAnswers(answers, ALL_DISCOVERY_ROUTE_PROFILES);
    const nzMatch = matches.find((m) => m.routeId === 'nz-student-fee-paying')!;
    const presentation = formatRouteEvidence(nzMatch.evidences, 'nz-student-fee-paying', 'en');

    expect(presentation.whyShown).toContain('Your primary goal is studying or earning a qualification');
    expect(presentation.prerequisitesToClarify).toContain(
      'You indicated no concrete school offer or confirmed study place yet'
    );
  });
});
