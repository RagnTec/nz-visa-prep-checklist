import type { RoutePack } from '../../../domain/route';
import type { ChecklistItem, ChecklistRule, OfficialSource } from '../../../domain/types';
import { createSimpleQuestionEffects } from '../../shared/simpleQuestionEffects';
import questionsJson from './questions.zh-CN.json';
import checklistItemsJson from './checklist-items.zh-CN.json';
import rulesJson from './rules.json';
import sourcesJson from './sources.json';

export const JP_SHORT_TERM_TOURISM_ROUTE_ID = 'jp-short-term-tourism';

const { immediateQuestionEffectFields, evaluateQuestionEffects } = createSimpleQuestionEffects({
  outOfScopeMessage: '当前仅支持中国大陆常住、持中国普通护照的个人单次赴日旅游申请，请核对适用范围。',
  immediateFields: ['scope.isInScope', 'jp.submissionChannel']
});

export const jpShortTermTourismRoutePack: RoutePack = {
  id: JP_SHORT_TERM_TOURISM_ROUTE_ID,
  jurisdiction: 'jp',
  routeCategory: 'visit',
  title: '日本短期旅游签证材料准备清单',
  eyebrow: 'Temporary Visitor (Single-Entry Tourism)',
  description: '适用于中国大陆常住、持中国普通护照的个人单次赴日旅游成年申请人。区分领区、指定代办机构与 eVISA 范围。仅保存在当前浏览器。',
  descriptionEn: 'For mainland Chinese ordinary passport holders residing in mainland China preparing an individual single-entry Japan short-term tourism application.',
  authorityName: 'Ministry of Foreign Affairs of Japan (MOFA)',
  disclaimerFooter: '本工具不设定统一收入或资产门槛，亦不将 Japan eVISA 视为无限制自主直申。请以日本外务省及所属驻华使领馆指定代办机构要求为准。',
  questions: questionsJson as Record<string, unknown>,
  items: checklistItemsJson as ChecklistItem[],
  rules: rulesJson as ChecklistRule[],
  sources: sourcesJson as OfficialSource[],
  evaluateEffects: evaluateQuestionEffects,
  immediateEffectFields: immediateQuestionEffectFields,
  defaultExportFileName: 'jp-short-term-tourism-checklist.json',
  maturity: {
    basicOverviewStatus: 'available',
    guideStatus: 'planned',
    preparationStatus: 'available',
    contentReviewStatus: 'unreviewed',
    publicationStatus: 'approved'
  },
  applicationContext: {
    applicationLocation: 'mainland_china',
    submissionChannel: 'accredited_agency_or_eligible_evisa',
    issuanceFormat: 'evisa_or_visa_sticker',
    consularJurisdictionNote: '按常住地所属日本驻华使领馆领区管辖递交。'
  }
};
