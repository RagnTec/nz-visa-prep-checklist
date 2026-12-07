import type { RoutePack } from '../../../domain/route';
import type { ChecklistItem, ChecklistRule, OfficialSource } from '../../../domain/types';
import { createSimpleQuestionEffects } from '../../shared/simpleQuestionEffects';
import questionsJson from './questions.zh-CN.json';
import checklistItemsJson from './checklist-items.zh-CN.json';
import rulesJson from './rules.json';
import sourcesJson from './sources.json';

export const FR_SCHENGEN_SHORT_STAY_ROUTE_ID = 'fr-schengen-short-stay';

const { immediateQuestionEffectFields, evaluateQuestionEffects } = createSimpleQuestionEffects({
  outOfScopeMessage: '当前仅支持在中国大陆递交、以法国本土为唯一或主要申根目的地的成年旅游申请（不含海外领地）。',
  immediateFields: ['scope.isInScope', 'fr.accommodationType']
});

export const frSchengenShortStayRoutePack: RoutePack = {
  id: FR_SCHENGEN_SHORT_STAY_ROUTE_ID,
  jurisdiction: 'fr',
  routeCategory: 'visit',
  title: '法国申根短期旅游签证材料准备清单',
  eyebrow: 'Schengen Short-Stay Visa (France)',
  description: '适用于在中国大陆递交、以法国本土为唯一或主要目的地的成年旅游申请人（不含法国海外领地）。仅保存在当前浏览器。',
  descriptionEn: 'For adult tourism applicants applying in mainland China with metropolitan France as sole or main Schengen destination (excluding overseas territories).',
  authorityName: 'France-Visas（法国签证官方门户）',
  disclaimerFooter: '本工具以法国作为初始申根递交管辖国，不将法国具体递交规则视为全部申根成员国通用要求。请以 France-Visas 实际生成清单为准。',
  questions: questionsJson as Record<string, unknown>,
  items: checklistItemsJson as ChecklistItem[],
  rules: rulesJson as ChecklistRule[],
  sources: sourcesJson as OfficialSource[],
  evaluateEffects: evaluateQuestionEffects,
  immediateEffectFields: immediateQuestionEffectFields,
  defaultExportFileName: 'fr-schengen-short-stay-checklist.json',
  maturity: {
    basicOverviewStatus: 'available',
    guideStatus: 'planned',
    preparationStatus: 'available',
    contentReviewStatus: 'unreviewed',
    publicationStatus: 'approved'
  },
  applicationContext: {
    applicationLocation: 'mainland_china',
    submissionChannel: 'france_visas_portal_and_tlscontact_vac',
    issuanceFormat: 'schengen_sticker_visa'
  }
};
