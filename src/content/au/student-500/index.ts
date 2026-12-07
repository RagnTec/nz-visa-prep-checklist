import type { RoutePack } from '../../../domain/route';
import type { ChecklistItem, ChecklistRule, OfficialSource } from '../../../domain/types';
import { createSimpleQuestionEffects } from '../../shared/simpleQuestionEffects';
import questionsJson from './questions.zh-CN.json';
import checklistItemsJson from './checklist-items.zh-CN.json';
import rulesJson from './rules.json';
import sourcesJson from './sources.json';

export const AU_STUDENT_500_ROUTE_ID = 'au-student-500';

const { immediateQuestionEffectFields, evaluateQuestionEffects } = createSimpleQuestionEffects({
  outOfScopeMessage: '当前仅支持澳大利亚境外成年高等教育 Subclass 500 申请人，请核对适用范围。',
  immediateFields: ['scope.isInScope', 'au.checkedEvidentiaryTool']
});

export const auStudent500RoutePack: RoutePack = {
  id: AU_STUDENT_500_ROUTE_ID,
  jurisdiction: 'au',
  routeCategory: 'study',
  title: '澳大利亚学生签证（500类）材料准备清单',
  eyebrow: 'Student visa (subclass 500)',
  description: '适用于在澳大利亚境外准备 Subclass 500 高等教育申请的成年申请人。仅保存在当前浏览器。',
  descriptionEn: 'For adult overseas higher-education applicants preparing an Australian Student visa (subclass 500) application.',
  authorityName: 'Department of Home Affairs（澳大利亚内政事务部）',
  disclaimerFooter: '本工具区分通用材料准备与基于院校/国籍的官方 Document Checklist Tool 要求，不推断统一语言、资金或体检规则。',
  questions: questionsJson as Record<string, unknown>,
  items: checklistItemsJson as ChecklistItem[],
  rules: rulesJson as ChecklistRule[],
  sources: sourcesJson as OfficialSource[],
  evaluateEffects: evaluateQuestionEffects,
  immediateEffectFields: immediateQuestionEffectFields,
  defaultExportFileName: 'au-student-500-checklist.json',
  maturity: {
    basicOverviewStatus: 'available',
    guideStatus: 'planned',
    preparationStatus: 'available',
    contentReviewStatus: 'unreviewed',
    publicationStatus: 'approved'
  },
  applicationContext: {
    applicationLocation: 'outside_australia',
    submissionChannel: 'immiaccount_online',
    issuanceFormat: 'electronic_visa_grant'
  }
};
