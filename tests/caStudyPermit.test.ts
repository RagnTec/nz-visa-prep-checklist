import { describe, expect, it } from 'vitest';
import { getRoutePack, DEFAULT_ROUTE_ID } from '../src/content/registry';
import {
  caStudyPermitRoutePack,
  resolveFundingSchedule,
  HISTORICAL_SCHEDULE_2024,
  LATEST_PUBLISHED_SCHEDULE_2025,
  FUNDING_RECHECK_ON_OR_AFTER
} from '../src/content/ca/study-permit';
import { generateChecklist } from '../src/domain/checklist';
import { evidenceLayerLabels } from '../src/components/ChecklistView';
import { parseLocalDate } from '../src/domain/localDate';
import type { ChecklistItem, ChecklistRule, OfficialSource } from '../src/domain/types';

describe('Canada Study Permit - RoutePack & Vertical Slices', () => {
  const baseStandardPostSecondaryAnswers = {
    scope: {
      applicationLocation: 'outside_canada',
      destinationProvince: 'outside_quebec',
      studyType: 'post_secondary'
    },
    submission: {
      hasPlannedDate: 'yes',
      plannedSubmissionDate: '2026-03-01'
    },
    admission: {
      dliStatus: 'confirmed_dli',
      institutionType: 'public',
      programLevel: 'undergraduate_degree',
      otherPalException: 'none_known'
    },
    funding: {
      peopleComingToCanadaStatus: 'known',
      peopleComingToCanadaCount: 1,
      programDuration: 'one_year'
    }
  };

  function getChecklistEffectsAndItems(answers: Record<string, unknown>) {
    const effects = caStudyPermitRoutePack.evaluateEffects(answers, { checklistGenerated: true });
    const items = generateChecklist(
      effects.answersForChecklist,
      caStudyPermitRoutePack.items as ChecklistItem[],
      caStudyPermitRoutePack.rules as ChecklistRule[]
    );
    const derivedEffects = (effects.answersForChecklist._effects ?? {}) as Record<string, unknown>;
    return {
      effects,
      derivedEffects,
      items,
      itemIds: items.map((item) => item.id)
    };
  }

  describe('Admission Vertical Slice (Slice 2 Regression)', () => {
    it('CA-ADMISSION-01: Ordinary outside-Canada, non-Quebec post-secondary DLI applicant gets LOA and standard PAL/TAL', () => {
      const { itemIds } = getChecklistEffectsAndItems(baseStandardPostSecondaryAnswers);

      expect(itemIds).toContain('ca.admission.loa');
      expect(itemIds).toContain('ca.admission.palTal');
      expect(itemIds).not.toContain('ca.admission.dliStatusReview');
      expect(itemIds).not.toContain('ca.admission.palTalExemptionEvidence');
      expect(itemIds).not.toContain('ca.admission.palTalOtherExemptionReview');
      expect(itemIds).not.toContain('ca.admission.palTalRequirementReview');
      expect(itemIds).not.toContain('ca.application.scopeReview');
    });

    it('Section 1 Case A: not_verified DLI + public graduate master on/after 2026 produces DLI review and requirement review, NO LOA, NO PAL/TAL, NO exemption evidence', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        admission: {
          dliStatus: 'not_verified',
          institutionType: 'public',
          programLevel: 'masters_degree',
          degreeGranting: 'degree_granting',
          otherPalException: 'none_known'
        }
      };
      const { itemIds, effects } = getChecklistEffectsAndItems(answers);

      expect(effects.answersForChecklist._effects).toMatchObject({
        hasConfirmedDli: false,
        dliReviewNeeded: true,
        hasPublicGraduateExceptionContext: false,
        palTalReviewNeeded: true,
        isLoaRequired: false
      });
      expect(itemIds).toContain('ca.admission.dliStatusReview');
      expect(itemIds).toContain('ca.admission.palTalRequirementReview');
      expect(itemIds).not.toContain('ca.admission.loa');
      expect(itemIds).not.toContain('ca.admission.palTal');
      expect(itemIds).not.toContain('ca.admission.palTalExemptionEvidence');
    });

    it('Section 1 Case B: not_verified DLI + undergraduate + none_known produces DLI review and requirement review, NO definitive ordinary PAL/TAL, NO LOA', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        admission: {
          dliStatus: 'not_verified',
          institutionType: 'public',
          programLevel: 'undergraduate_degree',
          otherPalException: 'none_known'
        }
      };
      const { itemIds, effects } = getChecklistEffectsAndItems(answers);

      expect(effects.answersForChecklist._effects).toMatchObject({
        hasConfirmedDli: false,
        dliReviewNeeded: true,
        palTalReviewNeeded: true,
        isStandardPalTalRequired: false,
        isLoaRequired: false
      });
      expect(itemIds).toContain('ca.admission.dliStatusReview');
      expect(itemIds).toContain('ca.admission.palTalRequirementReview');
      expect(itemIds).not.toContain('ca.admission.loa');
      expect(itemIds).not.toContain('ca.admission.palTal');
    });

    it('Section 1 Case C: unclear DLI produces same conservative review behavior', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        admission: {
          dliStatus: 'unclear',
          institutionType: 'public',
          programLevel: 'masters_degree',
          degreeGranting: 'degree_granting'
        }
      };
      const { itemIds, effects } = getChecklistEffectsAndItems(answers);

      expect(effects.answersForChecklist._effects).toMatchObject({
        hasConfirmedDli: false,
        dliReviewNeeded: true,
        hasPublicGraduateExceptionContext: false,
        palTalReviewNeeded: true,
        isLoaRequired: false
      });
      expect(itemIds).toContain('ca.admission.dliStatusReview');
      expect(itemIds).toContain('ca.admission.palTalRequirementReview');
      expect(itemIds).not.toContain('ca.admission.loa');
      expect(itemIds).not.toContain('ca.admission.palTal');
      expect(itemIds).not.toContain('ca.admission.palTalExemptionEvidence');
    });

    it('Public DLI + degree-granting master with no planned submission date generates requirement review, NOT exemption evidence or ordinary PAL/TAL', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        submission: {
          hasPlannedDate: 'not_yet_scheduled'
        },
        admission: {
          dliStatus: 'confirmed_dli',
          institutionType: 'public',
          programLevel: 'masters_degree',
          degreeGranting: 'degree_granting',
          otherPalException: 'none_known'
        }
      };
      const { itemIds, effects } = getChecklistEffectsAndItems(answers);

      expect(effects.answersForChecklist._effects).toMatchObject({
        submissionDateApplicability: 'unknown',
        hasPublicGraduateExceptionContext: false
      });
      expect(itemIds).toContain('ca.admission.loa');
      expect(itemIds).toContain('ca.admission.palTalRequirementReview');
      expect(itemIds).not.toContain('ca.admission.palTalExemptionEvidence');
      expect(itemIds).not.toContain('ca.admission.palTal');
    });

    it('Public DLI + degree-granting master with invalid planned date produces validation error, review, and no exemption', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        submission: {
          hasPlannedDate: 'yes',
          plannedSubmissionDate: 'invalid-date'
        },
        admission: {
          dliStatus: 'confirmed_dli',
          institutionType: 'public',
          programLevel: 'masters_degree',
          degreeGranting: 'degree_granting',
          otherPalException: 'none_known'
        }
      };
      const { itemIds, effects } = getChecklistEffectsAndItems(answers);

      expect(effects.validationErrors).toHaveProperty('submission.plannedSubmissionDate');
      expect(effects.answersForChecklist._effects).toMatchObject({
        submissionDateApplicability: 'unknown',
        hasPublicGraduateExceptionContext: false
      });
      expect(itemIds).toContain('ca.admission.palTalRequirementReview');
      expect(itemIds).not.toContain('ca.admission.palTalExemptionEvidence');
      expect(itemIds).not.toContain('ca.admission.palTal');
    });

    it('Public DLI + degree-granting master with planned date before 2026-01-01 must NOT use 2026 graduate exemption', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        submission: {
          hasPlannedDate: 'yes',
          plannedSubmissionDate: '2025-11-15'
        },
        admission: {
          dliStatus: 'confirmed_dli',
          institutionType: 'public',
          programLevel: 'masters_degree',
          degreeGranting: 'degree_granting',
          otherPalException: 'none_known'
        }
      };
      const { itemIds, effects } = getChecklistEffectsAndItems(answers);

      expect(effects.answersForChecklist._effects).toMatchObject({
        submissionDateApplicability: 'before_2026',
        hasPublicGraduateExceptionContext: false
      });
      expect(itemIds).toContain('ca.admission.palTal');
      expect(itemIds).not.toContain('ca.admission.palTalExemptionEvidence');
    });

    it('Public DLI + degree-granting master with valid date on/after 2026-01-01 gets graduate exemption evidence review', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        submission: {
          hasPlannedDate: 'yes',
          plannedSubmissionDate: '2026-03-01'
        },
        admission: {
          dliStatus: 'confirmed_dli',
          institutionType: 'public',
          programLevel: 'masters_degree',
          degreeGranting: 'degree_granting'
        }
      };
      const { itemIds, effects } = getChecklistEffectsAndItems(answers);

      expect(effects.answersForChecklist._effects).toMatchObject({
        submissionDateApplicability: 'on_or_after_2026',
        hasPublicGraduateExceptionContext: true
      });
      expect(itemIds).toContain('ca.admission.loa');
      expect(itemIds).toContain('ca.admission.palTalExemptionEvidence');
      expect(itemIds).not.toContain('ca.admission.palTal');
      expect(itemIds).not.toContain('ca.admission.palTalRequirementReview');
    });

    it('CA-ADMISSION-03: Public DLI + degree-granting doctoral program on/after 2026 generates LOA and graduate exemption evidence', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        admission: {
          dliStatus: 'confirmed_dli',
          institutionType: 'public',
          programLevel: 'doctoral_degree',
          degreeGranting: 'degree_granting'
        }
      };
      const { itemIds, effects } = getChecklistEffectsAndItems(answers);

      expect(effects.answersForChecklist._effects).toMatchObject({
        hasPublicGraduateExceptionContext: true
      });
      expect(itemIds).toContain('ca.admission.loa');
      expect(itemIds).toContain('ca.admission.palTalExemptionEvidence');
      expect(itemIds).not.toContain('ca.admission.palTal');
    });

    it('CA-ADMISSION-04: Private institution + master program must NOT use public DLI graduate exemption', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        admission: {
          dliStatus: 'confirmed_dli',
          institutionType: 'private',
          programLevel: 'masters_degree',
          degreeGranting: 'degree_granting',
          otherPalException: 'none_known'
        }
      };
      const { itemIds } = getChecklistEffectsAndItems(answers);

      expect(itemIds).toContain('ca.admission.loa');
      expect(itemIds).toContain('ca.admission.palTal');
      expect(itemIds).not.toContain('ca.admission.palTalExemptionEvidence');
    });

    it('CA-ADMISSION-05: Public institution + non-degree graduate diploma must NOT use degree-granting master/doctoral exemption', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        admission: {
          dliStatus: 'confirmed_dli',
          institutionType: 'public',
          programLevel: 'other_post_secondary',
          otherPalException: 'none_known'
        }
      };
      const { itemIds } = getChecklistEffectsAndItems(answers);

      expect(itemIds).toContain('ca.admission.loa');
      expect(itemIds).toContain('ca.admission.palTal');
      expect(itemIds).not.toContain('ca.admission.palTalExemptionEvidence');
    });

    it('Inside-Canada + ordinary undergraduate generates scope review, no ordinary PAL/TAL, no LOA', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        scope: {
          applicationLocation: 'inside_canada',
          destinationProvince: 'outside_quebec',
          studyType: 'post_secondary'
        }
      };
      const { itemIds, effects } = getChecklistEffectsAndItems(answers);

      expect(effects.answersForChecklist._effects).toMatchObject({
        isSupportedBaseScope: false,
        scopeReviewNeeded: true
      });
      expect(itemIds).toContain('ca.application.scopeReview');
      expect(itemIds).not.toContain('ca.admission.loa');
      expect(itemIds).not.toContain('ca.admission.palTal');
    });

    it('Inside-Canada + public degree-granting master generates scope review, no graduate exemption evidence, no LOA', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        scope: {
          applicationLocation: 'inside_canada',
          destinationProvince: 'outside_quebec',
          studyType: 'post_secondary'
        },
        admission: {
          dliStatus: 'confirmed_dli',
          institutionType: 'public',
          programLevel: 'masters_degree',
          degreeGranting: 'degree_granting'
        }
      };
      const { itemIds, effects } = getChecklistEffectsAndItems(answers);

      expect(effects.answersForChecklist._effects).toMatchObject({
        isSupportedBaseScope: false,
        hasPublicGraduateExceptionContext: false
      });
      expect(itemIds).toContain('ca.application.scopeReview');
      expect(itemIds).not.toContain('ca.admission.loa');
      expect(itemIds).not.toContain('ca.admission.palTalExemptionEvidence');
      expect(itemIds).not.toContain('ca.admission.palTal');
    });

    it('Quebec + public degree-granting master generates scope review and no non-Quebec exemption conclusion', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        scope: {
          applicationLocation: 'outside_canada',
          destinationProvince: 'quebec',
          studyType: 'post_secondary'
        },
        admission: {
          dliStatus: 'confirmed_dli',
          institutionType: 'public',
          programLevel: 'masters_degree',
          degreeGranting: 'degree_granting'
        }
      };
      const { itemIds, effects } = getChecklistEffectsAndItems(answers);

      expect(effects.answersForChecklist._effects).toMatchObject({
        isSupportedBaseScope: false,
        hasPublicGraduateExceptionContext: false
      });
      expect(itemIds).toContain('ca.application.scopeReview');
      expect(itemIds).not.toContain('ca.admission.loa');
      expect(itemIds).not.toContain('ca.admission.palTalExemptionEvidence');
      expect(itemIds).not.toContain('ca.admission.palTal');
    });

    it('possible_other_official_exception produces review only, not confirmed exemption or standard PAL/TAL', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        admission: {
          dliStatus: 'confirmed_dli',
          institutionType: 'public',
          programLevel: 'undergraduate_degree',
          otherPalException: 'possible_other_official_exception'
        }
      };
      const { itemIds, effects } = getChecklistEffectsAndItems(answers);

      expect(effects.answersForChecklist._effects).toMatchObject({
        hasPossibleOtherPalException: true,
        isStandardPalTalRequired: false
      });
      expect(itemIds).toContain('ca.admission.palTalOtherExemptionReview');
      expect(itemIds).not.toContain('ca.admission.palTal');
      expect(itemIds).not.toContain('ca.admission.palTalExemptionEvidence');
    });

    it('confirmed_not_dli generates DLI and scope review, blocking all DLI-dependent admission conclusions', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        admission: {
          dliStatus: 'confirmed_not_dli'
        }
      };
      const { itemIds, effects } = getChecklistEffectsAndItems(answers);

      expect(effects.answersForChecklist._effects).toMatchObject({
        hasConfirmedDli: false,
        dliReviewNeeded: true,
        scopeReviewNeeded: true,
        isLoaRequired: false
      });
      expect(itemIds).toContain('ca.application.scopeReview');
      expect(itemIds).toContain('ca.admission.dliStatusReview');
      expect(itemIds).not.toContain('ca.admission.loa');
      expect(itemIds).not.toContain('ca.admission.palTal');
      expect(itemIds).not.toContain('ca.admission.palTalExemptionEvidence');
      expect(itemIds).not.toContain('ca.admission.palTalRequirementReview');
    });

    it('CA-ADMISSION-10: Stale-answer cleanup removes non-applicable graduate exemption fields and confirmed_not_dli fields immutably', () => {
      const answersWithStaleData = {
        scope: {
          applicationLocation: 'outside_canada',
          destinationProvince: 'outside_quebec',
          studyType: 'post_secondary'
        },
        submission: {
          hasPlannedDate: 'not_yet_scheduled',
          plannedSubmissionDate: '2026-09-01'
        },
        admission: {
          dliStatus: 'confirmed_dli',
          institutionType: 'public',
          programLevel: 'college_diploma_certificate',
          degreeGranting: 'degree_granting',
          otherPalException: 'none_known'
        },
        funding: {
          peopleComingToCanadaStatus: 'unclear',
          peopleComingToCanadaCount: 3,
          programDuration: 'one_year'
        },
        unrelatedSection: {
          preserved: true
        }
      };

      const original = structuredClone(answersWithStaleData);
      const cleaned = caStudyPermitRoutePack.cleanStaleAnswers!(answersWithStaleData);

      expect(answersWithStaleData).toEqual(original);
      expect((cleaned.submission as Record<string, unknown>)).not.toHaveProperty('plannedSubmissionDate');
      expect((cleaned.admission as Record<string, unknown>)).not.toHaveProperty('degreeGranting');
      expect((cleaned.funding as Record<string, unknown>)).not.toHaveProperty('peopleComingToCanadaCount');
      expect(cleaned.unrelatedSection).toEqual({ preserved: true });
    });
  });

  describe('Funding Vertical Slice (Slice 3 Suite)', () => {
    it('FUND-00: submission date 2023-12-31 is unsupported historical date, does not extrapolate 2024 schedule backwards, and omits livingExpenseReference', () => {
      const resolved = resolveFundingSchedule({
        hasPlannedDate: 'yes',
        plannedSubmissionDate: '2023-12-31',
        peopleComingToCanadaStatus: 'known',
        peopleComingToCanadaCount: 1
      });
      expect(resolved.status).toBe('unsupported_historical_date');
      expect(resolved.definitiveAmountForSubmissionDateCad).toBeUndefined();
      expect(resolved.latestPublishedReferenceAmountCad).toBeUndefined();
      expect(resolved.isUnsupportedHistoricalDate).toBe(true);

      const answers = {
        ...baseStandardPostSecondaryAnswers,
        submission: {
          hasPlannedDate: 'yes',
          plannedSubmissionDate: '2023-12-31'
        }
      };
      const { itemIds, derivedEffects } = getChecklistEffectsAndItems(answers);
      expect(derivedEffects.fundingResolution).toBe('unsupported_historical_date');
      expect(itemIds).toContain('ca.funding.requirementReview');
      expect(itemIds).not.toContain('ca.funding.livingExpenseReference');
    });

    it('FUND-01: submission date 2025-08-31 with people 1 resolves to historical 2024 schedule amount 20635', () => {
      const resolved = resolveFundingSchedule({
        hasPlannedDate: 'yes',
        plannedSubmissionDate: '2025-08-31',
        peopleComingToCanadaStatus: 'known',
        peopleComingToCanadaCount: 1
      });
      expect(resolved.status).toBe('historical_match');
      expect(resolved.definitiveAmountForSubmissionDateCad).toBe(20635);
      expect(resolved.isHistoricalSchedule).toBe(true);
      expect(resolved.isFutureRecheckRequired).toBe(false);
    });

    it('FUND-02: submission date 2025-09-01 with people 1 resolves to current 2025 schedule amount 22895', () => {
      const resolved = resolveFundingSchedule({
        hasPlannedDate: 'yes',
        plannedSubmissionDate: '2025-09-01',
        peopleComingToCanadaStatus: 'known',
        peopleComingToCanadaCount: 1
      });
      expect(resolved.status).toBe('published_match');
      expect(resolved.definitiveAmountForSubmissionDateCad).toBe(22895);
      expect(resolved.isHistoricalSchedule).toBe(false);
      expect(resolved.isFutureRecheckRequired).toBe(false);
    });

    it('FUND-03: submission date 2025-09-01 with people 3 resolves to current 2025 schedule amount 35040', () => {
      const resolved = resolveFundingSchedule({
        hasPlannedDate: 'yes',
        plannedSubmissionDate: '2025-09-01',
        peopleComingToCanadaStatus: 'known',
        peopleComingToCanadaCount: 3
      });
      expect(resolved.status).toBe('published_match');
      expect(resolved.definitiveAmountForSubmissionDateCad).toBe(35040);
    });

    it('FUND-04: current published schedule with people 8 resolves to 60589 + 6170 = 66759', () => {
      const resolved = resolveFundingSchedule({
        hasPlannedDate: 'yes',
        plannedSubmissionDate: '2026-03-01',
        peopleComingToCanadaStatus: 'known',
        peopleComingToCanadaCount: 8
      });
      expect(resolved.status).toBe('published_match');
      expect(resolved.definitiveAmountForSubmissionDateCad).toBe(66759);
    });

    it('FUND-05: unknown submission date allows latest published reference, omits definitive submission amount, and triggers requirementReview', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        submission: {
          hasPlannedDate: 'not_yet_scheduled'
        }
      };
      const { itemIds, derivedEffects } = getChecklistEffectsAndItems(answers);
      expect(derivedEffects.fundingResolution).toBe('unknown_date');
      expect(derivedEffects.livingExpenseDefinitiveAmountCad).toBeUndefined();
      expect(derivedEffects.livingExpenseLatestPublishedReferenceAmountCad).toBe(22895);
      expect(itemIds).toContain('ca.funding.livingExpenseReference');
      expect(itemIds).toContain('ca.funding.requirementReview');
    });

    it('FUND-06: invalid submission date results in validation error, no definitive amount, and requirementReview', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        submission: {
          hasPlannedDate: 'yes',
          plannedSubmissionDate: '2026-02-30'
        }
      };
      const { itemIds, effects, derivedEffects } = getChecklistEffectsAndItems(answers);
      expect(effects.validationErrors).toHaveProperty('submission.plannedSubmissionDate');
      expect(derivedEffects.fundingResolution).toBe('unknown_date');
      expect(derivedEffects.livingExpenseDefinitiveAmountCad).toBeUndefined();
      expect(itemIds).toContain('ca.funding.requirementReview');
    });

    it('FUND-07: submission date 2026-09-15 triggers future_recheck_required, shows latest reference (22895), omits definitive amount, and triggers annualUpdateReview', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        submission: {
          hasPlannedDate: 'yes',
          plannedSubmissionDate: '2026-09-15'
        },
        funding: {
          peopleComingToCanadaStatus: 'known',
          peopleComingToCanadaCount: 1,
          programDuration: 'one_year'
        }
      };
      const { itemIds, derivedEffects } = getChecklistEffectsAndItems(answers);
      expect(derivedEffects.fundingResolution).toBe('future_recheck_required');
      expect(derivedEffects.livingExpenseDefinitiveAmountCad).toBeUndefined();
      expect(derivedEffects.livingExpenseLatestPublishedReferenceAmountCad).toBe(22895);
      expect(derivedEffects.isFundingAnnualReviewPending).toBe(true);

      expect(itemIds).toContain('ca.funding.annualUpdateReview');
      expect(itemIds).toContain('ca.funding.livingExpenseReference');
      expect(itemIds).toContain('ca.funding.requiredPeriodProof');
    });

    it('FUND-08: program less_than_one_year generates required-period proof and NO longerProgramPlan', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        funding: {
          peopleComingToCanadaStatus: 'known',
          peopleComingToCanadaCount: 1,
          programDuration: 'less_than_one_year'
        }
      };
      const { itemIds } = getChecklistEffectsAndItems(answers);
      expect(itemIds).toContain('ca.funding.requiredPeriodProof');
      expect(itemIds).not.toContain('ca.funding.longerProgramPlan');
    });

    it('FUND-09: program more_than_one_year generates required-period proof AND longerProgramPlan', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        funding: {
          peopleComingToCanadaStatus: 'known',
          peopleComingToCanadaCount: 1,
          programDuration: 'more_than_one_year'
        }
      };
      const { itemIds } = getChecklistEffectsAndItems(answers);
      expect(itemIds).toContain('ca.funding.requiredPeriodProof');
      expect(itemIds).toContain('ca.funding.longerProgramPlan');
    });

    it('FUND-10: proof-of-funds examples in evidenceOptionsReview include GIC only as optional/common evidence, never mandatory', () => {
      const { items } = getChecklistEffectsAndItems(baseStandardPostSecondaryAnswers);
      const evidenceItem = items.find((i) => i.id === 'ca.funding.evidenceOptionsReview')!;
      expect(evidenceItem).toBeDefined();
      expect(evidenceItem.requirementType).toBe('product_organisation_guidance');
      expect(evidenceItem.evidenceLayer).toBe('product_guidance');
      expect(evidenceItem.steps.some((s) => s.includes('GIC') && s.includes('非强制'))).toBe(true);
    });

    it('FUND-11: tuition / living / transportation remain distinct and living amount is never labelled total funds', () => {
      const { items } = getChecklistEffectsAndItems(baseStandardPostSecondaryAnswers);
      const livingRef = items.find((i) => i.id === 'ca.funding.livingExpenseReference')!;
      expect(livingRef.title).toContain('生活费参考基准');
      expect(livingRef.why).toContain('不包含');
      expect(livingRef.why).toContain('学费');
      expect(livingRef.why).toContain('交通费');
    });

    it('FUND-12: unknown people count produces no calculated amount and triggers requirementReview', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        funding: {
          peopleComingToCanadaStatus: 'unclear',
          programDuration: 'one_year'
        }
      };
      const { itemIds, derivedEffects } = getChecklistEffectsAndItems(answers);
      expect(derivedEffects.fundingPeopleCount).toBeUndefined();
      expect(derivedEffects.isFundingLivingExpenseReferenceNeeded).toBe(false);
      expect(itemIds).not.toContain('ca.funding.livingExpenseReference');
      expect(itemIds).toContain('ca.funding.requirementReview');
    });

    it('FUND-13: people count >7 calculation works for arbitrarily larger family counts (e.g. 9 people: 60589 + 2 * 6170 = 72929)', () => {
      const resolved = resolveFundingSchedule({
        hasPlannedDate: 'yes',
        plannedSubmissionDate: '2026-03-01',
        peopleComingToCanadaStatus: 'known',
        peopleComingToCanadaCount: 9
      });
      expect(resolved.definitiveAmountForSubmissionDateCad).toBe(72929);
    });

    it('FUND-14: CA funding produces no NZ checklist IDs', () => {
      const { itemIds } = getChecklistEffectsAndItems(baseStandardPostSecondaryAnswers);
      const nzIds = itemIds.filter((id) => id.startsWith('funds.'));
      expect(nzIds).toEqual([]);
      expect(itemIds.every((id) => id.startsWith('ca.'))).toBe(true);
    });

    it('FUND-15: Canada RoutePack is registered and resolves caStudyPermitRoutePack while default remains NZ', () => {
      expect(getRoutePack('ca-study-permit')).toBe(caStudyPermitRoutePack);
      expect(DEFAULT_ROUTE_ID).toBe('nz-student-fee-paying');
    });

    it('FUND-16: confirmed_not_dli blocks ALL funding checklist conclusions and guidance', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        admission: {
          dliStatus: 'confirmed_not_dli'
        }
      };
      const { itemIds } = getChecklistEffectsAndItems(answers);
      expect(itemIds).toContain('ca.application.scopeReview');
      expect(itemIds).toContain('ca.admission.dliStatusReview');

      // All funding items must be completely blocked
      expect(itemIds).not.toContain('ca.funding.requiredPeriodProof');
      expect(itemIds).not.toContain('ca.funding.livingExpenseReference');
      expect(itemIds).not.toContain('ca.funding.longerProgramPlan');
      expect(itemIds).not.toContain('ca.funding.evidenceOptionsReview');
      expect(itemIds).not.toContain('ca.funding.annualUpdateReview');
      expect(itemIds).not.toContain('ca.funding.requirementReview');
    });

    it('FUND-17: fail-closed helper behavior prevents returning 0 for non-positive or invalid counts', () => {
      const resolvedInvalid = resolveFundingSchedule({
        hasPlannedDate: 'yes',
        plannedSubmissionDate: '2026-03-01',
        peopleComingToCanadaStatus: 'known',
        peopleComingToCanadaCount: 0
      });
      expect(resolvedInvalid.definitiveAmountForSubmissionDateCad).toBeUndefined();
      expect(resolvedInvalid.latestPublishedReferenceAmountCad).toBeUndefined();
      expect(resolvedInvalid.status).toBe('unknown_people_count');
    });

    it('recheck boundary FUNDING_RECHECK_ON_OR_AFTER is strictly separated from schedule data and acts as single source of truth', () => {
      expect(FUNDING_RECHECK_ON_OR_AFTER).toBe('2026-09-01');
      expect(LATEST_PUBLISHED_SCHEDULE_2025.effectiveThrough).toBeUndefined();
      expect(HISTORICAL_SCHEDULE_2024.effectiveThrough).toBe('2025-08-31');
    });
  });

  describe('Biometrics Vertical Slice (Slice 4 Suite)', () => {
    it('BIO-00: age unclear triggers requirementReview and suppresses confident deterministic conclusions', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        biometrics: {
          ageAtSubmissionBand: 'unclear',
          previousBiometricsStatus: 'never_provided',
          bilStatus: 'not_received'
        }
      };
      const { itemIds, derivedEffects } = getChecklistEffectsAndItems(answers);
      expect(derivedEffects.isBiometricsRequirementReviewNeeded).toBe(true);
      expect(itemIds).toContain('ca.biometrics.requirementReview');
      expect(itemIds).not.toContain('ca.biometrics.collectionPreparation');
      expect(itemIds).not.toContain('ca.biometrics.ageRuleInfo');
      expect(itemIds).not.toContain('ca.biometrics.validReuseInfo');
    });

    it('BIO-01: adult age 80+ with no BIL generates ageRuleInfo and no collectionPreparation', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        biometrics: {
          ageAtSubmissionBand: 'age_80_or_over',
          previousBiometricsStatus: 'never_provided',
          bilStatus: 'not_received'
        }
      };
      const { itemIds, derivedEffects } = getChecklistEffectsAndItems(answers);
      expect(derivedEffects.isBiometricsAgeRuleInfoNeeded).toBe(true);
      expect(itemIds).toContain('ca.biometrics.ageRuleInfo');
      expect(itemIds).not.toContain('ca.biometrics.collectionPreparation');
      expect(itemIds).not.toContain('ca.biometrics.bilAction');
    });

    it('BIO-02: age 18-79 + never provided + no BIL generates collectionPreparation', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        biometrics: {
          ageAtSubmissionBand: 'age_18_to_79',
          previousBiometricsStatus: 'never_provided',
          bilStatus: 'not_received'
        }
      };
      const { itemIds, derivedEffects } = getChecklistEffectsAndItems(answers);
      expect(derivedEffects.isBiometricsCollectionPreparationNeeded).toBe(true);
      expect(itemIds).toContain('ca.biometrics.collectionPreparation');
      expect(itemIds).not.toContain('ca.biometrics.validReuseInfo');
      expect(itemIds).not.toContain('ca.biometrics.validityCheck');
      expect(itemIds).not.toContain('ca.biometrics.bilAction');
    });

    it('BIO-03: age 18-79 + previously provided + validity not checked triggers validityCheck and NO validReuseInfo', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        biometrics: {
          ageAtSubmissionBand: 'age_18_to_79',
          previousBiometricsStatus: 'provided_before',
          validityCheckStatus: 'not_checked',
          bilStatus: 'not_received'
        }
      };
      const { itemIds, derivedEffects } = getChecklistEffectsAndItems(answers);
      expect(derivedEffects.isBiometricsValidityCheckNeeded).toBe(true);
      expect(itemIds).toContain('ca.biometrics.validityCheck');
      expect(itemIds).not.toContain('ca.biometrics.validReuseInfo');
      expect(itemIds).not.toContain('ca.biometrics.collectionPreparation');
    });

    it('BIO-04: age 18-79 + previous biometrics confirmed valid by IRCC + no BIL generates validReuseInfo and NO collectionPreparation', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        biometrics: {
          ageAtSubmissionBand: 'age_18_to_79',
          previousBiometricsStatus: 'provided_before',
          validityCheckStatus: 'confirmed_valid_by_ircc',
          bilStatus: 'not_received'
        }
      };
      const { itemIds, derivedEffects } = getChecklistEffectsAndItems(answers);
      expect(derivedEffects.isBiometricsValidReuseInfoNeeded).toBe(true);
      expect(itemIds).toContain('ca.biometrics.validReuseInfo');
      expect(itemIds).not.toContain('ca.biometrics.collectionPreparation');
      expect(itemIds).not.toContain('ca.biometrics.validityCheck');
      expect(itemIds).not.toContain('ca.biometrics.bilAction');
    });

    it('BIO-05: age 18-79 + previous biometrics confirmed not valid + no BIL generates collectionPreparation', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        biometrics: {
          ageAtSubmissionBand: 'age_18_to_79',
          previousBiometricsStatus: 'provided_before',
          validityCheckStatus: 'confirmed_not_valid',
          bilStatus: 'not_received'
        }
      };
      const { itemIds, derivedEffects } = getChecklistEffectsAndItems(answers);
      expect(derivedEffects.isBiometricsCollectionPreparationNeeded).toBe(true);
      expect(itemIds).toContain('ca.biometrics.collectionPreparation');
      expect(itemIds).not.toContain('ca.biometrics.validReuseInfo');
    });

    it('BIO-06: BIL not received produces no bilAction', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        biometrics: {
          ageAtSubmissionBand: 'age_18_to_79',
          previousBiometricsStatus: 'never_provided',
          bilStatus: 'not_received'
        }
      };
      const { itemIds } = getChecklistEffectsAndItems(answers);
      expect(itemIds).not.toContain('ca.biometrics.bilAction');
    });

    it('BIO-07: BIL received generates bilAction', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        biometrics: {
          ageAtSubmissionBand: 'age_18_to_79',
          previousBiometricsStatus: 'never_provided',
          bilStatus: 'received'
        }
      };
      const { itemIds, derivedEffects } = getChecklistEffectsAndItems(answers);
      expect(derivedEffects.isBiometricsBilActionNeeded).toBe(true);
      expect(itemIds).toContain('ca.biometrics.bilAction');
    });

    it('BIO-08: BIL item states current-application BIL and 30-day completion procedural requirement, not pre-submission deadline', () => {
      const { items } = getChecklistEffectsAndItems({
        ...baseStandardPostSecondaryAnswers,
        biometrics: {
          ageAtSubmissionBand: 'age_18_to_79',
          previousBiometricsStatus: 'never_provided',
          bilStatus: 'received'
        }
      });
      const bilItem = items.find((i) => i.id === 'ca.biometrics.bilAction')!;
      expect(bilItem).toBeDefined();
      expect(bilItem.steps.some((s) => s.includes('本次') && s.includes('BIL'))).toBe(true);
      expect(bilItem.steps.some((s) => s.includes('30 天期限内完成生物识别信息采集'))).toBe(true);
      expect(bilItem.steps.some((s) => s.includes('有效护照'))).toBe(true);
      expect(bilItem.why).not.toContain('递交前必须完成');
    });

    it('BIO-09: age 80+ + BIL received generates bilAction and requirementReview, suppressing unqualified age exemption conclusion', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        biometrics: {
          ageAtSubmissionBand: 'age_80_or_over',
          previousBiometricsStatus: 'never_provided',
          bilStatus: 'received'
        }
      };
      const { itemIds, derivedEffects } = getChecklistEffectsAndItems(answers);
      expect(derivedEffects.isBiometricsBilActionNeeded).toBe(true);
      expect(derivedEffects.isBiometricsRequirementReviewNeeded).toBe(true);
      expect(derivedEffects.isBiometricsAgeRuleInfoNeeded).toBe(false);
      expect(itemIds).toContain('ca.biometrics.bilAction');
      expect(itemIds).toContain('ca.biometrics.requirementReview');
      expect(itemIds).not.toContain('ca.biometrics.ageRuleInfo');
    });

    it('BIO-10: confirmed valid prior biometrics + BIL received generates bilAction and requirementReview, suppressing validReuseInfo', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        biometrics: {
          ageAtSubmissionBand: 'age_18_to_79',
          previousBiometricsStatus: 'provided_before',
          validityCheckStatus: 'confirmed_valid_by_ircc',
          bilStatus: 'received'
        }
      };
      const { itemIds, derivedEffects } = getChecklistEffectsAndItems(answers);
      expect(derivedEffects.isBiometricsBilActionNeeded).toBe(true);
      expect(derivedEffects.isBiometricsRequirementReviewNeeded).toBe(true);
      expect(derivedEffects.isBiometricsValidReuseInfoNeeded).toBe(false);
      expect(itemIds).toContain('ca.biometrics.bilAction');
      expect(itemIds).toContain('ca.biometrics.requirementReview');
      expect(itemIds).not.toContain('ca.biometrics.validReuseInfo');
    });

    it('BIO-11: previousBiometricsStatus changes away from provided_before removes stale validityCheckStatus immutably, and age_80_or_over cleans both', () => {
      const answersWithStale = {
        ...baseStandardPostSecondaryAnswers,
        biometrics: {
          ageAtSubmissionBand: 'age_18_to_79',
          previousBiometricsStatus: 'never_provided',
          validityCheckStatus: 'confirmed_valid_by_ircc',
          bilStatus: 'not_received'
        }
      };
      const original = structuredClone(answersWithStale);
      const cleaned = caStudyPermitRoutePack.cleanStaleAnswers!(answersWithStale);

      expect(answersWithStale).toEqual(original);
      expect((cleaned.biometrics as Record<string, unknown>)).not.toHaveProperty('validityCheckStatus');
      expect((cleaned.biometrics as Record<string, unknown>).previousBiometricsStatus).toBe('never_provided');

      const age80WithStale = {
        ...baseStandardPostSecondaryAnswers,
        biometrics: {
          ageAtSubmissionBand: 'age_80_or_over',
          previousBiometricsStatus: 'provided_before',
          validityCheckStatus: 'confirmed_valid_by_ircc',
          bilStatus: 'not_received'
        }
      };
      const cleaned80 = caStudyPermitRoutePack.cleanStaleAnswers!(age80WithStale);
      expect((cleaned80.biometrics as Record<string, unknown>)).not.toHaveProperty('previousBiometricsStatus');
      expect((cleaned80.biometrics as Record<string, unknown>)).not.toHaveProperty('validityCheckStatus');
    });

    it('BIO-12: no applicant-facing approval/refusal prediction in biometrics items', () => {
      const items = caStudyPermitRoutePack.items as ChecklistItem[];
      const bioItems = items.filter((i) => i.id.startsWith('ca.biometrics.'));
      expect(bioItems.length).toBe(6);

      for (const item of bioItems) {
        expect(item.why).not.toMatch(/保证|获批|拒签|必然|绝对/);
        for (const step of item.steps) {
          expect(step).not.toMatch(/保证|获批|拒签|必然|绝对/);
        }
      }
    });

    it('BIO-13: CA biometrics items all use ca.* IDs', () => {
      const items = caStudyPermitRoutePack.items as ChecklistItem[];
      const bioItems = items.filter((i) => i.id.includes('biometrics'));
      expect(bioItems.length).toBe(6);
      expect(bioItems.every((i) => i.id.startsWith('ca.biometrics.'))).toBe(true);
    });

    it('BIO-14: CA biometrics actual IRCC items use ircc_visa and product review uses product_guidance', () => {
      const items = caStudyPermitRoutePack.items as ChecklistItem[];
      const bioItems = items.filter((i) => i.id.startsWith('ca.biometrics.'));

      for (const item of bioItems) {
        if (item.id === 'ca.biometrics.requirementReview') {
          expect(item.evidenceLayer).toBe('product_guidance');
          expect(item.requirementType).toBe('product_organisation_guidance');
        } else {
          expect(item.evidenceLayer).toBe('ircc_visa');
          expect(item.requirementType).toBe('answer_dependent');
        }
      }
    });

    it('BIO-15: Canada RoutePack resolves cleanly from registry without mutating default route ID', () => {
      expect(getRoutePack('ca-study-permit')).toBe(caStudyPermitRoutePack);
      expect(DEFAULT_ROUTE_ID).toBe('nz-student-fee-paying');
    });

    it('BIO-16: NZ content / evidence authority remains unchanged and does not contain biometrics items', () => {
      const nzPack = getRoutePack('nz-student-fee-paying');
      expect(nzPack.items.some((i) => i.id.startsWith('ca.'))).toBe(false);
      expect(nzPack.sources.some((s) => s.id.startsWith('ca.'))).toBe(false);
    });

    it('BIO-17: confirmed_not_dli + BIL received generates bilAction and requirementReview, keeping scope/DLI reviews', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        admission: {
          dliStatus: 'confirmed_not_dli'
        },
        biometrics: {
          ageAtSubmissionBand: 'age_18_to_79',
          previousBiometricsStatus: 'never_provided',
          bilStatus: 'received'
        }
      };
      const { itemIds, derivedEffects } = getChecklistEffectsAndItems(answers);
      expect(derivedEffects.isBiometricsBilActionNeeded).toBe(true);
      expect(derivedEffects.isBiometricsRequirementReviewNeeded).toBe(true);
      expect(itemIds).toContain('ca.biometrics.bilAction');
      expect(itemIds).toContain('ca.biometrics.requirementReview');
      expect(itemIds).toContain('ca.application.scopeReview');
      expect(itemIds).toContain('ca.admission.dliStatusReview');

      // General biometrics conclusions do not override BIL or emit under confirmed_not_dli
      expect(itemIds).not.toContain('ca.biometrics.collectionPreparation');
      expect(itemIds).not.toContain('ca.biometrics.ageRuleInfo');
      expect(itemIds).not.toContain('ca.biometrics.validReuseInfo');
      expect(itemIds).not.toContain('ca.biometrics.validityCheck');
    });

    it('BIO-18: unsupported base scope + BIL received generates bilAction and requirementReview, keeping scope review', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        scope: {
          applicationLocation: 'inside_canada',
          destinationProvince: 'outside_quebec',
          studyType: 'post_secondary'
        },
        biometrics: {
          ageAtSubmissionBand: 'age_18_to_79',
          previousBiometricsStatus: 'never_provided',
          bilStatus: 'received'
        }
      };
      const { itemIds, derivedEffects } = getChecklistEffectsAndItems(answers);
      expect(derivedEffects.isBiometricsBilActionNeeded).toBe(true);
      expect(derivedEffects.isBiometricsRequirementReviewNeeded).toBe(true);
      expect(itemIds).toContain('ca.biometrics.bilAction');
      expect(itemIds).toContain('ca.biometrics.requirementReview');
      expect(itemIds).toContain('ca.application.scopeReview');
    });

    it('BIO-19: age_80_or_over + BIL not received + no previous biometrics answer produces ageRuleInfo and NO requirementReview', () => {
      const answers = {
        ...baseStandardPostSecondaryAnswers,
        biometrics: {
          ageAtSubmissionBand: 'age_80_or_over',
          bilStatus: 'not_received'
        }
      };
      const { itemIds, derivedEffects } = getChecklistEffectsAndItems(answers);
      expect(derivedEffects.isBiometricsAgeRuleInfoNeeded).toBe(true);
      expect(derivedEffects.isBiometricsRequirementReviewNeeded).toBe(false);
      expect(itemIds).toContain('ca.biometrics.ageRuleInfo');
      expect(itemIds).not.toContain('ca.biometrics.collectionPreparation');
      expect(itemIds).not.toContain('ca.biometrics.bilAction');
      expect(itemIds).not.toContain('ca.biometrics.requirementReview');
    });
  });

  describe('CA Content Contract Suite', () => {
    const allowedCaEvidenceLayers = new Set(['ircc_visa', 'product_guidance']);
    const allowedRequirementTypes = new Set([
      'usually_required',
      'answer_dependent',
      'may_be_requested',
      'genuine_intentions_support',
      'product_organisation_guidance'
    ]);

    it('enforces content contract on all Canada checklist items with strict authority isolation', () => {
      const items = caStudyPermitRoutePack.items as ChecklistItem[];
      const sourceIdsSet = new Set((caStudyPermitRoutePack.sources as OfficialSource[]).map((s) => s.id));

      expect(items.length).toBeGreaterThan(0);

      const itemIds = new Set<string>();
      for (const item of items) {
        // Unique ID starting with ca.
        expect(item.id).toMatch(/^ca\./);
        expect(itemIds.has(item.id)).toBe(false);
        itemIds.add(item.id);

        // Allowed evidence layer and requirement type (inz_visa strictly prohibited for CA)
        expect(allowedCaEvidenceLayers.has(item.evidenceLayer)).toBe(true);
        expect(item.evidenceLayer).not.toBe('inz_visa');
        expect(allowedRequirementTypes.has(item.requirementType)).toBe(true);

        // Required text fields
        expect(typeof item.title).toBe('string');
        expect(item.title.trim().length).toBeGreaterThan(0);
        expect(typeof item.why).toBe('string');
        expect(item.why.trim().length).toBeGreaterThan(0);
        expect(Array.isArray(item.steps)).toBe(true);
        expect(item.steps.length).toBeGreaterThan(0);
        for (const step of item.steps) {
          expect(typeof step).toBe('string');
          expect(step.trim().length).toBeGreaterThan(0);
        }

        // Sources
        expect(Array.isArray(item.sourceIds)).toBe(true);
        expect(item.sourceIds.length).toBeGreaterThan(0);
        for (const sourceId of item.sourceIds) {
          expect(sourceIdsSet.has(sourceId)).toBe(true);
        }
      }
    });

    it('enforces content contract on all Canada official sources with strict local-date calendar validation', () => {
      const sources = caStudyPermitRoutePack.sources as OfficialSource[];
      expect(sources.length).toBeGreaterThan(0);

      // Verify parseLocalDate rejects invalid calendar dates
      expect(parseLocalDate('2026-02-30')).toBeNull();
      expect(parseLocalDate('2026-13-01')).toBeNull();

      const sourceIds = new Set<string>();
      for (const source of sources) {
        // Unique ID starting with ca.
        expect(source.id).toMatch(/^ca\./);
        expect(sourceIds.has(source.id)).toBe(false);
        sourceIds.add(source.id);

        // Metadata fields
        expect(typeof source.title).toBe('string');
        expect(source.title.trim().length).toBeGreaterThan(0);
        expect(typeof source.publisher).toBe('string');
        expect(source.publisher.trim().length).toBeGreaterThan(0);

        // Canonical HTTPS canada.ca URL
        expect(source.url).toMatch(/^https:\/\/(www\.)?canada\.ca\//);

        // Strict ISO YYYY-MM-DD calendar date format
        expect(source.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        const parsedDate = parseLocalDate(source.checkedAt);
        expect(parsedDate).not.toBeNull();
        expect(parsedDate?.year).toBeGreaterThanOrEqual(2025);
      }
    });

    it('enforces that all Canada rules reference existing Canada checklist items', () => {
      const rules = caStudyPermitRoutePack.rules as ChecklistRule[];
      const validItemIds = new Set((caStudyPermitRoutePack.items as ChecklistItem[]).map((i) => i.id));

      expect(rules.length).toBeGreaterThan(0);

      const ruleIds = new Set<string>();
      for (const rule of rules) {
        expect(rule.id).toMatch(/^ca\./);
        expect(ruleIds.has(rule.id)).toBe(false);
        ruleIds.add(rule.id);

        expect(Array.isArray(rule.addChecklistItems)).toBe(true);
        expect(rule.addChecklistItems.length).toBeGreaterThan(0);
        for (const itemId of rule.addChecklistItems) {
          expect(validItemIds.has(itemId)).toBe(true);
        }
      }
    });
  });
});
