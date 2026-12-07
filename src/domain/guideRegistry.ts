import type { RouteMaturity, VisaGuide } from './guideTypes';
import {
  NZ_STUDENT_FEE_PAYING_ROUTE_ID
} from '../content/nz/student-fee-paying';
import {
  nzStudentFeePayingGuide
} from '../content/nz/student-fee-paying/guide';
import {
  US_J1_EXCHANGE_VISITOR_ROUTE_ID,
  usJ1ExchangeVisitorGuide
} from '../content/us/j1-exchange-visitor/guide';
import {
  US_EB3_OTHER_WORKERS_ROUTE_ID,
  usEb3OtherWorkersGuide
} from '../content/us/eb3-other-workers/guide';

export const NZ_STUDENT_FEE_PAYING_MATURITY: RouteMaturity = {
  guideStatus: 'draft',
  preparationStatus: 'available'
};

const guideRegistry: ReadonlyMap<string, VisaGuide> = new Map<string, VisaGuide>([
  [NZ_STUDENT_FEE_PAYING_ROUTE_ID, nzStudentFeePayingGuide],
  [US_J1_EXCHANGE_VISITOR_ROUTE_ID, usJ1ExchangeVisitorGuide],
  [US_EB3_OTHER_WORKERS_ROUTE_ID, usEb3OtherWorkersGuide]
]);

export function getVisaGuide(routeId: string): VisaGuide | undefined {
  return guideRegistry.get(routeId);
}

export function listVisaGuides(): readonly VisaGuide[] {
  return Array.from(guideRegistry.values());
}

export function isRegisteredGuideRouteId(routeId: string): boolean {
  return guideRegistry.has(routeId);
}

/**
 * Resolves route maturity for guide and preparation capabilities.
 * Ensures NZ Student and existing checklist routes retain compatibility
 * while new guide stubs explicitly declare planned/available status.
 */
export function getRouteMaturity(routeId: string): RouteMaturity {
  const guide = guideRegistry.get(routeId);
  if (guide) {
    return guide.maturity;
  }

  if (routeId === 'nz-student-fee-paying') {
    return NZ_STUDENT_FEE_PAYING_MATURITY;
  }

  // Fallback default for known checklist packs
  return {
    guideStatus: 'planned',
    preparationStatus: 'available'
  };
}
