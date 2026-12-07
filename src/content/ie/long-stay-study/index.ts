import type { RoutePack } from '../../../domain/route';
import type { ChecklistItem, ChecklistRule, OfficialSource } from '../../../domain/types';
import { createSimpleQuestionEffects } from '../../shared/simpleQuestionEffects';
import questionsJson from './questions.zh-CN.json';
import checklistItemsJson from './checklist-items.zh-CN.json';
import rulesJson from './rules.json';
import sourcesJson from './sources.json';

export const IE_LONG_STAY_STUDY_ROUTE_ID = 'ie-long-stay-study';

const { immediateQuestionEffectFields, evaluateQuestionEffects } = createSimpleQuestionEffects({
  outOfScopeMessage: '当前仅支持需提前办理爱尔兰长期学习（D 类）签证的成年高等教育申请人，请核对适用范围。',
  immediateFields: ['scope.isInScope', 'ie.studyFundingSource']
});

export const ieLongStayStudyRoutePack: RoutePack = {
  id: IE_LONG_STAY_STUDY_ROUTE_ID,
  jurisdiction: 'ie',
  routeCategory: 'study',
  title: '爱尔兰长期学习签证材料准备清单',
  eyebrow: 'Long Stay Study Visa (D)',
  description: '适用于需提前办理爱尔兰长期高等教育学习签证的成年申请人（含待核验官方细则提醒）。仅保存在当前浏览器。',
  descriptionEn: 'For adult visa-required higher-education applicants preparing an Ireland Long-Stay Study (D) visa application (includes explicit official-source review reminders).',
  authorityName: 'Irish Immigration Service Delivery (ISD)',
  disclaimerFooter: '爱尔兰签证独立于英国与申根体系。本路线部分资金门槛与保险细则尚待政策核验，请以 ISD 最新官方页面为准。',
  questions: questionsJson as Record<string, unknown>,
  items: checklistItemsJson as ChecklistItem[],
  rules: rulesJson as ChecklistRule[],
  sources: sourcesJson as OfficialSource[],
  evaluateEffects: evaluateQuestionEffects,
  immediateEffectFields: immediateQuestionEffectFields,
  defaultExportFileName: 'ie-long-stay-study-checklist.json',
  maturity: {
    basicOverviewStatus: 'available',
    guideStatus: 'planned',
    preparationStatus: 'available',
    contentReviewStatus: 'unreviewed',
    publicationStatus: 'approved'
  },
  applicationContext: {
    applicationLocation: 'outside_ireland',
    submissionChannel: 'avats_online_and_designated_office',
    issuanceFormat: 'irish_long_stay_d_visa'
  }
};
