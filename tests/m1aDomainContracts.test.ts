import { describe, expect, it } from 'vitest';
import type { ChecklistItem, ChecklistRule, ChecklistStatus, OfficialSource, PreparationFieldStatus } from '../src/domain/types';
import type { RoutePack } from '../src/domain/route';
import type { RouteMaturity } from '../src/domain/routeMaturity';
import { generateChecklist, reconcileChecklistState } from '../src/domain/checklist';
import {
  deriveEffectiveChecklistStatuses,
  deriveOfficialFormChecklistStatus,
  derivePreparationFieldState,
  derivePreparationReadiness,
  deriveRelatedStatusReconciliation,
  getActivePreparationFields
} from '../src/domain/preparationReadiness';
import { buildChecklistExplanations } from '../src/domain/ruleExplanation';
import { getSourceReviewState, isSafeOfficialSourceUrl } from '../src/domain/sourceReview';
import { getRouteEvidenceModuleIds } from '../src/domain/evidenceModules';
import { buildPreparationFieldKey } from '../src/domain/preparationFieldState';

const baseItem: ChecklistItem = {
  id: 'identity.passport',
  category: '身份材料',
  title: '有效护照',
  requirementType: 'usually_required',
  evidenceLayer: 'inz_visa',
  why: '确认身份',
  steps: ['核对有效期'],
  sourceIds: ['src.inz'],
  defaultIncluded: true
};

const conditionalItem: ChecklistItem = {
  id: 'funding.sponsorBank',
  category: '资金材料',
  title: '资助人银行流水',
  requirementType: 'answer_dependent',
  evidenceLayer: 'inz_visa',
  why: '核验资助能力',
  steps: ['准备近 6 个月流水'],
  sourceIds: ['src.inz']
};

const formItem: ChecklistItem = {
  id: 'application.form',
  category: '官方申请表',
  title: '在线申请表',
  kind: 'official_form',
  requirementType: 'usually_required',
  evidenceLayer: 'inz_visa',
  why: '官方申报',
  steps: ['填写表单'],
  sourceIds: ['src.inz'],
  defaultIncluded: true,
  preparationFields: [
    { fieldKey: 'passportNo', label: '护照号码' },
    {
      fieldKey: 'sponsorName',
      label: '资助人姓名',
      when: { field: 'funding.payer', operator: 'equals', value: 'sponsor' }
    }
  ]
};

const rules: ChecklistRule[] = [
  {
    id: 'rule.funding.sponsor',
    when: {
      all: [
        { field: 'funding.payer', operator: 'equals', value: 'sponsor' },
        { not: { field: 'funding.waived', operator: 'truthy' } }
      ]
    },
    addChecklistItems: ['funding.sponsorBank']
  }
];

const questions = {
  pages: [
    {
      name: 'p1',
      elements: [
        {
          name: 'funding.payer',
          title: '资金承担方',
          choices: [
            { value: 'self', text: '本人自费' },
            { value: 'sponsor', text: '资助人承担' }
          ]
        },
        {
          name: 'funding.waived',
          title: '是否豁免资金证明'
        }
      ]
    }
  ]
};

describe('M1-A domain contracts', () => {
  describe('reconcileChecklistState (persisted invalidation & reactivation review)', () => {
    const allItems = [baseItem, conditionalItem, formItem];
    const sponsorFieldKey = buildPreparationFieldKey('application.form', 'sponsorName');

    it('retains historical statuses non-destructively and records inactive markers', () => {
      const answers = { funding: { payer: 'self' } };
      const activeItems = generateChecklist(answers, allItems, rules);
      const statuses: Record<string, ChecklistStatus> = {
        'identity.passport': 'prepared',
        'funding.sponsorBank': 'prepared',
        'application.form': 'prepared'
      };
      const fieldStatuses: Record<string, PreparationFieldStatus> = {
        [sponsorFieldKey]: { status: 'prepared' }
      };

      const reconciled = reconcileChecklistState(answers, activeItems, allItems, statuses, fieldStatuses);

      expect(reconciled.statuses['funding.sponsorBank']).toBe('prepared');
      expect(reconciled.preparationFieldStatuses[sponsorFieldKey]?.status).toBe('prepared');
      expect(reconciled.inactiveChecklistState.itemIds).toEqual(['funding.sponsorBank']);
      expect(reconciled.inactiveChecklistState.fieldKeys).toEqual([sponsorFieldKey]);
    });

    it('transitions reactivated completed items and fields to needs_review, preserves independent statuses, and allows explicit completion after review', () => {
      const inactiveAnswers = { funding: { payer: 'self' } };
      const inactiveActiveItems = generateChecklist(inactiveAnswers, allItems, rules);
      const initialStatuses: Record<string, ChecklistStatus> = {
        'identity.passport': 'prepared',
        'funding.sponsorBank': 'prepared',
        'application.form': 'prepared'
      };
      const initialFieldStatuses: Record<string, PreparationFieldStatus> = {
        [buildPreparationFieldKey('application.form', 'passportNo')]: { status: 'prepared' },
        [sponsorFieldKey]: { status: 'prepared', memo: 'retain memo' }
      };

      const step1 = reconcileChecklistState(
        inactiveAnswers,
        inactiveActiveItems,
        allItems,
        initialStatuses,
        initialFieldStatuses
      );
      expect(step1.inactiveChecklistState.itemIds).toContain('funding.sponsorBank');
      expect(step1.inactiveChecklistState.fieldKeys).toContain(sponsorFieldKey);
      expect(step1.preparationFieldStatuses[sponsorFieldKey]).toEqual({ status: 'prepared', memo: 'retain memo' });

      // Inactive field is excluded from current readiness while active field is prepared -> form is prepared
      const inactiveReadiness = derivePreparationReadiness(
        'application.form',
        getActivePreparationFields(formItem, inactiveAnswers),
        step1.preparationFieldStatuses,
        step1.statuses,
        inactiveActiveItems
      );
      expect(inactiveReadiness.activeCount).toBe(1);
      expect(inactiveReadiness.needsReviewCount).toBe(0);
      expect(deriveOfficialFormChecklistStatus(inactiveReadiness)).toBe('prepared');

      // Reactivate conditional item and field -> both transition to needs_review; independent passport item stays prepared
      const reactivatedAnswers = { funding: { payer: 'sponsor', waived: false } };
      const reactivatedItems = generateChecklist(reactivatedAnswers, allItems, rules);
      const step2 = reconcileChecklistState(
        reactivatedAnswers,
        reactivatedItems,
        allItems,
        step1.statuses,
        step1.preparationFieldStatuses,
        step1.inactiveChecklistState
      );

      expect(step2.statuses['identity.passport']).toBe('prepared');
      expect(step2.statuses['funding.sponsorBank']).toBe('needs_review');
      expect(step2.statuses['application.form']).toBe('prepared');
      expect(step2.preparationFieldStatuses[sponsorFieldKey]).toEqual({ status: 'needs_review', memo: 'retain memo' });
      expect(step2.inactiveChecklistState.itemIds).toEqual([]);
      expect(step2.inactiveChecklistState.fieldKeys).toEqual([]);

      // Active field in needs_review aggregates into needsReviewCount and derives official_form status as needs_review
      const reactivatedEffective = deriveEffectiveChecklistStatuses(
        reactivatedItems,
        step2.statuses,
        step2.preparationFieldStatuses,
        reactivatedAnswers
      );
      expect(reactivatedEffective['application.form']).toBe('needs_review');
      expect(reactivatedEffective['identity.passport']).toBe('prepared');

      // Explicit completion after review restores official_form derived status to prepared
      const afterReviewFieldStatuses: Record<string, PreparationFieldStatus> = {
        ...step2.preparationFieldStatuses,
        [sponsorFieldKey]: { status: 'prepared', memo: 'retain memo' }
      };
      const afterReviewEffective = deriveEffectiveChecklistStatuses(
        reactivatedItems,
        step2.statuses,
        afterReviewFieldStatuses,
        reactivatedAnswers
      );
      expect(afterReviewEffective['application.form']).toBe('prepared');
      expect(afterReviewEffective['funding.sponsorBank']).toBe('needs_review');
    });

    it('is idempotent on repeated reconciliation with unchanged inputs', () => {
      const answers = { funding: { payer: 'self' } };
      const activeItems = generateChecklist(answers, allItems, rules);
      const statuses: Record<string, ChecklistStatus> = { 'funding.sponsorBank': 'not_applicable' };
      const fieldStatuses: Record<string, PreparationFieldStatus> = {};

      const first = reconcileChecklistState(answers, activeItems, allItems, statuses, fieldStatuses);
      const second = reconcileChecklistState(
        answers,
        activeItems,
        allItems,
        first.statuses,
        first.preparationFieldStatuses,
        first.inactiveChecklistState
      );

      expect(second.statuses).toBe(first.statuses);
      expect(second.preparationFieldStatuses).toBe(first.preparationFieldStatuses);
      expect(second.inactiveChecklistState).toBe(first.inactiveChecklistState);
    });
  });

  describe('field-level needs_review precedence and official-form roll-up', () => {
    it('blocks stale derived completion when manual field status is needs_review and suppresses sync reconciliation', () => {
      const fieldWithSource = {
        fieldKey: 'passportNo',
        label: '护照号码',
        readinessSource: { itemIds: ['identity.passport'], mode: 'any' as const },
        statusSyncSuggestion: { sourceItemId: 'identity.passport' }
      };
      const key = buildPreparationFieldKey('application.form', 'passportNo');
      const state = derivePreparationFieldState(
        'application.form',
        fieldWithSource,
        { [key]: { status: 'needs_review' } },
        { 'identity.passport': 'prepared' },
        [baseItem]
      );

      expect(state).toEqual({
        effectiveStatus: 'needs_review',
        isDerived: false,
        derivedFromItemIds: []
      });
      expect(deriveRelatedStatusReconciliation(fieldWithSource, 'needs_review', 'not_started')).toBeNull();
    });

    it('aggregates active needs_review fields into needsReviewCount and derives official_form as needs_review', () => {
      const readiness = derivePreparationReadiness(
        'application.form',
        [{ fieldKey: 'passportNo', label: '护照号码' }, { fieldKey: 'sponsorName', label: '资助人姓名' }],
        {
          [buildPreparationFieldKey('application.form', 'passportNo')]: { status: 'prepared' },
          [buildPreparationFieldKey('application.form', 'sponsorName')]: { status: 'needs_review' }
        }
      );

      expect(readiness).toEqual({
        preparedCount: 1,
        inProgressCount: 0,
        needsReviewCount: 1,
        pendingCount: 0,
        notApplicableCount: 0,
        activeCount: 2,
        resolvedCount: 1
      });
      expect(deriveOfficialFormChecklistStatus(readiness)).toBe('needs_review');
    });
  });

  describe('buildChecklistExplanations', () => {
    it('distinguishes baseline vs rule inclusion and formats choice labels without exposing raw field paths', () => {
      const answers = { funding: { payer: 'sponsor', waived: false } };
      const activeItems = generateChecklist(answers, [baseItem, conditionalItem, formItem], rules);
      const explanations = buildChecklistExplanations(answers, activeItems, rules, questions, 'zh-CN');

      expect(explanations['identity.passport'].inclusion).toBe('default');
      expect(explanations['identity.passport'].ruleIds).toEqual([]);

      const sponsorExp = explanations['funding.sponsorBank'];
      expect(sponsorExp.inclusion).toBe('rule');
      expect(sponsorExp.ruleIds).toEqual(['rule.funding.sponsor']);
      expect(sponsorExp.conditions[0]).toMatchObject({
        label: '资金承担方',
        operator: 'equals',
        expected: '资助人承担',
        actual: '资助人承担'
      });
      expect(sponsorExp.expressions[0]).toMatchObject({ kind: 'all', matchState: true });
    });

    it('falls back to generic localized label when question metadata is missing', () => {
      const answers = { funding: { payer: 'sponsor', waived: false } };
      const activeItems = [conditionalItem];
      const explanations = buildChecklistExplanations(answers, activeItems, rules, { pages: [] }, 'en');

      expect(explanations['funding.sponsorBank'].conditions[0].label).toBe('Questionnaire fact');
    });

    it('reports actual matchState on partial any-branches and excludes unmatched rules', () => {
      const anyRules: ChecklistRule[] = [
        {
          id: 'rule.any.funding',
          when: {
            any: [
              { field: 'funding.payer', operator: 'equals', value: 'sponsor' },
              { field: 'funding.waived', operator: 'equals', value: true }
            ]
          },
          addChecklistItems: ['funding.sponsorBank']
        },
        {
          id: 'rule.unmatched',
          when: { field: 'funding.payer', operator: 'equals', value: 'scholarship' },
          addChecklistItems: ['funding.sponsorBank']
        }
      ];
      const answers = { funding: { payer: 'sponsor', waived: false } };
      const explanations = buildChecklistExplanations(answers, [conditionalItem], anyRules, questions, 'zh-CN');
      const exp = explanations['funding.sponsorBank'];

      expect(exp.ruleIds).toEqual(['rule.any.funding']);
      expect(exp.expressions).toHaveLength(1);
      const anyExpr = exp.expressions[0];
      expect(anyExpr).toMatchObject({ kind: 'any', matchState: true });
      if ('children' in anyExpr) {
        expect(anyExpr.children[0]).toMatchObject({ matchState: true });
        expect(anyExpr.children[1]).toMatchObject({ matchState: false });
      }
    });
  });

  describe('sourceReview semantics', () => {
    const now = new Date('2026-12-01T00:00:00.000Z');
    const baseSource: OfficialSource = {
      id: 'src.inz',
      title: 'INZ Student Visa',
      publisher: 'Immigration New Zealand',
      url: 'https://www.immigration.govt.nz/visas/fee-paying-student-visa/',
      checkedAt: '2026-11-01'
    };

    it('never infers verifiedAt from checkedAt', () => {
      expect(getSourceReviewState(baseSource, {}, now)).toEqual({
        state: 'needs_review',
        reason: 'unverified'
      });
    });

    it('flags invalid, future, stale, and explicit needs_review sources', () => {
      expect(getSourceReviewState({ ...baseSource, verifiedAt: 'not-a-date' }, {}, now).reason).toBe('invalid_date');
      expect(getSourceReviewState({ ...baseSource, verifiedAt: '2027-01-01' }, {}, now).reason).toBe('future_date');
      expect(getSourceReviewState({ ...baseSource, verifiedAt: '2026-01-01' }, { staleAfterDays: 180 }, now)).toMatchObject({
        state: 'needs_review',
        reason: 'stale'
      });
      expect(
        getSourceReviewState({ ...baseSource, verifiedAt: '2026-11-20', reviewStatus: 'needs_review' }, {}, now).reason
      ).toBe('explicit_review');
      expect(getSourceReviewState({ ...baseSource, verifiedAt: '2026-11-20' }, {}, now)).toMatchObject({
        state: 'stored',
        reason: 'stored'
      });
    });

    it('validates both Prep and Canonical Guide official HTTPS hosts while rejecting unsafe URLs', () => {
      expect(isSafeOfficialSourceUrl({ url: 'https://www.immigration.govt.nz/visas/' })).toBe(true);
      expect(isSafeOfficialSourceUrl({ url: 'https://www.uscis.gov/working-in-the-united-states' })).toBe(true);
      expect(isSafeOfficialSourceUrl({ url: 'https://www.dol.gov/agencies/eta' })).toBe(true);
      expect(isSafeOfficialSourceUrl({ url: 'https://china.usembassy-china.org.cn/visas/' })).toBe(true);

      expect(isSafeOfficialSourceUrl({ url: 'http://www.immigration.govt.nz/visas/' })).toBe(false);
      expect(isSafeOfficialSourceUrl({ url: 'https://user:pass@www.immigration.govt.nz/' })).toBe(false);
      expect(isSafeOfficialSourceUrl({ url: 'https://example.com/visa' })).toBe(false);
    });
  });

  describe('evidenceModules and independent RouteMaturity', () => {
    it('combines explicit and structurally inferred evidence modules in canonical order', () => {
      const pack: RoutePack = {
        id: 'synthetic-route',
        jurisdiction: 'nz',
        routeCategory: 'study',
        title: 'Synthetic Route',
        questions: { pages: [] },
        items: [baseItem, conditionalItem, formItem],
        rules,
        sources: [],
        evaluateEffects: (answers) => ({ answersForChecklist: answers, validationErrors: {}, warnings: {} }),
        defaultExportFileName: 'synthetic.json',
        evidenceModuleIds: ['translation']
      };

      expect(getRouteEvidenceModuleIds(pack)).toEqual([
        'identity',
        'funding',
        'translation',
        'official_form',
        'sponsor'
      ]);
    });

    it('keeps Guide, Preparation, content-review, and publication maturity independent', () => {
      const maturity: RouteMaturity = {
        guideStatus: 'available',
        preparationStatus: 'planned',
        contentReviewStatus: 'unreviewed',
        publicationStatus: 'internal_preview'
      };
      expect(maturity.guideStatus).toBe('available');
      expect(maturity.preparationStatus).toBe('planned');
      expect(maturity.contentReviewStatus).toBe('unreviewed');
      expect(maturity.publicationStatus).toBe('internal_preview');
    });
  });
});
