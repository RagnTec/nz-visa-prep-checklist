/**
 * Pure domain contracts for explainable discovery route matching.
 *
 * Rules:
 * - Deterministic and explainable only.
 * - NO numeric scoring, probability, percentage, or ranking.
 * - Missing prerequisite is evidence of what is not yet indicated,
 *   never a legal ineligibility or disqualification conclusion.
 */

export type DiscoveryRouteRelevance =
  | 'worth_exploring'
  | 'possibly_relevant'
  | 'long_term_relevant_missing_prerequisite'
  | 'lower_current_relevance';

export type DiscoveryEvidenceKind =
  | 'direct_goal'
  | 'secondary_goal'
  | 'confirmed_asset'
  | 'confirmed_jurisdiction'
  | 'jurisdiction_mismatch'
  | 'unconfirmed_prerequisite'
  | 'explicit_no_opportunity'
  | 'compatible_planning'
  | 'relevant_preference'
  | 'constraint_note';

export interface DiscoveryEvidence {
  readonly kind: DiscoveryEvidenceKind;
  readonly code: string;
  readonly sourceAnswerId?: string;
}

export interface DiscoveryRouteMatchResult {
  readonly routeId: string;
  readonly relevance: DiscoveryRouteRelevance;
  readonly evidences: readonly DiscoveryEvidence[];
}

/**
 * Pure helper to extract evidence codes filtered by kind.
 * Does not establish a secondary canonical state.
 */
export function getEvidenceCodesByKind(
  evidences: readonly DiscoveryEvidence[],
  kind: DiscoveryEvidenceKind
): readonly string[] {
  return evidences.filter((e) => e.kind === kind).map((e) => e.code);
}
