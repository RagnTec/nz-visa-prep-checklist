import { beforeEach, describe, expect, it } from 'vitest';
import { SUPPORTED_ROUTE_OPTIONS, getRoutePack } from '../src/content/registry';
import {
  buildDetailedQuestionsSchema,
  buildQuickQuestionsSchema,
  detectInitialPreparationMode,
  evaluateProgressiveRecommendations,
  evaluateVisibleIfAgainstAnswers,
  getRouteQuestionInventory
} from '../src/domain/progressivePreparation';
import {
  clearSavedPreparationMode,
  getSavedPreparationMode,
  setSavedPreparationMode
} from '../src/storage/uiPreparationMode';

describe('E2 Progressive Application Preparation', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('provides quick (2-5 questions) and meaningful detailed preparation across all 21 routes', () => {
    expect(SUPPORTED_ROUTE_OPTIONS).toHaveLength(21);

    for (const option of SUPPORTED_ROUTE_OPTIONS) {
      const pack = getRoutePack(option.routeId);
      const inventory = getRouteQuestionInventory(pack);
      const quickSchema = buildQuickQuestionsSchema(pack, 'zh-CN');
      const quickPages = quickSchema.pages as Array<{ name: string; elements: Array<{ name?: string }> }>;

      expect(inventory.quickQuestionCount).toBeGreaterThanOrEqual(2);
      expect(inventory.quickQuestionCount).toBeLessThanOrEqual(5);
      expect(quickPages).toHaveLength(1);
      expect(quickPages[0].elements).toHaveLength(inventory.quickQuestionCount);
      expect(inventory.hasDetailedQuestions).toBe(true);
      expect(inventory.detailedQuestionCount).toBeGreaterThan(inventory.quickQuestionCount);
    }
  });

  it('respects explicit user mode preference over inferred resume mode and persists per application', () => {
    const nzStudentPack = getRoutePack('nz-student-fee-paying');

    expect(detectInitialPreparationMode(nzStudentPack, null, null, null)).toBe('quick');
    expect(detectInitialPreparationMode(nzStudentPack, { study: { hasOffer: true } }, 'quick-preparation', null)).toBe('quick');
    expect(detectInitialPreparationMode(nzStudentPack, { study: { hasOffer: true } }, 'funding', null)).toBe('detailed');
    expect(detectInitialPreparationMode(nzStudentPack, { history: { hasVisaRefusal: false } }, null, null)).toBe('detailed');

    // Explicit user preference overrides inferred detailed state
    expect(detectInitialPreparationMode(nzStudentPack, { history: { hasVisaRefusal: false } }, 'funding', 'quick')).toBe('quick');
    expect(detectInitialPreparationMode(nzStudentPack, null, null, 'detailed')).toBe('detailed');

    // Incomplete legacy project (surveyCompleted=true, missing material-background fields, no explicit quick marker)
    // must resume in detailed mode rather than bypassing material completion as quick mode.
    expect(
      detectInitialPreparationMode(
        nzStudentPack,
        { study: { hasOffer: true }, funding: { arrangementType: 'own_funds' } },
        null,
        null,
        true
      )
    ).toBe('detailed');
    expect(
      detectInitialPreparationMode(
        nzStudentPack,
        { study: { hasOffer: true }, funding: { arrangementType: 'own_funds' } },
        null,
        'quick',
        true
      )
    ).toBe('quick');

    setSavedPreparationMode('detailed', 'app-a');
    setSavedPreparationMode('quick', 'app-b');
    expect(getSavedPreparationMode('app-a')).toBe('detailed');
    expect(getSavedPreparationMode('app-b')).toBe('quick');
    clearSavedPreparationMode('app-a');
    expect(getSavedPreparationMode('app-a')).toBeNull();
    expect(getSavedPreparationMode('app-b')).toBe('quick');
  });

  it('preserves conditional visibleIf semantics instead of blindly stripping parent conditions', () => {
    expect(evaluateVisibleIfAgainstAnswers("{travel.locationContext} = 'offshore'", null)).toBe('unknown');
    expect(
      evaluateVisibleIfAgainstAnswers("{travel.locationContext} = 'offshore'", {
        travel: { locationContext: 'onshore' }
      })
    ).toBe(false);
    expect(
      evaluateVisibleIfAgainstAnswers("{travel.locationContext} = 'offshore'", {
        travel: { locationContext: 'offshore' }
      })
    ).toBe(true);
  });

  it('never silently treats missing answers as non-applicable in progressive recommendations', () => {
    const nzStudentPack = getRoutePack('nz-student-fee-paying');
    const partialQuickAnswers = {
      study: { hasOffer: true, tuitionPaid: false },
      travel: { locationContext: 'offshore' },
      funding: { arrangementType: 'own_funds' },
      family: { linkedApplicationContext: 'applicant_only' }
    };

    const result = evaluateProgressiveRecommendations(partialQuickAnswers, nzStudentPack);

    const applicableIds = new Set(result.applicableItems.map((i) => i.id));
    const confirmationIds = new Set(result.needsConfirmation.map((c) => c.item.id));
    const nonApplicableIds = new Set(result.nonApplicableItems.map((i) => i.id));

    expect(applicableIds.has('study.offer')).toBe(true);
    expect(applicableIds.has('funds.ownFunds')).toBe(true);
    expect(nonApplicableIds.has('funds.educationLoan')).toBe(true);

    // Unanswered detailed questions must require confirmation, not be marked non-applicable
    expect(confirmationIds.has('history.refusal')).toBe(true);
    expect(nonApplicableIds.has('history.refusal')).toBe(false);
    expect(result.sourceReview.totalSources).toBeGreaterThan(0);
  });

  it('adds reusable supplemental detailed checks to compact routes that materially refine recommendations', () => {
    const caVisitor = getRoutePack('ca-visitor');
    const caPgwp = getRoutePack('ca-post-graduation-work-permit');

    const caVisitorDetailed = buildDetailedQuestionsSchema(caVisitor, 'zh-CN');
    const detailedPages = caVisitorDetailed.pages as Array<{ name: string }>;
    expect(detailedPages.some((p) => p.name === 'supplemental-preparation')).toBe(true);

    const before = evaluateProgressiveRecommendations({}, caPgwp);
    expect(before.needsConfirmation.some((c) => c.item.id === 'prep.guidance.translationCheck')).toBe(true);
    expect(before.needsConfirmation.some((c) => c.item.id === 'prep.guidance.passportCheck')).toBe(true);

    const after = evaluateProgressiveRecommendations(
      {
        prep: {
          hasNonEnglishMaterials: 'yes',
          hasPassportValidityCheck: 'confirmed_ready',
          hasPriorRefusalOrComplexHistory: 'yes_or_unsure'
        }
      },
      caPgwp
    );
    const applicableIds = new Set(after.applicableItems.map((i) => i.id));
    const nonApplicableIds = new Set(after.nonApplicableItems.map((i) => i.id));
    expect(applicableIds.has('prep.guidance.translationCheck')).toBe(true);
    expect(applicableIds.has('prep.guidance.historyDisclosureCheck')).toBe(true);
    expect(nonApplicableIds.has('prep.guidance.passportCheck')).toBe(true);
  });
});
