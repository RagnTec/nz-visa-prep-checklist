import type { RoutePack } from '../../../domain/route';
import type { ChecklistItem, ChecklistRule, OfficialSource } from '../../../domain/types';
import { createSimpleQuestionEffects } from '../../shared/simpleQuestionEffects';
import questionsJson from './questions.zh-CN.json';
import checklistItemsJson from './checklist-items.zh-CN.json';
import rulesJson from './rules.json';
import sourcesJson from './sources.json';

export const NZ_DEPENDENT_CHILD_STUDENT_ROUTE_ID = 'nz-dependent-child-student';

const { immediateQuestionEffectFields, evaluateQuestionEffects } = createSimpleQuestionEffects({
  outOfScopeMessage: '当前仅支持由父母或法定监护人为受抚养未成年子女准备 Dependent Child Student Visa，请核对适用范围与申请人角色。',
  immediateFields: ['scope.isInScope', 'supportingParent.visaContext', 'custody.parentalArrangement']
});

export const nzDependentChildStudentRoutePack: RoutePack = {
  id: NZ_DEPENDENT_CHILD_STUDENT_ROUTE_ID,
  jurisdiction: 'nz',
  routeCategory: 'study',
  title: '新西兰学生受抚养子女学生签证材料准备清单',
  eyebrow: 'Dependent Child Student Visa',
  description: '由父母或法定监护人为受抚养未成年子女独立准备的申请清单（区分未成年申请人与成年代填人）。仅保存在当前浏览器。',
  descriptionEn: 'For dependent child student visa applications prepared by a parent or legal guardian, preserving separate minor applicant ownership.',
  authorityName: 'Immigration New Zealand（INZ）',
  disclaimerFooter: '本工具不从父母学签存在自动推断子女支持条件，不判断监护权或个别资格，请以 INZ 官方指引为准。',
  questions: questionsJson as Record<string, unknown>,
  items: checklistItemsJson as ChecklistItem[],
  rules: rulesJson as ChecklistRule[],
  sources: sourcesJson as OfficialSource[],
  evaluateEffects: evaluateQuestionEffects,
  immediateEffectFields: immediateQuestionEffectFields,
  defaultExportFileName: 'nz-dependent-child-student-checklist.json',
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
