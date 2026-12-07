import type { ChecklistItem, ChecklistRule, OfficialSource } from './types';
import type { PersonFactBinding } from './personFactBindings';
import type { GenerationTaskDefinition, PromptTemplateDefinition } from './generationTypes';
import type { RouteMaturity } from './routeMaturity';
import type { SourceReviewPolicy } from './sourceReview';
import type { EvidenceModuleId } from './evidenceModules';
export type { RouteMaturity } from './routeMaturity';

export interface QuestionEffects {
  answersForChecklist: Record<string, unknown>;
  validationErrors: Record<string, string>;
  warnings: Record<string, string>;
}

export interface QuestionEffectOptions {
  checklistGenerated?: boolean;
  now?: Date;
}

export type EvaluateQuestionEffects = (
  answers: Record<string, unknown>,
  options?: QuestionEffectOptions
) => QuestionEffects;

export type RouteCategory = 'study' | 'visit' | 'work';

export interface RouteApplicationContext {
  readonly applicationLocation?: string;
  readonly submissionChannel?: string;
  readonly issuanceFormat?: string;
  readonly consularJurisdictionNote?: string;
}

export interface RoutePack {
  readonly id: string;
  readonly jurisdiction: string;
  readonly routeCategory: RouteCategory;
  readonly title: string;
  readonly description?: string;
  readonly descriptionEn?: string;
  readonly authorityName?: string;
  readonly disclaimerFooter?: string;
  readonly eyebrow?: string;
  readonly questions: Record<string, unknown>;
  readonly items: readonly ChecklistItem[];
  readonly rules: readonly ChecklistRule[];
  readonly sources: readonly OfficialSource[];
  readonly evaluateEffects: EvaluateQuestionEffects;
  readonly immediateEffectFields?: readonly string[];
  readonly cleanStaleAnswers?: (answers: Record<string, unknown>) => Record<string, unknown>;
  readonly defaultExportFileName: string;
  readonly personFactBindings?: readonly PersonFactBinding[];
  readonly generationTasks?: readonly GenerationTaskDefinition[];
  readonly promptTemplates?: readonly PromptTemplateDefinition[];
  readonly maturity?: RouteMaturity;
  readonly applicationContext?: RouteApplicationContext;
  readonly sourceReviewPolicy?: SourceReviewPolicy;
  readonly evidenceModuleIds?: readonly EvidenceModuleId[];
  readonly contentTranslations?: Readonly<Record<string, string>>;
}
