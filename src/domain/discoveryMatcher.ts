import type { DiscoveryAnswers } from './discoveryTypes';
import type {
  DiscoveryEvidence,
  DiscoveryRouteMatchResult,
  DiscoveryRouteRelevance
} from './discoveryMatcherTypes';
import {
  type DiscoveryRouteProfile,
  PILOT_ROUTE_PROFILES
} from './discoveryRouteProfiles';

/**
 * Pure, deterministic route matcher for the lightweight Discovery Questionnaire.
 *
 * Rules:
 * - NO ranking, scoring, percentage, or recommendation weights.
 * - Missing prerequisites are recorded as unconfirmed signals, never ineligibility.
 * - Constraint preferences inform notes without lowering relevance.
 * - Results preserve input/registry order.
 */
export function matchDiscoveryAnswers(
  answers: DiscoveryAnswers,
  profiles: readonly DiscoveryRouteProfile[] = PILOT_ROUTE_PROFILES
): readonly DiscoveryRouteMatchResult[] {
  return profiles.map((profile) => matchRoute(answers, profile));
}

function matchRoute(
  answers: DiscoveryAnswers,
  profile: DiscoveryRouteProfile
): DiscoveryRouteMatchResult {
  const directGoalHits = answers.goals.filter((g) => profile.directGoals.includes(g));
  const secondaryGoalHits = answers.goals.filter((g) => profile.secondaryGoals.includes(g));

  const hasDirectGoalHit = directGoalHits.length > 0;
  const hasSecondaryGoalHit = secondaryGoalHits.length > 0;

  const hasDirectPlanningHit =
    answers.planningContext !== null &&
    profile.directPlanningContexts.includes(answers.planningContext);

  const indicatedCorePrereqs = answers.existingAssets.filter((a) =>
    profile.corePrerequisiteAssets.includes(a)
  );
  const hasCorePrereqIndicated = indicatedCorePrereqs.length > 0;
  const hasExplicitNoOpportunity = answers.existingAssets.includes('no_concrete_opportunity');

  const isUnclearGoal =
    answers.goals.includes('exploring_unclear') || answers.goals.length === 0;

  // Destination preference filtering (known mismatch vs confirmed jurisdiction)
  const preferredJurisdictions = answers.preferredJurisdictions ?? [];
  const hasJurisdictionFilter = preferredJurisdictions.length > 0 && Boolean(profile.jurisdiction);
  const isJurisdictionMatched =
    !hasJurisdictionFilter ||
    (profile.jurisdiction ? preferredJurisdictions.includes(profile.jurisdiction) : true);

  // Determine relevance strictly following precedence:
  // 0. explicit jurisdiction mismatch -> lower_current_relevance
  // a. direct current goal hit -> worth_exploring
  // b. secondary current goal hit -> possibly_relevant
  // c. no current-goal match + direct long-term planning match:
  //    - prerequisite indicated -> possibly_relevant
  //    - prerequisite not indicated / explicit no concrete opportunity -> long_term_relevant_missing_prerequisite
  // d. unclear goal + strong route-specific prerequisite asset -> possibly_relevant
  // e. otherwise -> lower_current_relevance
  let relevance: DiscoveryRouteRelevance;

  if (!isJurisdictionMatched) {
    relevance = 'lower_current_relevance';
  } else if (hasDirectGoalHit) {
    relevance = 'worth_exploring';
  } else if (hasSecondaryGoalHit) {
    relevance = 'possibly_relevant';
  } else if (hasDirectPlanningHit) {
    if (hasCorePrereqIndicated && !hasExplicitNoOpportunity) {
      relevance = 'possibly_relevant';
    } else {
      relevance = 'long_term_relevant_missing_prerequisite';
    }
  } else if (isUnclearGoal && hasCorePrereqIndicated) {
    relevance = 'possibly_relevant';
  } else {
    relevance = 'lower_current_relevance';
  }

  // Collect explainable evidences
  const evidences: DiscoveryEvidence[] = [];

  // 0. Jurisdiction match / mismatch
  if (hasJurisdictionFilter && profile.jurisdiction) {
    evidences.push({
      kind: isJurisdictionMatched ? 'confirmed_jurisdiction' : 'jurisdiction_mismatch',
      code: `jurisdiction:${profile.jurisdiction}`,
      sourceAnswerId: profile.jurisdiction
    });
  }

  // 1. Goal hits
  for (const goal of directGoalHits) {
    evidences.push({
      kind: 'direct_goal',
      code: `goal:${goal}`,
      sourceAnswerId: goal
    });
  }

  for (const goal of secondaryGoalHits) {
    evidences.push({
      kind: 'secondary_goal',
      code: `goal:${goal}`,
      sourceAnswerId: goal
    });
  }

  // 2. Assets & Prerequisites
  for (const asset of indicatedCorePrereqs) {
    evidences.push({
      kind: 'confirmed_asset',
      code: `prereq:${asset}`,
      sourceAnswerId: asset
    });
  }

  const supportingAssetHits = answers.existingAssets.filter((a) =>
    profile.usefulSupportingAssets.includes(a)
  );
  for (const asset of supportingAssetHits) {
    evidences.push({
      kind: 'confirmed_asset',
      code: `asset:${asset}`,
      sourceAnswerId: asset
    });
  }

  // Record unconfirmed prerequisites or explicit absence
  for (const prereq of profile.corePrerequisiteAssets) {
    if (!answers.existingAssets.includes(prereq)) {
      if (hasExplicitNoOpportunity) {
        evidences.push({
          kind: 'explicit_no_opportunity',
          code: `no_concrete_opportunity:${prereq}`,
          sourceAnswerId: 'no_concrete_opportunity'
        });
      } else {
        evidences.push({
          kind: 'unconfirmed_prerequisite',
          code: `unconfirmed_prereq:${prereq}`,
          sourceAnswerId: prereq
        });
      }
    }
  }

  // 3. Planning context
  if (answers.planningContext !== null) {
    if (
      profile.directPlanningContexts.includes(answers.planningContext) ||
      profile.compatiblePlanningContexts.includes(answers.planningContext)
    ) {
      evidences.push({
        kind: 'compatible_planning',
        code: `planning:${answers.planningContext}`,
        sourceAnswerId: answers.planningContext
      });
    }
  }

  // 4. Context preferences (explanatory context only, not guarantee)
  for (const pref of answers.practicalPreferences) {
    if (profile.contextPreferences.includes(pref)) {
      evidences.push({
        kind: 'relevant_preference',
        code: `preference:${pref}`,
        sourceAnswerId: pref
      });
    }
  }

  // 5. Constraint preferences (notes only, never lowers relevance)
  for (const pref of answers.practicalPreferences) {
    if (profile.constraintPreferences.includes(pref)) {
      evidences.push({
        kind: 'constraint_note',
        code: `constraint_preference:${pref}`,
        sourceAnswerId: pref
      });
    }
  }

  return {
    routeId: profile.routeId,
    relevance,
    evidences
  };
}
