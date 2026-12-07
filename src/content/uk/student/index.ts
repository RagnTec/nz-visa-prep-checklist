import type { RoutePack } from '../../../domain/route';
import type { ChecklistItem, ChecklistRule, OfficialSource } from '../../../domain/types';
import { createSimpleQuestionEffects } from '../../shared/simpleQuestionEffects';
import questionsJson from './questions.zh-CN.json';
import checklistItemsJson from './checklist-items.zh-CN.json';
import rulesJson from './rules.json';
import sourcesJson from './sources.json';

export const UK_STUDENT_ROUTE_ID = 'uk-student';

const { immediateQuestionEffectFields, evaluateQuestionEffects } = createSimpleQuestionEffects({
  outOfScopeMessage: '当前仅支持英国境外持 CAS 的成年高等教育申请人，请核对适用范围。',
  immediateFields: ['scope.isInScope', 'study.requiresAtasOrTb', 'funding.differentialEvidence']
});

export const ukStudentRoutePack: RoutePack = {
  id: UK_STUDENT_ROUTE_ID,
  jurisdiction: 'uk',
  routeCategory: 'study',
  title: '英国学生签证材料准备清单',
  eyebrow: 'Student Visa',
  description: '适用于在英国境外持认可担保院校 CAS 申请英国高等教育 Student 签证的成年申请人。仅保存在当前浏览器。',
  descriptionEn: 'For adult overseas higher-education applicants holding a CAS from a licensed UK Student sponsor.',
  authorityName: 'UK Visas and Immigration (UKVI)',
  disclaimerFooter: '本工具不评估签证资格或豁免资格，差异化材料安排不免除实质资金与资格核验义务。请以 GOV.UK 及 Appendix Student 为准。',
  questions: questionsJson as Record<string, unknown>,
  items: checklistItemsJson as ChecklistItem[],
  rules: rulesJson as ChecklistRule[],
  sources: sourcesJson as OfficialSource[],
  evaluateEffects: evaluateQuestionEffects,
  immediateEffectFields: immediateQuestionEffectFields,
  defaultExportFileName: 'uk-student-visa-checklist.json',
  maturity: {
    basicOverviewStatus: 'available',
    guideStatus: 'planned',
    preparationStatus: 'available',
    contentReviewStatus: 'unreviewed',
    publicationStatus: 'approved'
  },
  applicationContext: {
    applicationLocation: 'outside_uk',
    submissionChannel: 'govuk_online_and_vac_biometrics',
    issuanceFormat: 'evisa_or_vignette'
  }
};
