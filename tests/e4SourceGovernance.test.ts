import { describe, expect, it } from 'vitest';
import { SUPPORTED_ROUTE_OPTIONS, getRoutePack } from '../src/content/registry';
import { auditAllRouteSources, auditRouteSources } from '../src/domain/sourceReview';
import {
  ESTABLISHED_ROUTE_QUESTIONNAIRE_IDS,
  buildDetailedQuestionsSchema,
  buildProgressiveEvidenceTraces,
  getRoutePreparationDepth,
  getRouteQuestionInventory
} from '../src/domain/progressivePreparation';
import { buildPreparationReport } from '../src/domain/preparationReport';
import { getRouteOverview } from '../src/domain/routeOverview';

describe('E4 Official Source Governance & Evidence-Linked Preparation', () => {
  it('audits all 21 preparation routes without promoting URL host safety to verified status', () => {
    const packs = SUPPORTED_ROUTE_OPTIONS.map((o) => getRoutePack(o.routeId));
    const audits = auditAllRouteSources(packs);

    expect(audits).toHaveLength(21);
    for (const audit of audits) {
      expect(audit.totalSources).toBeGreaterThan(0);
      expect(audit.unsafeUrlCount).toBe(0);
      expect(audit.storedCount + audit.needsReviewCount).toBe(audit.totalSources);
    }

    // E1 routes with unverified sources must remain needs_review despite safe official URLs
    const ieStudyAudit = auditRouteSources(getRoutePack('ie-long-stay-study'));
    expect(ieStudyAudit.needsReviewCount).toBeGreaterThan(0);
    expect(ieStudyAudit.unverifiedCount).toBeGreaterThan(0);
    expect(ieStudyAudit.storedCount).toBe(0);
  });

  it('provides category-aware and route-specific supplemental depth across all 14 compact routes while preserving 7 established questionnaires', () => {
    const packs = SUPPORTED_ROUTE_OPTIONS.map((o) => getRoutePack(o.routeId));
    const compactPacks = packs.filter(
      (p) => getRoutePreparationDepth(p) === 'compact_with_supplemental'
    );
    const establishedPacks = packs.filter(
      (p) => getRoutePreparationDepth(p) === 'established_route_questionnaire'
    );

    expect(establishedPacks.map((p) => p.id).sort()).toEqual(
      [...ESTABLISHED_ROUTE_QUESTIONNAIRE_IDS].sort()
    );
    expect(establishedPacks).toHaveLength(7);
    expect(compactPacks).toHaveLength(14);
    expect(compactPacks.some((p) => p.id === 'us-f1-student')).toBe(true);

    for (const pack of establishedPacks) {
      expect(getRouteQuestionInventory(pack).supplementalQuestionCount).toBe(0);
    }
    for (const pack of compactPacks) {
      expect(getRouteQuestionInventory(pack).supplementalQuestionCount).toBeGreaterThan(0);
    }

    for (const pack of packs) {
      const inv = getRouteQuestionInventory(pack);
      expect(inv.quickQuestionCount).toBeGreaterThanOrEqual(2);
      expect(inv.quickQuestionCount).toBeLessThanOrEqual(5);
      expect(inv.hasDetailedQuestions).toBe(true);
    }

    const ukStudent = getRoutePack('uk-student');
    const ukVisitor = getRoutePack('uk-standard-visitor');
    const caPgwp = getRoutePack('ca-post-graduation-work-permit');
    const nzChild = getRoutePack('nz-dependent-child-student');
    const nzPartner = getRoutePack('nz-partner-of-student-work');
    const caEmployer = getRoutePack('ca-employer-specific-work-permit');

    expect(JSON.stringify(buildDetailedQuestionsSchema(ukStudent, 'zh-CN'))).toContain('prep.studyOfferAndFundingStatus');
    expect(JSON.stringify(buildDetailedQuestionsSchema(ukVisitor, 'zh-CN'))).toContain('prep.travelItineraryAndTiesCheck');
    expect(JSON.stringify(buildDetailedQuestionsSchema(caPgwp, 'zh-CN'))).toContain('PGWP');
    expect(JSON.stringify(buildDetailedQuestionsSchema(nzChild, 'zh-CN'))).toContain('监护/同意文件');
    expect(JSON.stringify(buildDetailedQuestionsSchema(nzPartner, 'zh-CN'))).toContain('支持方配偶');
    expect(JSON.stringify(buildDetailedQuestionsSchema(caEmployer, 'zh-CN'))).toContain('LMIA');
  });

  it('traces applicant answers to material recommendations and official sources while separating product guidance', () => {
    const pack = getRoutePack('uk-student');
    const answers = {
      scope: { isInScope: 'yes' },
      study: { requiresAtasOrTb: 'yes_tb' },
      funding: { differentialEvidence: 'applicable' },
      prep: { studyOfferAndFundingStatus: 'pending_or_unsure' }
    };

    const traces = buildProgressiveEvidenceTraces(answers, pack, 'zh-CN');
    const guidanceTrace = traces.find((t) => t.itemId === 'prep.guidance.studyDocumentReadiness');
    expect(guidanceTrace).toBeDefined();
    expect(guidanceTrace?.applicability).toBe('applicable');
    expect(guidanceTrace?.applicabilityBasis).toBe('single_rule');
    expect(guidanceTrace?.isProductGuidance).toBe(true);
    expect(guidanceTrace?.missingSourceReference).toBe(false);
    expect(guidanceTrace?.triggerFields).toContain('prep.studyOfferAndFundingStatus');
    expect(guidanceTrace?.officialSources.length).toBeGreaterThan(0);
    expect(guidanceTrace?.officialSources.every((s) => s.reviewState === 'needs_review')).toBe(true);
    expect(guidanceTrace?.officialSources.every((s) => s.reviewReason === 'explicit_review' || s.reviewReason === 'unverified')).toBe(true);

    const report = buildPreparationReport({
      pack,
      items: [],
      answers,
      statuses: {}
    });
    expect(report.progressiveTraceSummary?.productGuidanceCount).toBe(1);
    expect(report.progressiveTraceSummary?.applicableCount).toBeGreaterThan(0);
  });

  it('enriches lightweight route overviews from structured RoutePack context without mislabeling submission channels as coreDependency', () => {
    const ukStudentOverview = getRouteOverview('uk-student', 'zh-CN');
    expect(ukStudentOverview?.coreDependency).toBeUndefined();
    expect(ukStudentOverview?.submissionChannelLabel).toBeTruthy();
    expect(ukStudentOverview?.keyConsiderations.length).toBeGreaterThan(0);
  });
});
