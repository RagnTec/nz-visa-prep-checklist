import type { RoutePack } from '../../../domain/route';
import type { ChecklistItem, ChecklistRule, OfficialSource } from '../../../domain/types';
import { createSimpleQuestionEffects } from '../../shared/simpleQuestionEffects';
import questionsJson from './questions.zh-CN.json';
import checklistItemsJson from './checklist-items.zh-CN.json';
import rulesJson from './rules.json';
import sourcesJson from './sources.json';

export const CA_PGWP_ROUTE_ID = 'ca-post-graduation-work-permit';

const { immediateQuestionEffectFields, evaluateQuestionEffects } = createSimpleQuestionEffects({
  outOfScopeMessage: '当前仅支持加拿大境内首次申请 PGWP 的毕业生，请核对适用范围。',
  immediateFields: ['scope.isInScope', 'pgwp.policyRuleCheck']
});

export const caPgwpRoutePack: RoutePack = {
  id: CA_PGWP_ROUTE_ID,
  jurisdiction: 'ca',
  routeCategory: 'work',
  title: '加拿大毕业后工作许可（PGWP）材料准备清单',
  eyebrow: 'Post-Graduation Work Permit (PGWP)',
  description: '适用于在加拿大境内首次申请 PGWP 的毕业生。区分院校、课程、完成证明、语言与专业领域及适用日期。仅保存在当前浏览器。',
  descriptionEn: 'For first-time Post-Graduation Work Permit (PGWP) applicants inside Canada, separating institution, completion, language, field-of-study, and applicable date rules.',
  authorityName: 'Immigration, Refugees and Citizenship Canada（IRCC）',
  disclaimerFooter: '本工具不计算通用 PGWP 资格分，不评估院校或课程是否符合豁免条件。请以 IRCC 最新官方指引为准。',
  questions: questionsJson as Record<string, unknown>,
  items: checklistItemsJson as ChecklistItem[],
  rules: rulesJson as ChecklistRule[],
  sources: sourcesJson as OfficialSource[],
  evaluateEffects: evaluateQuestionEffects,
  immediateEffectFields: immediateQuestionEffectFields,
  defaultExportFileName: 'ca-pgwp-checklist.json',
  maturity: {
    basicOverviewStatus: 'available',
    guideStatus: 'planned',
    preparationStatus: 'available',
    contentReviewStatus: 'unreviewed',
    publicationStatus: 'approved'
  },
  applicationContext: {
    applicationLocation: 'inside_canada',
    submissionChannel: 'ircc_online_account',
    issuanceFormat: 'open_work_permit'
  }
};
