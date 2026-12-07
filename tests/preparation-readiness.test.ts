import { describe, expect, it } from 'vitest';
import type { ChecklistItem, FormPreparationField, PreparationFieldStatus } from '../src/domain/types';
import {
  deriveEffectiveChecklistStatuses,
  deriveOfficialFormChecklistStatus,
  derivePreparationFieldState,
  derivePreparationReadiness,
  deriveRelatedItemStatusSuggestion,
  deriveRelatedStatusReconciliation,
  getActivePreparationFields,
  groupActivePreparationFields
} from '../src/domain/preparationReadiness';
import { buildPreparationFieldKey } from '../src/domain/preparationFieldState';

describe('preparationReadiness domain logic', () => {
  const dummyItem: ChecklistItem = {
    id: 'test.form.item',
    category: 'application',
    title: '测试申请表',
    requirementType: 'usually_required',
    evidenceLayer: 'product_guidance',
    why: '测试原因',
    steps: ['步骤 1'],
    sourceIds: ['source.1'],
    kind: 'official_form',
    preparationFields: [
      {
        fieldKey: 'f1',
        label: '固定字段',
        group: '身份信息'
      },
      {
        fieldKey: 'f2',
        label: '条件字段 A',
        group: '行程信息',
        when: {
          field: 'hasTravelPlan',
          operator: 'equals',
          value: 'yes'
        }
      },
      {
        fieldKey: 'f3',
        label: '条件字段 B',
        group: '行程信息',
        when: {
          field: 'tripCount',
          operator: 'truthy'
        }
      },
      {
        fieldKey: 'f4',
        label: '无分组字段'
      }
    ]
  };

  describe('getActivePreparationFields', () => {
    it('returns empty array if item has no preparation fields', () => {
      const itemWithoutFields: ChecklistItem = { ...dummyItem, preparationFields: undefined };
      expect(getActivePreparationFields(itemWithoutFields, {})).toEqual([]);
    });

    it('filters fields correctly according to when expressions', () => {
      // Case 1: hasTravelPlan is yes, tripCount is falsy
      const active1 = getActivePreparationFields(dummyItem, {
        hasTravelPlan: 'yes',
        tripCount: 0
      });
      expect(active1.map((f) => f.fieldKey)).toEqual(['f1', 'f2', 'f4']);

      // Case 2: hasTravelPlan is no, tripCount is truthy
      const active2 = getActivePreparationFields(dummyItem, {
        hasTravelPlan: 'no',
        tripCount: 2
      });
      expect(active2.map((f) => f.fieldKey)).toEqual(['f1', 'f3', 'f4']);

      // Case 3: answers is empty/undefined
      const active3 = getActivePreparationFields(dummyItem, undefined);
      expect(active3.map((f) => f.fieldKey)).toEqual(['f1', 'f4']);
    });
  });

  describe('derivePreparationReadiness', () => {
    const activeFields: FormPreparationField[] = [
      { fieldKey: 'f1', label: 'Field 1' },
      { fieldKey: 'f2', label: 'Field 2' },
      { fieldKey: 'f3', label: 'Field 3' },
      { fieldKey: 'f4', label: 'Field 4' }
    ];

    it('treats missing statuses as not_started/pending', () => {
      const readiness = derivePreparationReadiness('test.form.item', activeFields, undefined);
      expect(readiness).toEqual({
        preparedCount: 0,
        inProgressCount: 0,
        needsReviewCount: 0,
        pendingCount: 4,
        notApplicableCount: 0,
        activeCount: 4,
        resolvedCount: 0
      });
    });

    it('accurately counts prepared, not_applicable, and not_started', () => {
      const statuses: Record<string, PreparationFieldStatus> = {
        [buildPreparationFieldKey('test.form.item', 'f1')]: { status: 'prepared' },
        [buildPreparationFieldKey('test.form.item', 'f2')]: { status: 'not_applicable' },
        [buildPreparationFieldKey('test.form.item', 'f3')]: { status: 'not_started' }
        // f4 is missing, so treated as not_started
      };

      const readiness = derivePreparationReadiness('test.form.item', activeFields, statuses);
      expect(readiness).toEqual({
        preparedCount: 1,
        inProgressCount: 0,
        needsReviewCount: 0,
        pendingCount: 2, // f3 and f4
        notApplicableCount: 1, // f2
        activeCount: 4,
        resolvedCount: 2 // prepared (1) + not_applicable (1)
      });
    });

    it('ignores status records for different formItemId or inactive fields', () => {
      const statuses: Record<string, PreparationFieldStatus> = {
        [buildPreparationFieldKey('other.form.item', 'f1')]: { status: 'prepared' },
        [buildPreparationFieldKey('test.form.item', 'f1')]: { status: 'prepared' },
        [buildPreparationFieldKey('test.form.item', 'inactive_field')]: { status: 'prepared' }
      };

      const subset: FormPreparationField[] = [{ fieldKey: 'f1', label: 'Field 1' }];
      const readiness = derivePreparationReadiness('test.form.item', subset, statuses);
      expect(readiness).toEqual({
        preparedCount: 1,
        inProgressCount: 0,
        needsReviewCount: 0,
        pendingCount: 0,
        notApplicableCount: 0,
        activeCount: 1,
        resolvedCount: 1
      });
    });

    it('calculates summary correctly with derived prepared, derived in_progress, manual prepared, and not_applicable', () => {
      const fieldsWithSource: FormPreparationField[] = [
        {
          fieldKey: 'f1',
          label: 'Field 1',
          readinessSource: { itemIds: ['source.item.1'], mode: 'any' }
        },
        {
          fieldKey: 'f2',
          label: 'Field 2',
          readinessSource: { itemIds: ['source.item.2'], mode: 'any' }
        },
        { fieldKey: 'f3', label: 'Field 3' },
        { fieldKey: 'f4', label: 'Field 4' }
      ];

      const activeItems: ChecklistItem[] = [
        { ...dummyItem, id: 'source.item.1' },
        { ...dummyItem, id: 'source.item.2' }
      ];

      const itemStatuses = {
        'source.item.1': 'prepared' as const,
        'source.item.2': 'in_progress' as const
      };

      const manualStatuses: Record<string, PreparationFieldStatus> = {
        [buildPreparationFieldKey('test.form.item', 'f3')]: { status: 'prepared' },
        [buildPreparationFieldKey('test.form.item', 'f4')]: { status: 'not_applicable' }
      };

      const readiness = derivePreparationReadiness(
        'test.form.item',
        fieldsWithSource,
        manualStatuses,
        itemStatuses,
        activeItems
      );

      // f1 is derived prepared
      // f2 has source.item.2 which is in_progress -> derived in_progress
      // f3 is manual prepared
      // f4 is manual not_applicable
      expect(readiness).toEqual({
        preparedCount: 2, // f1 (derived) + f3 (manual)
        inProgressCount: 1, // f2 (derived in_progress)
        needsReviewCount: 0,
        pendingCount: 0,
        notApplicableCount: 1, // f4
        activeCount: 4,
        resolvedCount: 3 // prepared (2) + not_applicable (1)
      });
    });
  });

  describe('derivePreparationFieldState', () => {
    const activeItems: ChecklistItem[] = [
      { ...dummyItem, id: 'item.a' },
      { ...dummyItem, id: 'item.b' }
    ];

    it('derives prepared when mode is any and at least one source item is prepared', () => {
      const field: FormPreparationField = {
        fieldKey: 'test.field',
        label: 'Test Field',
        readinessSource: { itemIds: ['item.a', 'item.b'], mode: 'any' }
      };

      const res = derivePreparationFieldState(
        'test.form.item',
        field,
        undefined,
        { 'item.a': 'prepared', 'item.b': 'not_started' },
        activeItems
      );

      expect(res).toEqual({
        effectiveStatus: 'prepared',
        isDerived: true,
        derivedFromItemIds: ['item.a']
      });
    });

    it('derives in_progress when mode is any and source items are in_progress or needs_review', () => {
      const field: FormPreparationField = {
        fieldKey: 'test.field',
        label: 'Test Field',
        readinessSource: { itemIds: ['item.a', 'item.b'], mode: 'any' }
      };

      const resInProgress = derivePreparationFieldState(
        'test.form.item',
        field,
        undefined,
        { 'item.a': 'in_progress', 'item.b': 'not_started' },
        activeItems
      );

      expect(resInProgress).toEqual({
        effectiveStatus: 'in_progress',
        isDerived: true,
        derivedFromItemIds: ['item.a']
      });

      const resNeedsReview = derivePreparationFieldState(
        'test.form.item',
        field,
        undefined,
        { 'item.a': 'needs_review', 'item.b': 'not_started' },
        activeItems
      );

      expect(resNeedsReview).toEqual({
        effectiveStatus: 'in_progress',
        isDerived: true,
        derivedFromItemIds: ['item.a']
      });
    });

    it('does not derive progress when source item is not_started or not_applicable', () => {
      const field: FormPreparationField = {
        fieldKey: 'test.field',
        label: 'Test Field',
        readinessSource: { itemIds: ['item.a', 'item.b'], mode: 'any' }
      };

      const resNotStarted = derivePreparationFieldState(
        'test.form.item',
        field,
        undefined,
        { 'item.a': 'not_started', 'item.b': 'not_started' },
        activeItems
      );

      expect(resNotStarted).toEqual({
        effectiveStatus: 'not_started',
        isDerived: false,
        derivedFromItemIds: []
      });

      const resNotApplicable = derivePreparationFieldState(
        'test.form.item',
        field,
        undefined,
        { 'item.a': 'not_applicable', 'item.b': 'not_applicable' },
        activeItems
      );

      expect(resNotApplicable).toEqual({
        effectiveStatus: 'not_started',
        isDerived: false,
        derivedFromItemIds: []
      });
    });

    it('handles mode all: derives prepared only when all are prepared, or in_progress if partially active', () => {
      const field: FormPreparationField = {
        fieldKey: 'test.field',
        label: 'Test Field',
        readinessSource: { itemIds: ['item.a', 'item.b'], mode: 'all' }
      };

      // Only one prepared -> in_progress
      const partial = derivePreparationFieldState(
        'test.form.item',
        field,
        undefined,
        { 'item.a': 'prepared', 'item.b': 'not_started' },
        activeItems
      );
      expect(partial).toEqual({
        effectiveStatus: 'in_progress',
        isDerived: true,
        derivedFromItemIds: ['item.a']
      });

      // Both prepared -> prepared
      const all = derivePreparationFieldState(
        'test.form.item',
        field,
        undefined,
        { 'item.a': 'prepared', 'item.b': 'prepared' },
        activeItems
      );
      expect(all).toEqual({
        effectiveStatus: 'prepared',
        isDerived: true,
        derivedFromItemIds: ['item.a', 'item.b']
      });

      // Neither active -> not_started
      const none = derivePreparationFieldState(
        'test.form.item',
        field,
        undefined,
        { 'item.a': 'not_started', 'item.b': 'not_started' },
        activeItems
      );
      expect(none.effectiveStatus).toBe('not_started');
      expect(none.isDerived).toBe(false);
    });

    it('does not derive prepared if source item is not in active checklist items', () => {
      const field: FormPreparationField = {
        fieldKey: 'test.field',
        label: 'Test Field',
        readinessSource: { itemIds: ['item.missing'], mode: 'any' }
      };

      const res = derivePreparationFieldState(
        'test.form.item',
        field,
        undefined,
        { 'item.missing': 'prepared' },
        activeItems // item.missing is not here
      );

      expect(res.isDerived).toBe(false);
      expect(res.effectiveStatus).toBe('not_started');
    });

    it('preserves manual not_applicable even when source item is prepared', () => {
      const field: FormPreparationField = {
        fieldKey: 'test.field',
        label: 'Test Field',
        readinessSource: { itemIds: ['item.a'], mode: 'any' }
      };

      const manualStatuses: Record<string, PreparationFieldStatus> = {
        [buildPreparationFieldKey('test.form.item', 'test.field')]: { status: 'not_applicable' }
      };

      // Even when item.a is prepared, manual not_applicable takes absolute priority
      const satisfied = derivePreparationFieldState(
        'test.form.item',
        field,
        manualStatuses,
        { 'item.a': 'prepared' },
        activeItems
      );
      expect(satisfied.effectiveStatus).toBe('not_applicable');
      expect(satisfied.isDerived).toBe(false);

      // When item.a is in_progress, still not_applicable
      const inProg = derivePreparationFieldState(
        'test.form.item',
        field,
        manualStatuses,
        { 'item.a': 'in_progress' },
        activeItems
      );
      expect(inProg.effectiveStatus).toBe('not_applicable');
      expect(inProg.isDerived).toBe(false);
    });
  });

  describe('groupActivePreparationFields', () => {
    it('groups active fields and assigns default group when missing', () => {
      const active = getActivePreparationFields(dummyItem, { hasTravelPlan: 'yes' });
      const groups = groupActivePreparationFields(active);

      expect(groups).toEqual([
        {
          name: '身份信息',
          fields: [expect.objectContaining({ fieldKey: 'f1' })]
        },
        {
          name: '行程信息',
          fields: [expect.objectContaining({ fieldKey: 'f2' })]
        },
        {
          name: '基本信息',
          fields: [expect.objectContaining({ fieldKey: 'f4' })]
        }
      ]);
    });
  });

  describe('deriveOfficialFormChecklistStatus', () => {
    it('returns not_started when activeCount is 0', () => {
      const summary = {
        preparedCount: 0,
        inProgressCount: 0,
        pendingCount: 0,
        notApplicableCount: 0,
        activeCount: 0,
        resolvedCount: 0
      };
      expect(deriveOfficialFormChecklistStatus(summary)).toBe('not_started');
    });

    it('returns not_started when activeCount > 0 and resolvedCount is 0 and inProgressCount is 0', () => {
      const summary = {
        preparedCount: 0,
        inProgressCount: 0,
        pendingCount: 3,
        notApplicableCount: 0,
        activeCount: 3,
        resolvedCount: 0
      };
      expect(deriveOfficialFormChecklistStatus(summary)).toBe('not_started');
    });

    it('returns in_progress when inProgressCount > 0 even if resolvedCount is 0', () => {
      const summary = {
        preparedCount: 0,
        inProgressCount: 1,
        pendingCount: 2,
        notApplicableCount: 0,
        activeCount: 3,
        resolvedCount: 0
      };
      expect(deriveOfficialFormChecklistStatus(summary)).toBe('in_progress');
    });

    it('returns in_progress when 0 < resolvedCount < activeCount', () => {
      const summaryA = {
        preparedCount: 1,
        inProgressCount: 0,
        pendingCount: 2,
        notApplicableCount: 0,
        activeCount: 3,
        resolvedCount: 1
      };
      expect(deriveOfficialFormChecklistStatus(summaryA)).toBe('in_progress');

      const summaryB = {
        preparedCount: 0,
        inProgressCount: 0,
        pendingCount: 2,
        notApplicableCount: 1,
        activeCount: 3,
        resolvedCount: 1
      };
      expect(deriveOfficialFormChecklistStatus(summaryB)).toBe('in_progress');

      const summaryC = {
        preparedCount: 1,
        inProgressCount: 1,
        pendingCount: 0,
        notApplicableCount: 1,
        activeCount: 3,
        resolvedCount: 2
      };
      expect(deriveOfficialFormChecklistStatus(summaryC)).toBe('in_progress');
    });

    it('returns prepared when resolvedCount equals activeCount', () => {
      // all prepared
      const summaryAllPrepared = {
        preparedCount: 3,
        inProgressCount: 0,
        pendingCount: 0,
        notApplicableCount: 0,
        activeCount: 3,
        resolvedCount: 3
      };
      expect(deriveOfficialFormChecklistStatus(summaryAllPrepared)).toBe('prepared');

      // mix of prepared and not_applicable
      const summaryMixed = {
        preparedCount: 2,
        inProgressCount: 0,
        pendingCount: 0,
        notApplicableCount: 1,
        activeCount: 3,
        resolvedCount: 3
      };
      expect(deriveOfficialFormChecklistStatus(summaryMixed)).toBe('prepared');

      // all not_applicable
      const summaryAllNA = {
        preparedCount: 0,
        inProgressCount: 0,
        pendingCount: 0,
        notApplicableCount: 3,
        activeCount: 3,
        resolvedCount: 3
      };
      expect(deriveOfficialFormChecklistStatus(summaryAllNA)).toBe('prepared');
    });
  });

  describe('deriveEffectiveChecklistStatuses', () => {
    const ordinaryItem: ChecklistItem = {
      id: 'identity.passport',
      category: '身份材料',
      title: '有效护照',
      requirementType: 'usually_required',
      evidenceLayer: 'inz_visa',
      why: '确认身份',
      steps: ['检查护照有效期'],
      sourceIds: ['source.1']
    };

    const formItemWithFields: ChecklistItem = {
      id: 'app.form',
      category: '申请表',
      title: '在线申请表',
      kind: 'official_form',
      requirementType: 'usually_required',
      evidenceLayer: 'inz_visa',
      why: '官方申报',
      steps: ['完成填写'],
      sourceIds: ['source.1'],
      preparationFields: [
        {
          fieldKey: 'passportNumber',
          label: '护照号码',
          readinessSource: {
            itemIds: ['identity.passport'],
            mode: 'all'
          }
        },
        {
          fieldKey: 'travelDetails',
          label: '出行详情'
        }
      ]
    };

    it('preserves ordinary item raw statuses (defaulting to not_started if missing)', () => {
      const items = [ordinaryItem];
      const res1 = deriveEffectiveChecklistStatuses(items, { 'identity.passport': 'prepared' }, {}, {});
      expect(res1['identity.passport']).toBe('prepared');

      const res2 = deriveEffectiveChecklistStatuses(items, { 'identity.passport': 'in_progress' }, {}, {});
      expect(res2['identity.passport']).toBe('in_progress');

      const res3 = deriveEffectiveChecklistStatuses(items, {}, {}, {});
      expect(res3['identity.passport']).toBe('not_started');
    });

    it('derives official form status: not_started when none resolved', () => {
      const items = [ordinaryItem, formItemWithFields];
      const res = deriveEffectiveChecklistStatuses(
        items,
        { 'identity.passport': 'not_started' },
        {},
        {}
      );
      expect(res['app.form']).toBe('not_started');
    });

    it('derives official form status: in_progress when partial resolved (manual or derived)', () => {
      const items = [ordinaryItem, formItemWithFields];

      // Case 1: Manual preparation on one field
      const manualRes = deriveEffectiveChecklistStatuses(
        items,
        { 'identity.passport': 'not_started' },
        {
          [buildPreparationFieldKey('app.form', 'travelDetails')]: {
            status: 'prepared'
          }
        },
        {}
      );
      expect(manualRes['app.form']).toBe('in_progress');

      // Case 2: Derived preparation from source item
      const derivedRes = deriveEffectiveChecklistStatuses(
        items,
        { 'identity.passport': 'prepared' },
        {},
        {}
      );
      // passportNumber is derived as prepared, travelDetails is not_started -> 1/2 resolved -> in_progress
      expect(derivedRes['app.form']).toBe('in_progress');
    });

    it('derives official form status: prepared when all fields are resolved (including derived readiness)', () => {
      const items = [ordinaryItem, formItemWithFields];

      // identity.passport is prepared -> passportNumber is derived prepared
      // travelDetails is marked not_applicable manually
      const res = deriveEffectiveChecklistStatuses(
        items,
        { 'identity.passport': 'prepared' },
        {
          [buildPreparationFieldKey('app.form', 'travelDetails')]: {
            status: 'not_applicable'
          }
        },
        {}
      );
      // Both fields resolved (1 derived prepared, 1 manual not_applicable) -> form is prepared
      expect(res['app.form']).toBe('prepared');
      expect(res['identity.passport']).toBe('prepared');
    });

    it('derives official form status: in_progress when at least one field is in_progress and none resolved', () => {
      const items = [ordinaryItem, formItemWithFields];

      // identity.passport is in_progress -> passportNumber is derived in_progress
      // travelDetails is not_started -> activeCount: 2, resolvedCount: 0, inProgressCount: 1 -> in_progress
      const res = deriveEffectiveChecklistStatuses(
        items,
        { 'identity.passport': 'in_progress' },
        {},
        {}
      );
      expect(res['app.form']).toBe('in_progress');
    });

    const activeSourceItems: ChecklistItem[] = [
      {
        ...dummyItem,
        id: 'item.a',
        title: 'Source Item A'
      }
    ];

    it('honors precedence: manual prepared and not_applicable are not overridden by derived in_progress', () => {
      const field: FormPreparationField = {
        fieldKey: 'test.field',
        label: 'Test Field',
        readinessSource: { itemIds: ['item.a'], mode: 'any' }
      };

      // Manual prepared with source in_progress -> stays prepared (manual)
      const manualPrep = derivePreparationFieldState(
        'test.form.item',
        field,
        { [buildPreparationFieldKey('test.form.item', 'test.field')]: { status: 'prepared' } },
        { 'item.a': 'in_progress' },
        activeSourceItems
      );
      expect(manualPrep).toEqual({
        effectiveStatus: 'prepared',
        isDerived: false,
        derivedFromItemIds: []
      });

      // Manual not_applicable with source in_progress -> stays not_applicable (manual)
      const manualNA = derivePreparationFieldState(
        'test.form.item',
        field,
        { [buildPreparationFieldKey('test.form.item', 'test.field')]: { status: 'not_applicable' } },
        { 'item.a': 'in_progress' },
        activeSourceItems
      );
      expect(manualNA).toEqual({
        effectiveStatus: 'not_applicable',
        isDerived: false,
        derivedFromItemIds: []
      });

      // Manual not_applicable with source prepared -> also stays not_applicable (manual absolute priority)
      const manualNAWithSourcePrepared = derivePreparationFieldState(
        'test.form.item',
        field,
        { [buildPreparationFieldKey('test.form.item', 'test.field')]: { status: 'not_applicable' } },
        { 'item.a': 'prepared' },
        activeSourceItems
      );
      expect(manualNAWithSourcePrepared).toEqual({
        effectiveStatus: 'not_applicable',
        isDerived: false,
        derivedFromItemIds: []
      });
    });

    it('honors rollback: source prepared -> in_progress -> not_started', () => {
      const field: FormPreparationField = {
        fieldKey: 'test.field',
        label: 'Test Field',
        readinessSource: { itemIds: ['item.a'], mode: 'any' }
      };

      // Step 1: source prepared -> derived prepared
      const s1 = derivePreparationFieldState(
        'test.form.item',
        field,
        undefined,
        { 'item.a': 'prepared' },
        activeSourceItems
      );
      expect(s1.effectiveStatus).toBe('prepared');
      expect(s1.isDerived).toBe(true);

      // Step 2: source rolled back to in_progress -> derived in_progress
      const s2 = derivePreparationFieldState(
        'test.form.item',
        field,
        undefined,
        { 'item.a': 'in_progress' },
        activeSourceItems
      );
      expect(s2.effectiveStatus).toBe('in_progress');
      expect(s2.isDerived).toBe(true);

      // Step 3: source rolled back to not_started -> falls back to manual not_started
      const s3 = derivePreparationFieldState(
        'test.form.item',
        field,
        undefined,
        { 'item.a': 'not_started' },
        activeSourceItems
      );
      expect(s3.effectiveStatus).toBe('not_started');
      expect(s3.isDerived).toBe(false);
    });
  });

  describe('deriveRelatedStatusReconciliation', () => {
    const fieldWithSuggestion: FormPreparationField = {
      fieldKey: 'passportInfo',
      label: '护照信息',
      statusSyncSuggestion: {
        sourceItemId: 'identity.passport',
        allowedTargetStatuses: ['in_progress', 'prepared']
      }
    };

    it('Scenario A: item not_started and field prepared -> syncFieldTo: not_started, syncItemTo: prepared', () => {
      const res = deriveRelatedStatusReconciliation(
        fieldWithSuggestion,
        'prepared',
        'not_started'
      );
      expect(res).toEqual({
        itemId: 'identity.passport',
        itemStatus: 'not_started',
        fieldStatus: 'prepared',
        syncItemTo: 'prepared',
        syncFieldTo: 'not_started'
      });
    });

    it('Scenario B: item in_progress and field prepared -> syncFieldTo: in_progress, syncItemTo: prepared', () => {
      const res = deriveRelatedStatusReconciliation(
        fieldWithSuggestion,
        'prepared',
        'in_progress'
      );
      expect(res).toEqual({
        itemId: 'identity.passport',
        itemStatus: 'in_progress',
        fieldStatus: 'prepared',
        syncItemTo: 'prepared',
        syncFieldTo: 'in_progress'
      });
    });

    it('Scenario C: item not_started and field in_progress -> syncFieldTo: not_started, syncItemTo: in_progress', () => {
      const res = deriveRelatedStatusReconciliation(
        fieldWithSuggestion,
        'in_progress',
        'not_started'
      );
      expect(res).toEqual({
        itemId: 'identity.passport',
        itemStatus: 'not_started',
        fieldStatus: 'in_progress',
        syncItemTo: 'in_progress',
        syncFieldTo: 'not_started'
      });
    });

    it('Scenario D: item/field matching (e.g. both in_progress or both prepared) -> null', () => {
      expect(deriveRelatedStatusReconciliation(fieldWithSuggestion, 'in_progress', 'in_progress')).toBeNull();
      expect(deriveRelatedStatusReconciliation(fieldWithSuggestion, 'prepared', 'prepared')).toBeNull();
      expect(deriveRelatedStatusReconciliation(fieldWithSuggestion, 'not_started', 'not_started')).toBeNull();
    });

    it('Scenario E: item in protected needs_review status -> null', () => {
      expect(deriveRelatedStatusReconciliation(fieldWithSuggestion, 'prepared', 'needs_review')).toBeNull();
      expect(deriveRelatedStatusReconciliation(fieldWithSuggestion, 'in_progress', 'needs_review')).toBeNull();
    });

    it('Scenario F: item in protected not_applicable status -> null', () => {
      expect(deriveRelatedStatusReconciliation(fieldWithSuggestion, 'prepared', 'not_applicable')).toBeNull();
      expect(deriveRelatedStatusReconciliation(fieldWithSuggestion, 'in_progress', 'not_applicable')).toBeNull();
    });

    it('Scenario G: field manual status is not_applicable -> null', () => {
      expect(deriveRelatedStatusReconciliation(fieldWithSuggestion, 'not_applicable', 'not_started')).toBeNull();
      expect(deriveRelatedStatusReconciliation(fieldWithSuggestion, 'not_applicable', 'in_progress')).toBeNull();
    });

    it('Scenario H: field has no manual status (undefined, only derived) -> null', () => {
      expect(deriveRelatedStatusReconciliation(fieldWithSuggestion, undefined, 'not_started')).toBeNull();
      expect(deriveRelatedStatusReconciliation(fieldWithSuggestion, undefined, 'in_progress')).toBeNull();
    });

    it('returns null when field has no statusSyncSuggestion configured', () => {
      const fieldWithoutSuggestion: FormPreparationField = {
        fieldKey: 'generalNotes',
        label: '通用备注'
      };
      expect(deriveRelatedStatusReconciliation(fieldWithoutSuggestion, 'prepared', 'not_started')).toBeNull();
    });

    it('filters syncItemTo when suggested status is not in allowedTargetStatuses, preserving syncFieldTo', () => {
      const fieldWithRestrictedSync: FormPreparationField = {
        fieldKey: 'passportInfo',
        label: '护照信息',
        statusSyncSuggestion: {
          sourceItemId: 'identity.passport',
          allowedTargetStatuses: ['prepared'] // does not allow in_progress for item
        }
      };
      const res = deriveRelatedStatusReconciliation(
        fieldWithRestrictedSync,
        'in_progress',
        'not_started'
      );
      // syncItemTo (in_progress) is filtered out, but syncFieldTo (not_started) is still valid!
      expect(res).toEqual({
        itemId: 'identity.passport',
        itemStatus: 'not_started',
        fieldStatus: 'in_progress',
        syncItemTo: undefined,
        syncFieldTo: 'not_started'
      });
    });
  });
});
