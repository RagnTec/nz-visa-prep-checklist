import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ChecklistItem, ChecklistRule, OfficialSource, SavedProject } from '../src/domain/types';
import type { RoutePack } from '../src/domain/route';
import type { Workspace } from '../src/domain/workspace';
import { buildPreparationSnapshot } from '../src/domain/preparationSnapshot';
import {
  buildApplicationHubReadModel,
  deriveApplicationProgressState,
  formatApplicationProgress
} from '../src/domain/applicationHub';
import {
  buildPreparationReport,
  escapeHtml,
  renderPreparationReportHtml
} from '../src/domain/preparationReport';
import { buildCanonicalPrompt, createGenerationRequest } from '../src/domain/promptBuilder';
import { buildGenerationContext } from '../src/domain/generationContext';
import { generateWithLocalModel, LocalGenerationError } from '../src/domain/localGeneration';
import { buildPreparationFieldKey } from '../src/domain/preparationFieldState';

const sources: OfficialSource[] = [
  {
    id: 'src.verified',
    title: 'Verified Official Guide',
    publisher: 'Immigration New Zealand',
    url: 'https://www.immigration.govt.nz/visas/fee-paying-student-visa/',
    checkedAt: '2026-11-01',
    verifiedAt: '2026-11-15'
  },
  {
    id: 'src.unverified',
    title: 'Unverified Source <script>alert(1)</script>',
    publisher: 'Example Dept',
    url: 'https://untrusted.example.test/page',
    checkedAt: '2026-11-01'
  }
];

const items: ChecklistItem[] = [
  {
    id: 'identity.passport',
    category: '身份材料',
    title: '有效护照',
    requirementType: 'usually_required',
    evidenceLayer: 'inz_visa',
    why: '确认身份',
    steps: ['核对有效期'],
    sourceIds: ['src.verified'],
    defaultIncluded: true
  },
  {
    id: 'funding.sponsorBank',
    category: '资金材料',
    title: '资助人银行流水',
    requirementType: 'answer_dependent',
    evidenceLayer: 'inz_visa',
    why: '核验资助',
    steps: ['准备流水'],
    sourceIds: ['src.unverified']
  },
  {
    id: 'application.form',
    category: '官方申请表',
    title: '在线申请表',
    kind: 'official_form',
    requirementType: 'usually_required',
    evidenceLayer: 'inz_visa',
    why: '官方申报',
    steps: ['填写表单'],
    sourceIds: ['src.verified'],
    defaultIncluded: true,
    preparationFields: [
      { fieldKey: 'passportNo', label: '护照号码', sourceItemIds: ['identity.passport'] },
      {
        fieldKey: 'sponsorName',
        label: '资助人姓名',
        when: { field: 'funding.payer', operator: 'equals', value: 'sponsor' }
      }
    ]
  }
];

const rules: ChecklistRule[] = [
  {
    id: 'rule.sponsor',
    when: { field: 'funding.payer', operator: 'equals', value: 'sponsor' },
    addChecklistItems: ['funding.sponsorBank']
  }
];

const syntheticPack: RoutePack = {
  id: 'nz-student-fee-paying',
  jurisdiction: 'nz',
  routeCategory: 'study',
  title: 'Synthetic Route <b>Title</b>',
  eyebrow: 'Synthetic Visa',
  disclaimerFooter: 'Not legal advice & synthetic disclaimer.',
  questions: {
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
            name: 'travel.countriesPlanned',
            title: '计划前往国家',
            choices: [
              { value: 'fr', text: '法国' },
              { value: 'de', text: '德国' }
            ]
          },
          {
            name: 'documents.nonEnglish',
            title: '是否有非英文材料'
          },
          {
            name: 'identity.passportNumber',
            title: '护照号'
          }
        ]
      },
      {
        name: 'p2',
        visibleIf: '{funding.payer} = "sponsor"',
        elements: []
      }
    ]
  },
  items,
  rules,
  sources,
  evaluateEffects: (answers) => ({
    answersForChecklist: answers,
    validationErrors: {},
    warnings: {}
  }),
  defaultExportFileName: 'synthetic.json'
};

describe('M1-C projections, reports and generation contracts', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('buildPreparationSnapshot & Application Hub consistency', () => {
    const now = new Date('2026-12-01T00:00:00.000Z');

    it('excludes inactive items/fields, never counts needs_review as complete, and prioritizes needs_review as nextActionItemId', () => {
      const sponsorFieldKey = buildPreparationFieldKey('application.form', 'sponsorName');
      const passportFieldKey = buildPreparationFieldKey('application.form', 'passportNo');

      const snapshot = buildPreparationSnapshot({
        pack: syntheticPack,
        answers: { funding: { payer: 'self' } },
        statuses: {
          'identity.passport': 'needs_review',
          'funding.sponsorBank': 'prepared' // inactive -> excluded from denominator
        },
        preparationFieldStatuses: {
          [passportFieldKey]: { status: 'prepared' },
          [sponsorFieldKey]: { status: 'needs_review' } // inactive -> excluded from form counts
        },
        surveyCompleted: true,
        now
      });

      expect(snapshot.totalCount).toBe(2); // identity.passport + application.form
      expect(snapshot.completedCount).toBe(1); // only application.form is prepared
      expect(snapshot.needsReviewCount).toBe(1); // identity.passport
      expect(snapshot.nextActionItemId).toBe('identity.passport');
      expect(snapshot.stage).toBe('materials');
      expect(snapshot.formTotalCount).toBe(1);
      expect(snapshot.formCompletedCount).toBe(1);
      expect(snapshot.sourceReviewPendingCount).toBe(0); // only src.verified is active
    });

    it('surfaces shared snapshot metrics and relationships in Application Hub while keeping conditional surveys honest', () => {
      const workspace: Workspace = {
        people: [
          { personId: 'p1', displayName: 'Applicant A' },
          { personId: 'p2', displayName: 'Applicant B' }
        ],
        relationships: [
          { kind: 'spouse_or_partner', relationshipId: 'rel-1', personAId: 'p1', personBId: 'p2' }
        ],
        applications: [
          { applicationId: 'app-1', applicantPersonId: 'p1', routeId: 'nz-student-fee-paying' },
          { applicationId: 'app-2', applicantPersonId: 'p2', routeId: 'nz-student-fee-paying' }
        ]
      };
      const completedProject: SavedProject = {
        id: 'app-1',
        routeId: 'nz-student-fee-paying',
        schemaVersion: 7,
        surveyCompleted: true,
        answers: { funding: { payer: 'sponsor' } },
        statuses: { 'identity.passport': 'prepared', 'funding.sponsorBank': 'needs_review' },
        updatedAt: '2026-12-01T10:00:00.000Z'
      };
      const incompleteSurveyProject: SavedProject = {
        id: 'app-2',
        routeId: 'nz-student-fee-paying',
        schemaVersion: 7,
        surveyCompleted: false,
        answers: {},
        statuses: {},
        updatedAt: '2026-12-01T10:05:00.000Z'
      };

      const hub = buildApplicationHubReadModel({
        workspace,
        activeApplicationId: 'app-1',
        resolveRoutePack: () => syntheticPack,
        projects: [completedProject, incompleteSurveyProject]
      });

      const app1 = hub.people[0].applications[0];
      expect(app1.totalCount).toBe(3);
      expect(app1.completedCount).toBe(1);
      expect(app1.needsReviewCount).toBe(1);
      expect(app1.stage).toBe('materials');
      expect(app1.sourceReviewPendingCount).toBe(1); // src.unverified is active
      expect(hub.relationships).toEqual([
        { relationshipId: 'rel-1', kind: 'spouse_or_partner', personAName: 'Applicant A', personBName: 'Applicant B' }
      ]);

      // Conditional page route must report survey_in_progress rather than static page denominator
      const state2 = deriveApplicationProgressState(incompleteSurveyProject, () => syntheticPack);
      expect(state2).toEqual({ kind: 'survey_in_progress' });
      expect(formatApplicationProgress({ kind: 'material_profile_incomplete' })).toBe('情况问卷信息待补充');
    });
  });

  describe('buildPreparationReport & HTML rendering privacy', () => {
    const now = new Date('2026-12-01T00:00:00.000Z');
    const answers = {
      funding: { payer: 'sponsor' },
      travel: { countriesPlanned: ['fr', 'de'] },
      documents: { nonEnglish: true },
      identity: { passportNumber: 'E99999999' }, // NOT in allowlist
      unlistedFreeText: 'Private free text <script>x</script>'
    };

    it('excludes applicant facts by default and enforces allowlist + valid enum/choice checks on opt-in', () => {
      const defaultReport = buildPreparationReport({
        pack: syntheticPack,
        items,
        answers,
        statuses: { 'identity.passport': 'prepared' },
        now
      });
      expect(defaultReport.factsIncluded).toBe(false);
      expect(defaultReport.facts).toEqual([]);
      expect(defaultReport.availableFacts.map((f) => f.key)).toEqual([
        'funding.payer',
        'travel.countriesPlanned',
        'documents.nonEnglish'
      ]);

      // Invalid / free-text value injected into an allowlisted enum key must be excluded
      const tamperedReport = buildPreparationReport({
        pack: syntheticPack,
        items,
        answers: {
          ...answers,
          funding: { payer: 'arbitrary_free_text_injection' },
          travel: { countriesPlanned: ['fr', 'unexpected_value'] }
        },
        statuses: {},
        includeFacts: true,
        now
      });
      expect(tamperedReport.factsIncluded).toBe(true);
      expect(tamperedReport.facts.map((f) => f.key)).toEqual(['documents.nonEnglish']);
    });

    it('escapes HTML payloads and omits unsafe non-official URLs from rendered links', () => {
      const report = buildPreparationReport({
        pack: syntheticPack,
        items,
        answers,
        statuses: { 'identity.passport': 'prepared' },
        includeFacts: true,
        now
      });
      const html = renderPreparationReportHtml(report, now);

      expect(escapeHtml('<script>"\'&</script>')).toBe('&lt;script&gt;&quot;&#39;&amp;&lt;/script&gt;');
      expect(html).not.toContain('<script>');
      expect(html).toContain('&lt;b&gt;Title&lt;/b&gt;');
      expect(html).toContain('https://www.immigration.govt.nz/visas/fee-paying-student-visa/');
      expect(html).not.toContain('href="https://untrusted.example.test/page"');
    });
  });

  describe('promptBuilder & localGeneration safeguards', () => {
    it('preserves missing facts and warnings while supporting optional targetLanguage', () => {
      const task = {
        taskKey: 't1',
        title: 'Statement',
        outputType: 'statement' as const,
        templateKey: 'tpl1',
        factRequirements: [
          {
            factKey: 'program',
            label: '课程',
            required: true,
            source: { type: 'answer' as const, path: 'study.program' },
            sensitivity: 'normal' as const
          }
        ]
      };
      const template = {
        templateKey: 'tpl1',
        userPromptTemplate: '课程：{{program}} / 未知：{{undeclaredKey}}'
      };
      const context = buildGenerationContext({
        task,
        route: syntheticPack,
        answers: {}
      });

      const zhDefault = buildCanonicalPrompt(task, context, template);
      expect(zhDefault.hasMissingRequiredFacts).toBe(true);
      expect(zhDefault.missingRequiredFactKeys).toEqual(['program']);
      expect(zhDefault.warnings).toEqual(['Unknown prompt placeholder: undeclaredKey']);
      expect(zhDefault.userPrompt).toContain('[NEEDS USER INPUT: 课程]');
      expect(zhDefault.targetLanguage).toBeUndefined();

      const enTargeted = buildCanonicalPrompt(task, context, template, 'en');
      expect(enTargeted.targetLanguage).toBe('en');
      expect(enTargeted.userPrompt).toContain('Write the final draft in English.');
      expect(enTargeted.warnings).toEqual(['Unknown prompt placeholder: undeclaredKey']);
    });

    it('enforces fetch privacy restrictions (omit credentials, no-store, no-referrer, redirect error) and AbortSignal', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
        json: async () => ({ choices: [{ message: { content: 'Draft' } }], model: 'local-m' })
      });
      vi.stubGlobal('fetch', mockFetch);

      const task = {
        taskKey: 't1',
        title: 'T',
        outputType: 'summary' as const,
        templateKey: 'tpl1',
        factRequirements: []
      };
      const template = { templateKey: 'tpl1', userPromptTemplate: 'Hello' };
      const context = buildGenerationContext({ task, route: syntheticPack, answers: {} });
      const prompt = buildCanonicalPrompt(task, context, template);
      const request = createGenerationRequest(task, prompt, context);

      await generateWithLocalModel({
        config: { endpoint: 'http://127.0.0.1:11434/v1/chat/completions', model: 'local-m' },
        request
      });

      expect(mockFetch).toHaveBeenCalledWith(
        'http://127.0.0.1:11434/v1/chat/completions',
        expect.objectContaining({
          credentials: 'omit',
          cache: 'no-store',
          referrerPolicy: 'no-referrer',
          redirect: 'error'
        })
      );

      const controller = new AbortController();
      controller.abort();
      await expect(
        generateWithLocalModel({
          config: { endpoint: 'http://127.0.0.1:11434/v1/chat/completions', model: 'local-m' },
          request,
          signal: controller.signal
        })
      ).rejects.toThrow(LocalGenerationError);
    });
  });
});
