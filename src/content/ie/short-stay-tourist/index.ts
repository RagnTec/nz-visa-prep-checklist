import type { RoutePack } from '../../../domain/route';
import type { ChecklistItem, ChecklistRule, OfficialSource } from '../../../domain/types';
import { createSimpleQuestionEffects } from '../../shared/simpleQuestionEffects';
import questionsJson from './questions.zh-CN.json';
import checklistItemsJson from './checklist-items.zh-CN.json';
import rulesJson from './rules.json';
import sourcesJson from './sources.json';

export const IE_SHORT_STAY_TOURIST_ROUTE_ID = 'ie-short-stay-tourist';

const { immediateQuestionEffectFields, evaluateQuestionEffects } = createSimpleQuestionEffects({
  outOfScopeMessage: '当前仅支持需办理爱尔兰签证的成年短期普通旅游申请人，请核对适用范围。',
  immediateFields: ['scope.isInScope', 'ie.fundingType']
});

export const ieShortStayTouristRoutePack: RoutePack = {
  id: IE_SHORT_STAY_TOURIST_ROUTE_ID,
  jurisdiction: 'ie',
  routeCategory: 'visit',
  title: '爱尔兰短期旅游签证材料准备清单',
  eyebrow: 'Short Stay Tourist Visa',
  description: '适用于需提前办理爱尔兰短期普通旅游签证的成年申请人（独立于英国及申根体系）。仅保存在当前浏览器。',
  descriptionEn: 'For adult visa-required applicants preparing an ordinary short-stay tourist visa for Ireland (independent from UK and Schengen).',
  authorityName: 'Irish Immigration Service Delivery (ISD)',
  disclaimerFooter: '爱尔兰签证独立于英国与申根体系。本工具不评估资格或特殊豁免（如 BIVS）条件，请以 ISD 官方指引为准。',
  questions: questionsJson as Record<string, unknown>,
  items: checklistItemsJson as ChecklistItem[],
  rules: rulesJson as ChecklistRule[],
  sources: sourcesJson as OfficialSource[],
  evaluateEffects: evaluateQuestionEffects,
  immediateEffectFields: immediateQuestionEffectFields,
  defaultExportFileName: 'ie-short-stay-tourist-checklist.json',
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
    issuanceFormat: 'irish_visa_sticker'
  }
};
