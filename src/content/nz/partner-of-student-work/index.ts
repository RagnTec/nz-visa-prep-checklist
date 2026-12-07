import type { RoutePack } from '../../../domain/route';
import type { ChecklistItem, ChecklistRule, OfficialSource } from '../../../domain/types';
import { createSimpleQuestionEffects } from '../../shared/simpleQuestionEffects';
import questionsJson from './questions.zh-CN.json';
import checklistItemsJson from './checklist-items.zh-CN.json';
import rulesJson from './rules.json';
import sourcesJson from './sources.json';

export const NZ_PARTNER_OF_STUDENT_WORK_ROUTE_ID = 'nz-partner-of-student-work';

const { immediateQuestionEffectFields, evaluateQuestionEffects } = createSimpleQuestionEffects({
  outOfScopeMessage: '当前仅支持以新西兰学生签证支持关系申请配偶工作签证的独立准备，请核对适用范围。',
  immediateFields: ['scope.isInScope', 'supportingPartner.visaStatus', 'relationship.livingTogetherEvidence']
});

export const nzPartnerOfStudentWorkRoutePack: RoutePack = {
  id: NZ_PARTNER_OF_STUDENT_WORK_ROUTE_ID,
  jurisdiction: 'nz',
  routeCategory: 'work',
  title: '新西兰学生配偶工作签证材料准备清单',
  eyebrow: 'Partner of a Student Work Visa',
  description: '适用于新西兰学生签证持有人（或同步申请人的）配偶独立准备配偶工作签证材料。仅保存在当前浏览器。',
  descriptionEn: 'For partners of qualifying New Zealand student visa holders or applicants preparing an independent Partner of a Student Work Visa checklist.',
  authorityName: 'Immigration New Zealand（INZ）',
  disclaimerFooter: '本工具不推断伴侣关系有效性或支持方学签是否必然满足担保条件，亦不替代 INZ 官方指引。',
  questions: questionsJson as Record<string, unknown>,
  items: checklistItemsJson as ChecklistItem[],
  rules: rulesJson as ChecklistRule[],
  sources: sourcesJson as OfficialSource[],
  evaluateEffects: evaluateQuestionEffects,
  immediateEffectFields: immediateQuestionEffectFields,
  defaultExportFileName: 'nz-partner-of-student-work-checklist.json',
  maturity: {
    basicOverviewStatus: 'available',
    guideStatus: 'planned',
    preparationStatus: 'available',
    contentReviewStatus: 'unreviewed',
    publicationStatus: 'approved'
  },
  applicationContext: {
    applicationLocation: 'outside_or_inside_nz_check_eligibility',
    submissionChannel: 'inz_online_portal',
    issuanceFormat: 'evisa'
  }
};
