import type { RoutePack } from '../../../domain/route';
import type { ChecklistItem, ChecklistRule, OfficialSource } from '../../../domain/types';
import { createSimpleQuestionEffects } from '../../shared/simpleQuestionEffects';
import questionsJson from './questions.zh-CN.json';
import checklistItemsJson from './checklist-items.zh-CN.json';
import rulesJson from './rules.json';
import sourcesJson from './sources.json';

export const UK_STANDARD_VISITOR_ROUTE_ID = 'uk-standard-visitor';

const { immediateQuestionEffectFields, evaluateQuestionEffects } = createSimpleQuestionEffects({
  outOfScopeMessage: '当前仅支持英国境外成年申请人准备普通旅游访问（Standard Visitor），请核对适用范围。',
  immediateFields: ['scope.isInScope', 'funding.supportType', 'travel.hasUkContactOrHost']
});

export const ukStandardVisitorRoutePack: RoutePack = {
  id: UK_STANDARD_VISITOR_ROUTE_ID,
  jurisdiction: 'uk',
  routeCategory: 'visit',
  title: '英国标准访客签证材料准备清单',
  eyebrow: 'Standard Visitor Visa',
  description: '适用于在英国境外准备普通短期旅游访问（Standard Visitor）的成年申请人。仅保存在当前浏览器。',
  descriptionEn: 'For adult overseas applicants preparing an ordinary short-term UK Standard Visitor tourism application.',
  authorityName: 'UK Visas and Immigration (UKVI)',
  disclaimerFooter: '本工具不评估签证资格或获批概率，不替代 UKVI 官方指引。请以 GOV.UK 最新公布要求为准。',
  questions: questionsJson as Record<string, unknown>,
  items: checklistItemsJson as ChecklistItem[],
  rules: rulesJson as ChecklistRule[],
  sources: sourcesJson as OfficialSource[],
  evaluateEffects: evaluateQuestionEffects,
  immediateEffectFields: immediateQuestionEffectFields,
  defaultExportFileName: 'uk-standard-visitor-checklist.json',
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
