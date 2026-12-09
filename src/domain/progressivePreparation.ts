import {
  evaluateRuleExpression,
  generateChecklist
} from './checklist';
import type { RoutePack } from './route';
import { getSourceReviewState, type SourceReviewResult, type SourceReviewState } from './sourceReview';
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
    'scope.applicationResidence'
  ],
  'nz-post-study-work': [
    'scope.confirmedPostStudyWork',
    'study.qualificationPathway',
    'timing.applicationWindowStatus',
    'history.previousPostStudyWorkVisa'
  ],
  'au-visitor': [
    'scope.confirmedTouristPurpose',
    'scope.confirmedVisaPathway',
    'scope.confirmedOffshoreApplication',
    'applicant.isEmployed'
  ]
};

export type RoutePreparationDepth =
  | 'established_route_questionnaire'
  | 'compact_with_supplemental';

/**
 * Authoritative preparation-depth classification for the 7 established
 * route-specific questionnaires so supplemental checks are only added
 * to the 14 compact routes regardless of raw question count.
 */
export const ESTABLISHED_ROUTE_QUESTIONNAIRE_IDS: ReadonlySet<string> = new Set(
  Object.keys(QUICK_QUESTION_NAMES)
);

export function getRoutePreparationDepth(routePack: RoutePack): RoutePreparationDepth {
  if (ESTABLISHED_ROUTE_QUESTIONNAIRE_IDS.has(routePack.id)) {
    return 'established_route_questionnaire';
  }
  const baseCount = getAllQuestionElements(routePack.questions).length;
  return baseCount > 5 ? 'established_route_questionnaire' : 'compact_with_supplemental';
}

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
  if (getRoutePreparationDepth(routePack) === 'established_route_questionnaire') {
    return [];
  }
  const baseNames = new Set(getAllQuestionElements(routePack.questions).map((el) => el.name as string));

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

  if (routePack.id === 'nz-dependent-child-student') {
    elements.push({
      type: 'radiogroup',
      name: 'prep.studyOfferAndFundingStatus',
      title: isEn
        ? 'Are the child’s school offer/enrolment, supporting parent visa reference, and custody/consent records ready?'
        : '未成年子女的学校录取/就读文件、支持方父母签证信息及监护/同意文件是否已开始整理？',
      description: isEn
        ? 'Dependent-child study preparation check citing official INZ sources; does not infer custody or parent support eligibility.'
        : '仅用于受抚养子女学签材料整理提醒并关联 INZ 官方来源，不推断监护权或父母支持资格。',
      choices: [
        { value: 'ready', text: isEn ? 'School offer and parental/custody records are ready to check' : '学校录取与父母支持/监护文件已基本备妥' },
        { value: 'pending_or_unsure', text: isEn ? 'Still waiting on school, parent visa, or custody/consent records' : '仍在等待学校、父母签证或监护/同意文件' }
      ]
    });
  } else if (routePack.id === 'us-f1-student') {
    elements.push({
      type: 'radiogroup',
      name: 'prep.studyOfferAndFundingStatus',
      title: isEn
        ? 'Have you organized your financial support documents and SEVIS/DS-160 fee preparation alongside Form I-20?'
        : '除 Form I-20 外，你的资金支持证明及 SEVIS/DS-160 费用准备是否已开始整理？',
      description: isEn
        ? 'Product-organisation reminder citing official US DOS/ICE sources; avoids duplicating I-20 status already asked.'
        : '结合已询问的 I-20 状态，仅用于提醒核对资金支持与费用准备并关联官方来源。',
      choices: [
        { value: 'ready', text: isEn ? 'Financial support and fee records are ready to check' : '资金支持与费用准备材料已基本备妥' },
        { value: 'pending_or_unsure', text: isEn ? 'Still gathering financial support or fee records' : '仍在整理资金证明或待核对费用安排' }
      ]
    });
  } else if (routePack.routeCategory === 'study') {
    elements.push({
      type: 'radiogroup',
      name: 'prep.studyOfferAndFundingStatus',
      title: isEn
        ? 'Are your admission offer/CAS/CoE and tuition/funding documents ready to organize?'
        : '你的院校录取文件（如 Offer/CAS/CoE）与学费/资金证明是否已开始整理？',
      description: isEn
        ? 'Adds a study-material readiness reminder citing this route’s official sources without assuming financial thresholds.'
        : '仅用于补充学习类材料整理提醒并关联本路线官方来源，不推断具体资金门槛。',
      choices: [
        { value: 'ready', text: isEn ? 'Admission and funding records are ready to check' : '核心录取与资金文件已基本备妥' },
        { value: 'pending_or_unsure', text: isEn ? 'Still waiting on offer/funding records or unsure' : '仍在等待文件或需进一步核对要求' }
      ]
    });
  } else if (routePack.routeCategory === 'visit') {
    elements.push({
      type: 'radiogroup',
      name: 'prep.travelItineraryAndTiesCheck',
      title: isEn
        ? 'Have you started organizing your itinerary, accommodation plan, and home-ties supporting records?'
        : '你是否已开始整理行程计划、住宿安排及原居地约束力证明（如在职/在读/资产）？',
      description: isEn
        ? 'Product-organisation reminder for visitor preparation; does not imply mandatory document rules.'
        : '仅用于访问类申请材料整理提醒，不代表强制性文件规定。',
      choices: [
        { value: 'started', text: isEn ? 'Started organizing itinerary and supporting records' : '已开始整理行程与支持性文件' },
        { value: 'not_yet_or_unsure', text: isEn ? 'Not started yet or need a structured check' : '尚未开始或需对照官方清单核对' }
      ]
    });
  } else if (routePack.id === 'ca-employer-specific-work-permit') {
    elements.push({
      type: 'radiogroup',
      name: 'prep.workSupportingEvidenceCheck',
      title: isEn
        ? 'Have you verified your employer job offer, LMIA or Employer Portal offer number, and employment reference records?'
        : '你是否已核对加拿大雇主工作聘约、LMIA 批文或 Employer Portal 录用编号及过往工作证明？',
      description: isEn
        ? 'Employer-specific work permit readiness check citing IRCC sources; does not assess LMIA exemption.'
        : '仅用于雇主特定工签核心文件核对提醒并关联 IRCC 官方来源，不作豁免资格判断。',
      choices: [
        { value: 'verified', text: isEn ? 'Employer offer and LMIA/Portal records verified' : '雇主聘约与 LMIA/Portal 文件已核对' },
        { value: 'pending_or_unsure', text: isEn ? 'Still waiting on employer or reference records' : '仍在等待雇主文件或过往工作证明' }
      ]
    });
  } else if (routePack.id === 'ca-post-graduation-work-permit') {
    elements.push({
      type: 'radiogroup',
      name: 'prep.workSupportingEvidenceCheck',
      title: isEn
        ? 'Are your official completion letter, final transcript, and language/field-of-study supporting records ready?'
        : '你的正式毕业完成信、最终成绩单及语言/专业领域对应证明文件是否已开始整理？',
      description: isEn
        ? 'PGWP preparation reminder citing IRCC sources; does not calculate eligibility or deadlines.'
        : '仅用于 PGWP 毕业与语言材料整理提醒并关联 IRCC 官方来源，不推算资格或截止日期。',
      choices: [
        { value: 'verified', text: isEn ? 'Completion and language/program records verified' : '毕业完成与语言/专业材料已基本备妥' },
        { value: 'pending_or_unsure', text: isEn ? 'Still waiting on transcripts, completion letter, or language results' : '仍在等待成绩单、完成信或语言成绩' }
      ]
    });
  } else if (routePack.id === 'nz-partner-of-student-work') {
    elements.push({
      type: 'radiogroup',
      name: 'prep.workSupportingEvidenceCheck',
      title: isEn
        ? 'Are your supporting partner’s student visa/application details and living-together relationship evidence ready?'
        : '支持方配偶的学生签证/申请信息及双方共同居住与关系证明是否已开始整理？',
      description: isEn
        ? 'Partner work visa preparation check citing INZ sources; does not infer relationship sufficiency or partner eligibility.'
        : '仅用于学生配偶工签材料整理提醒并关联 INZ 官方来源，不推断关系充分性或支持方资格。',
      choices: [
        { value: 'verified', text: isEn ? 'Partner visa reference and relationship records ready' : '支持方签证信息与关系证明已基本备妥' },
        { value: 'pending_or_unsure', text: isEn ? 'Still gathering partner or living-together evidence' : '仍在整理支持方或共同居住证明' }
      ]
    });
  } else if (routePack.routeCategory === 'work') {
    elements.push({
      type: 'radiogroup',
      name: 'prep.workSupportingEvidenceCheck',
      title: isEn
        ? 'Have you verified the core employer, graduation, or partner supporting documents for this work route?'
        : '你是否已核对本工作类路线所需的雇主、毕业或配偶关系核心证明原件？',
      description: isEn
        ? 'Product-organisation reminder linked to this route’s official sources; does not assess work eligibility.'
        : '仅用于提醒核对核心支持文件并关联官方来源，不作工作资格判断。',
      choices: [
        { value: 'verified', text: isEn ? 'Core supporting records verified' : '已核对核心支持文件' },
        { value: 'pending_or_unsure', text: isEn ? 'Pending verification or still gathering' : '尚待核对或仍在收集' }
      ]
    });
  }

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

  if (names.has('prep.studyOfferAndFundingStatus')) {
    extraItems.push({
      id: 'prep.guidance.studyDocumentReadiness',
      category: '录取与学习资金整理',
      title: '核对院校录取凭证与学费/生活资金证明齐备度',
      requirementType: 'product_organisation_guidance',
      evidenceLayer: 'product_guidance',
      why: '你已标注录取或资金文件仍在等待或待核对；提前对照官方来源核对文件形式与时间要求可避免临期缺件。',
      steps: [
        '核对录取通知/CAS/CoE 上的课程起止日期、学费金额与个人护照信息一致。',
        '对照本路线列出的官方来源原文核对资金证明形式及存期要求。'
      ],
      sourceIds
    });
    extraRules.push({
      id: 'prep.rule.studyDocumentReadiness',
      when: {
        field: 'prep.studyOfferAndFundingStatus',
        operator: 'equals',
        value: 'pending_or_unsure'
      },
      addChecklistItems: ['prep.guidance.studyDocumentReadiness']
    });
  }

  if (names.has('prep.travelItineraryAndTiesCheck')) {
    extraItems.push({
      id: 'prep.guidance.visitItineraryAndTies',
      category: '行程与原居地约束力整理',
      title: '整理短期访问行程、住宿计划与原居地支持材料',
      requirementType: 'product_organisation_guidance',
      evidenceLayer: 'product_guidance',
      why: '提前梳理出入境行程、住宿安排以及在职/在读/资金支持材料有助于有序准备访问签证。',
      steps: [
        '整理大致往返行程计划与住宿预订或接待信息。',
        '对照本路线官方来源核对在职、在读或财务支持材料的推荐格式。'
      ],
      sourceIds
    });
    extraRules.push({
      id: 'prep.rule.visitItineraryAndTies',
      when: {
        field: 'prep.travelItineraryAndTiesCheck',
        operator: 'equals',
        value: 'not_yet_or_unsure'
      },
      addChecklistItems: ['prep.guidance.visitItineraryAndTies']
    });
  }

  if (names.has('prep.workSupportingEvidenceCheck')) {
    extraItems.push({
      id: 'prep.guidance.workEvidenceCheck',
      category: '工作/担保核心证明整理',
      title: '核对雇主、毕业或关系类核心证明原件与有效期',
      requirementType: 'product_organisation_guidance',
      evidenceLayer: 'product_guidance',
      why: '工作及配偶类路线高度依赖雇主聘约、毕业凭证或关系证明的完整性与时效性。',
      steps: [
        '对照本路线官方来源核对核心证明文件的签发方、日期及有效期。',
        '如仍有待签发或待补充的证明，提前确认签发周期并记录在准备清单中。'
      ],
      sourceIds
    });
    extraRules.push({
      id: 'prep.rule.workEvidenceCheck',
      when: {
        field: 'prep.workSupportingEvidenceCheck',
        operator: 'equals',
        value: 'pending_or_unsure'
      },
      addChecklistItems: ['prep.guidance.workEvidenceCheck']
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

export interface MaterialEvidenceSourceRef {
  readonly id: string;
  readonly title: string;
  readonly publisher: string;
  readonly url: string;
  readonly reviewState: SourceReviewState;
  readonly reviewReason: SourceReviewResult['reason'];
  readonly verifiedAt?: string;
}

export type MaterialApplicabilityBasis =
  | 'default_included'
  | 'single_rule'
  | 'multiple_rules'
  | 'unconfirmed_rules'
  | 'not_triggered';

export interface MaterialEvidenceTrace {
  readonly itemId: string;
  readonly category: string;
  readonly title: string;
  readonly applicability: 'applicable' | 'needs_confirmation' | 'non_applicable';
  readonly applicabilityBasis: MaterialApplicabilityBasis;
  readonly isProductGuidance: boolean;
  readonly missingSourceReference: boolean;
  readonly matchedRuleIds: readonly string[];
  readonly triggerFields: readonly string[];
  readonly officialSources: readonly MaterialEvidenceSourceRef[];
}

/**
 * Builds end-to-end traceability from applicant answers -> applicable rule ->
 * material recommendation -> official source & review state, keeping
 * product_guidance distinct from official requirements.
 */
export function buildProgressiveEvidenceTraces(
  answers: Record<string, unknown>,
  routePack: RoutePack,
  locale: 'zh-CN' | 'en' = 'zh-CN'
): readonly MaterialEvidenceTrace[] {
  const { answersForChecklist } = routePack.evaluateEffects(answers);
  const progressive = evaluateProgressiveRecommendations(answers, routePack, locale);
  const { items: effectiveItems, rules: effectiveRules } = getEffectiveRouteItemsAndRules(routePack, locale);
  const sourcesById = new Map(routePack.sources.map((s) => [s.id, s]));

  const applicabilityById = new Map<string, 'applicable' | 'needs_confirmation' | 'non_applicable'>();
  for (const item of progressive.applicableItems) applicabilityById.set(item.id, 'applicable');
  for (const entry of progressive.needsConfirmation) applicabilityById.set(entry.item.id, 'needs_confirmation');
  for (const item of progressive.nonApplicableItems) applicabilityById.set(item.id, 'non_applicable');

  return effectiveItems.map((item) => {
    const applicability = applicabilityById.get(item.id) ?? 'non_applicable';
    const candidateRules = effectiveRules.filter((r) => r.addChecklistItems.includes(item.id));
    // Reflect actual evaluated condition state rather than all static rules
    const evaluatedRules = candidateRules.filter((r) => {
      const evaluation = evaluateRuleExpression(r.when, answersForChecklist);
      if (applicability === 'applicable') return evaluation === true;
      if (applicability === 'needs_confirmation') return evaluation === 'unknown';
      return evaluation === false;
    });
    const triggerFields = Array.from(new Set(evaluatedRules.flatMap((r) => extractRuleFields(r.when))));
    const officialSources: MaterialEvidenceSourceRef[] = item.sourceIds
      .map((id) => sourcesById.get(id))
      .filter((src): src is NonNullable<typeof src> => Boolean(src))
      .map((src) => {
        const review = getSourceReviewState(src, routePack.sourceReviewPolicy);
        return {
          id: src.id,
          title: src.title,
          publisher: src.publisher,
          url: src.url,
          reviewState: review.state,
          reviewReason: review.reason,
          ...(src.verifiedAt ? { verifiedAt: src.verifiedAt } : {})
        };
      });

    const applicabilityBasis: MaterialApplicabilityBasis = item.defaultIncluded
      ? 'default_included'
      : applicability === 'applicable'
      ? evaluatedRules.length > 1
        ? 'multiple_rules'
        : 'single_rule'
      : applicability === 'needs_confirmation'
      ? 'unconfirmed_rules'
      : 'not_triggered';

    return {
      itemId: item.id,
      category: item.category,
      title: item.title,
      applicability,
      applicabilityBasis,
      isProductGuidance: item.evidenceLayer === 'product_guidance',
      missingSourceReference: item.evidenceLayer !== 'product_guidance' && officialSources.length === 0,
      matchedRuleIds: evaluatedRules.map((r) => r.id),
      triggerFields,
      officialSources
    };
  });
}
