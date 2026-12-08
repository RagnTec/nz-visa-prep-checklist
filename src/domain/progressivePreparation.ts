import {
  evaluateRuleExpression,
  generateChecklist
} from './checklist';
import type { RoutePack } from './route';
import { getSourceReviewState } from './sourceReview';
import type { ChecklistItem, ChecklistRule, RuleExpression } from './types';

export type PreparationMode = 'quick' | 'detailed';

/**
 * Curated 3-5 high-value quick questions for routes whose full questionnaire
 * exceeds 5 questions. Compact routes (<= 5 questions) use their existing questions.
 */
export const QUICK_QUESTION_NAMES: Readonly<Record<string, readonly string[]>> = {
  'nz-student-fee-paying': [
    'study.hasOffer',
    'study.tuitionPaid',
    'travel.locationContext',
    'funding.arrangementType',
    'family.linkedApplicationContext'
  ],
  'nz-visitor': [
    'scope.isAdultApplicant',
    'visit.primaryPurpose',
    'funding.fundingSource',
    'identity.hasValidPassport',
    'identity.passportValidityConfirmed'
  ],
  'ca-study-permit': [
    'scope.applicationLocation',
    'scope.destinationProvince',
    'scope.studyType'
  ],
  'nz-aewv': [
    'scope.confirmedAewvPathway',
    'skills.minimumSkillEvidenceStatus',
    'skills.registrationStatus',
    'english.requirementStatus'
  ],
  'nz-china-working-holiday': [
    'scope.confirmedChinaWorkingHoliday',
    'scope.citizenshipStatus',
    'scope.ageBand',
    'scope.applicationResidence',
    'scope.previousNzWorkingHolidayVisa'
  ],
  'nz-post-study-work': [
    'scope.confirmedPostStudyWork',
    'study.qualificationPathway',
    'timing.applicationWindowStatus',
    'history.previousPostStudyWorkVisa',
    'documents.hasNonEnglishDocuments'
  ],
  'au-visitor': [
    'scope.confirmedTouristPurpose',
    'scope.confirmedVisaPathway',
    'scope.confirmedOffshoreApplication',
    'applicant.isEmployed',
    'documents.hasNonEnglishDocuments'
  ]
};

interface SurveyElementLike {
  name?: string;
  type?: string;
  visibleIf?: string;
  [key: string]: unknown;
}

interface SurveyPageLike {
  name?: string;
  title?: string;
  elements?: SurveyElementLike[];
  [key: string]: unknown;
}

export interface RouteQuestionInventory {
  readonly quickQuestionNames: readonly string[];
  readonly quickQuestionCount: number;
  readonly detailedQuestionCount: number;
  readonly supplementalQuestionCount: number;
  readonly hasDetailedQuestions: boolean;
}

export interface ConfirmationNeededItem {
  readonly item: ChecklistItem;
  readonly missingFields: readonly string[];
}

export interface RouteSourceReviewSummary {
  readonly totalSources: number;
  readonly reviewPendingCount: number;
  readonly storedCount: number;
}

export interface ProgressiveRecommendationsResult {
  readonly applicableItems: ChecklistItem[];
  readonly needsConfirmation: readonly ConfirmationNeededItem[];
  readonly nonApplicableItems: readonly ChecklistItem[];
  readonly sourceReview: RouteSourceReviewSummary;
}

function getAllQuestionElements(questions: Record<string, unknown>): SurveyElementLike[] {
  const pages = Array.isArray(questions.pages) ? (questions.pages as SurveyPageLike[]) : [];
  const elements: SurveyElementLike[] = [];
  for (const page of pages) {
    if (!Array.isArray(page.elements)) continue;
    for (const el of page.elements) {
      if (el && typeof el === 'object' && el.type !== 'html' && typeof el.name === 'string') {
        elements.push(el);
      }
    }
  }
  return elements;
}

function getSupplementalElementsForRoute(
  routePack: RoutePack,
  locale: 'zh-CN' | 'en' = 'zh-CN'
): SurveyElementLike[] {
  const baseNames = new Set(getAllQuestionElements(routePack.questions).map((el) => el.name as string));
  // Routes with >5 base questions already have full multi-page detailed questionnaires.
  if (baseNames.size > 5) return [];

  const isEn = locale === 'en';
  const elements: SurveyElementLike[] = [];

  if (
    !baseNames.has('documents.hasNonEnglishDocuments') &&
    !baseNames.has('document.hasNonEnglishDocuments')
  ) {
    elements.push({
      type: 'radiogroup',
      name: 'prep.hasNonEnglishMaterials',
      title: isEn
        ? 'Do your supporting materials include originals not in English or the destination official language?'
        : '你的申请材料中是否包含非英文（或非目的国官方语言）原件？',
      description: isEn
        ? 'Used only to add a translation-preparation check citing official guidance; does not assume specific translator rules.'
        : '仅用于提醒核对官方对译文与认证的要求，不替代官方具体翻译规则。',
      choices: [
        { value: 'yes', text: isEn ? 'Yes, includes non-English / non-official-language documents' : '是，包含非英文/非官方语言材料' },
        { value: 'no', text: isEn ? 'No, all documents are already in the accepted official language' : '否，全部为英文或目的国官方语言原件' },
        { value: 'unknown', text: isEn ? 'Not sure yet' : '暂不确定' }
      ]
    });
  }

  elements.push({
    type: 'radiogroup',
    name: 'prep.hasPassportValidityCheck',
    title: isEn
      ? 'Have you checked your passport validity period and blank pages?'
      : '你是否已核对护照有效期及可用空白页？',
    description: isEn
      ? 'Helps flag passport renewal checks early before booking biometrics or submitting forms.'
      : '用于在预约录指纹或递交前尽早排查护照换发或空白页不足风险。',
    choices: [
      { value: 'confirmed_ready', text: isEn ? 'Checked and valid' : '已核对，护照有效且空白页充足' },
      { value: 'need_renewal_or_check', text: isEn ? 'Near expiry / low blank pages / need to check' : '有效期较短、空白页较少或需进一步核对' },
      { value: 'unknown', text: isEn ? 'Not checked yet' : '暂未核对' }
    ]
  });

  elements.push({
    type: 'radiogroup',
    name: 'prep.hasPriorRefusalOrComplexHistory',
    title: isEn
      ? 'Do you have any prior visa refusals, overstays, or travel history requiring disclosure checks?'
      : '你是否有过拒签记录、逾期停留或需要额外核对披露要求的出入境经历？',
    description: isEn
      ? 'Product-organisation reminder only; does not assess eligibility or advise what must be disclosed.'
      : '仅用于提醒提前整理历史文书与核对官方表格披露要求，不作任何资格或披露判断。',
    choices: [
      { value: 'no', text: isEn ? 'No prior refusals or complex travel history' : '无相关记录' },
      { value: 'yes_or_unsure', text: isEn ? 'Yes, or need to verify official disclosure questions' : '有相关记录，或需对照官方表格进一步核对' }
    ]
  });

  return elements;
}

export function getEffectiveRouteItemsAndRules(
  routePack: RoutePack,
  locale: 'zh-CN' | 'en' = 'zh-CN'
): {
  readonly items: ChecklistItem[];
  readonly rules: ChecklistRule[];
} {
  const supplemental = getSupplementalElementsForRoute(routePack, locale);
  if (supplemental.length === 0) {
    return {
      items: [...routePack.items],
      rules: [...routePack.rules]
    };
  }

  const sourceIds = routePack.sources.slice(0, 2).map((s) => s.id);
  const extraItems: ChecklistItem[] = [];
  const extraRules: ChecklistRule[] = [];
  const names = new Set(supplemental.map((el) => el.name as string));

  if (names.has('prep.hasNonEnglishMaterials')) {
    extraItems.push({
      id: 'prep.guidance.translationCheck',
      category: '材料组织与译文核对',
      title: '核对非英文/非官方语言材料的翻译与认证要求',
      requirementType: 'product_organisation_guidance',
      evidenceLayer: 'product_guidance',
      why: '你已标注材料包含非英文或非目的国官方语言原件；不同签证机关对译文格式、翻译资质或公证要求不同，需对照官方说明逐项确认。',
      steps: [
        '逐份列出所有中文或其他非官方语言证明文件（如在职证明、银行流水、亲属关系或学历文件）。',
        '对照本路线列出的官方来源原文，确认是否要求持牌/认可机构译文或附带声明。'
      ],
      sourceIds
    });
    extraRules.push({
      id: 'prep.rule.translationCheck',
      when: {
        any: [
          { field: 'prep.hasNonEnglishMaterials', operator: 'equals', value: 'yes' },
          { field: 'prep.hasNonEnglishMaterials', operator: 'equals', value: 'unknown' }
        ]
      },
      addChecklistItems: ['prep.guidance.translationCheck']
    });
  }

  if (names.has('prep.hasPassportValidityCheck')) {
    extraItems.push({
      id: 'prep.guidance.passportCheck',
      category: '基础身份与证件核对',
      title: '核对护照有效期、空白页及换发计划',
      requirementType: 'product_organisation_guidance',
      evidenceLayer: 'product_guidance',
      why: '护照有效期不足或空白页不够可能影响递交或贴签安排；请先对照官方当前护照要求核对。',
      steps: [
        '检查护照到期日与预计出行/停留结束日期之间的剩余有效期。',
        '如需换发新护照，确认新旧护照关联及预约时间顺序。'
      ],
      sourceIds
    });
    extraRules.push({
      id: 'prep.rule.passportCheck',
      when: {
        any: [
          { field: 'prep.hasPassportValidityCheck', operator: 'equals', value: 'need_renewal_or_check' },
          { field: 'prep.hasPassportValidityCheck', operator: 'equals', value: 'unknown' }
        ]
      },
      addChecklistItems: ['prep.guidance.passportCheck']
    });
  }

  if (names.has('prep.hasPriorRefusalOrComplexHistory')) {
    extraItems.push({
      id: 'prep.guidance.historyDisclosureCheck',
      category: '背景与历史记录核对',
      title: '整理历史拒签/出入境文书并核对官方披露问题',
      requirementType: 'product_organisation_guidance',
      evidenceLayer: 'product_guidance',
      why: '存在历史拒签或复杂出入境记录时，在线申请表通常会要求如实说明时间、国家及文书编号。',
      steps: [
        '收集过往拒签信、撤签记录或相关出入境日期记录以备核对。',
        '填写官方申请表时逐字核对背景声明问题；如有疑问请咨询持牌专业人士。'
      ],
      sourceIds
    });
    extraRules.push({
      id: 'prep.rule.historyDisclosureCheck',
      when: {
        field: 'prep.hasPriorRefusalOrComplexHistory',
        operator: 'equals',
        value: 'yes_or_unsure'
      },
      addChecklistItems: ['prep.guidance.historyDisclosureCheck']
    });
  }

  return {
    items: [...routePack.items, ...extraItems],
    rules: [...routePack.rules, ...extraRules]
  };
}

export function getRouteQuestionInventory(routePack: RoutePack): RouteQuestionInventory {
  const allElements = getAllQuestionElements(routePack.questions);
  const allNames = allElements.map((el) => el.name as string);
  const configured = QUICK_QUESTION_NAMES[routePack.id];
  const quickNames = configured
    ? configured.filter((name) => allNames.includes(name))
    : allNames.slice(0, Math.min(5, allNames.length));
  const supplementalCount = getSupplementalElementsForRoute(routePack).length;
  const detailedCount = allNames.length + supplementalCount;

  return {
    quickQuestionNames: quickNames,
    quickQuestionCount: quickNames.length,
    detailedQuestionCount: detailedCount,
    supplementalQuestionCount: supplementalCount,
    hasDetailedQuestions: detailedCount > quickNames.length
  };
}

function readAnswerPath(answers: Record<string, unknown>, path: string): unknown {
  let current: unknown = answers;
  for (const key of path.split('.')) {
    if (!current || typeof current !== 'object' || !Object.prototype.hasOwnProperty.call(current, key)) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

/**
 * Evaluates simple SurveyJS visibleIf expressions (e.g. "{field} = 'val'",
 * "{field} != 'val'", "{field} notempty", joined by "and"/"or") against
 * existing answers so conditional questions are never blindly shown when
 * parent context is missing or false.
 */
export function evaluateVisibleIfAgainstAnswers(
  visibleIf: string,
  answers: Record<string, unknown> | null
): boolean | 'unknown' {
  if (!answers) return 'unknown';

  const evalAtom = (atom: string): boolean | 'unknown' => {
    const trimmed = atom.trim();
    const notEmptyMatch = /^\{([^}]+)\}\s+notempty$/i.exec(trimmed);
    if (notEmptyMatch) {
      const val = readAnswerPath(answers, notEmptyMatch[1]);
      if (val === undefined) return 'unknown';
      return val !== null && val !== '';
    }
    const cmpMatch = /^\{([^}]+)\}\s*(=|!=)\s*'([^']*)'$/.exec(trimmed);
    if (cmpMatch) {
      const [, field, op, expected] = cmpMatch;
      const val = readAnswerPath(answers, field);
      if (val === undefined) return 'unknown';
      return op === '=' ? String(val) === expected : String(val) !== expected;
    }
    return 'unknown';
  };

  const orParts = visibleIf.split(/\s+or\s+/i);
  let anyUnknown = false;
  for (const orPart of orParts) {
    const andParts = orPart.split(/\s+and\s+/i);
    let andFailed = false;
    let andUnknown = false;
    for (const part of andParts) {
      const res = evalAtom(part);
      if (res === false) {
        andFailed = true;
        break;
      }
      if (res === 'unknown') {
        andUnknown = true;
      }
    }
    if (!andFailed && !andUnknown) return true;
    if (!andFailed && andUnknown) anyUnknown = true;
  }
  return anyUnknown ? 'unknown' : false;
}

export function buildQuickQuestionsSchema(
  routePack: RoutePack,
  locale: 'zh-CN' | 'en' = 'zh-CN',
  answers: Record<string, unknown> | null = null
): Record<string, unknown> {
  const inventory = getRouteQuestionInventory(routePack);
  const quickSet = new Set(inventory.quickQuestionNames);
  const allElements = getAllQuestionElements(routePack.questions);

  const selectedElements: SurveyElementLike[] = [];
  for (const name of inventory.quickQuestionNames) {
    const el = allElements.find((candidate) => candidate.name === name);
    if (!el) continue;

    if (typeof el.visibleIf === 'string') {
      const referenced = [...el.visibleIf.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]);
      if (referenced.some((field) => !quickSet.has(field))) {
        // Evaluate against existing answers; defer to detailed mode unless confirmed true.
        if (evaluateVisibleIfAgainstAnswers(el.visibleIf, answers) !== true) {
          continue;
        }
        const { visibleIf: _satisfied, ...rest } = el;
        selectedElements.push(rest);
        continue;
      }
    }
    selectedElements.push(el);
  }

  return {
    ...routePack.questions,
    pages: [
      {
        name: 'quick-preparation',
        title: locale === 'en' ? 'Quick Preparation Core Questions' : '快速准备核心问题',
        elements: selectedElements
      }
    ]
  };
}

export function buildDetailedQuestionsSchema(
  routePack: RoutePack,
  locale: 'zh-CN' | 'en' = 'zh-CN'
): Record<string, unknown> {
  const supplemental = getSupplementalElementsForRoute(routePack, locale);
  if (supplemental.length === 0) {
    return routePack.questions;
  }

  const basePages = Array.isArray(routePack.questions.pages)
    ? (routePack.questions.pages as SurveyPageLike[])
    : [];

  return {
    ...routePack.questions,
    pages: [
      ...basePages,
      {
        name: 'supplemental-preparation',
        title: locale === 'en' ? 'Supplemental Preparation Checks' : '材料准备补充核对',
        elements: supplemental
      }
    ]
  };
}

function flattenKeys(record: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [key, value] of Object.entries(record)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      keys.push(...flattenKeys(value as Record<string, unknown>, full));
    } else if (value !== undefined && value !== null && value !== '') {
      keys.push(full);
    }
  }
  return keys;
}

function isMaterialProfileIncompleteForAnswers(
  routePack: RoutePack,
  answers: Record<string, unknown> | null
): boolean {
  if (!answers) return false;
  const effects = routePack.evaluateEffects(answers);
  const derived = effects.answersForChecklist._effects;
  return Boolean(
    derived &&
    typeof derived === 'object' &&
    !Array.isArray(derived) &&
    (derived as Record<string, unknown>).materialProfileIncomplete === true
  );
}

export function detectInitialPreparationMode(
  routePack: RoutePack,
  answers: Record<string, unknown> | null,
  savedPageName: string | null,
  explicitSavedMode: PreparationMode | null = null,
  surveyCompleted = false
): PreparationMode {
  const inventory = getRouteQuestionInventory(routePack);
  if (!inventory.hasDetailedQuestions) return 'quick';

  if (explicitSavedMode === 'quick' || explicitSavedMode === 'detailed') {
    return explicitSavedMode;
  }

  // Incomplete legacy/detailed applications without an explicit quick-mode marker
  // must resume in detailed mode to finish required material-background fields.
  if (surveyCompleted && isMaterialProfileIncompleteForAnswers(routePack, answers)) {
    return 'detailed';
  }

  if (savedPageName && savedPageName !== 'quick-preparation') {
    const detailedPages = Array.isArray(buildDetailedQuestionsSchema(routePack).pages)
      ? (buildDetailedQuestionsSchema(routePack).pages as SurveyPageLike[])
      : [];
    if (detailedPages.some((p) => p.name === savedPageName)) {
      return 'detailed';
    }
  }

  if (answers && Object.keys(answers).length > 0) {
    const quickSet = new Set(inventory.quickQuestionNames);
    const answeredKeys = flattenKeys(answers);
    if (answeredKeys.some((key) => !quickSet.has(key))) {
      return 'detailed';
    }
  }

  return 'quick';
}

function extractRuleFields(expression: RuleExpression): string[] {
  if ('field' in expression) {
    return expression.field.startsWith('_effects.') ? [] : [expression.field];
  }
  if ('all' in expression) {
    return expression.all.flatMap(extractRuleFields);
  }
  if ('any' in expression) {
    return expression.any.flatMap(extractRuleFields);
  }
  if ('not' in expression) {
    return extractRuleFields(expression.not);
  }
  return [];
}

function summarizeRouteSources(routePack: RoutePack): RouteSourceReviewSummary {
  let reviewPendingCount = 0;
  let storedCount = 0;
  for (const source of routePack.sources) {
    const result = getSourceReviewState(source, routePack.sourceReviewPolicy);
    if (result.state === 'needs_review') {
      reviewPendingCount++;
    } else {
      storedCount++;
    }
  }
  return {
    totalSources: routePack.sources.length,
    reviewPendingCount,
    storedCount
  };
}

/**
 * Evaluates applicable, needs-confirmation, and non-applicable materials using
 * the single shared rule engine. Missing answers evaluate to 'unknown' and are
 * never silently treated as non-applicable.
 */
export function evaluateProgressiveRecommendations(
  answers: Record<string, unknown>,
  routePack: RoutePack,
  locale: 'zh-CN' | 'en' = 'zh-CN'
): ProgressiveRecommendationsResult {
  const { answersForChecklist } = routePack.evaluateEffects(answers);
  const { items: effectiveItems, rules: effectiveRules } = getEffectiveRouteItemsAndRules(routePack, locale);
  const applicableItems = generateChecklist(
    answersForChecklist,
    effectiveItems,
    effectiveRules
  );
  const applicableIds = new Set(applicableItems.map((item) => item.id));
  const itemsById = new Map(effectiveItems.map((item) => [item.id, item]));

  const unknownFieldsByItem = new Map<string, Set<string>>();
  const conditionalItemIds = new Set<string>();

  for (const rule of effectiveRules) {
    for (const itemId of rule.addChecklistItems) {
      conditionalItemIds.add(itemId);
    }
    if (evaluateRuleExpression(rule.when, answersForChecklist) === 'unknown') {
      const fields = extractRuleFields(rule.when);
      for (const itemId of rule.addChecklistItems) {
        if (applicableIds.has(itemId)) continue;
        let fieldSet = unknownFieldsByItem.get(itemId);
        if (!fieldSet) {
          fieldSet = new Set<string>();
          unknownFieldsByItem.set(itemId, fieldSet);
        }
        for (const f of fields) fieldSet.add(f);
      }
    }
  }

  const needsConfirmation: ConfirmationNeededItem[] = [];
  for (const [itemId, fieldSet] of unknownFieldsByItem.entries()) {
    const item = itemsById.get(itemId);
    if (item) {
      needsConfirmation.push({ item, missingFields: [...fieldSet] });
    }
  }

  const needsConfirmationIds = new Set(needsConfirmation.map((entry) => entry.item.id));
  const nonApplicableItems = effectiveItems.filter(
    (item) =>
      !item.defaultIncluded &&
      conditionalItemIds.has(item.id) &&
      !applicableIds.has(item.id) &&
      !needsConfirmationIds.has(item.id)
  );

  return {
    applicableItems,
    needsConfirmation,
    nonApplicableItems,
    sourceReview: summarizeRouteSources(routePack)
  };
}
