import React, { useEffect, useMemo, useRef } from 'react';
import 'survey-core/survey-core.min.css';
import { Model, SurveyError } from 'survey-core';
import { Survey } from 'survey-react-ui';
import type { RoutePack } from '../domain/route';
import { normalizeSurveyAnswers } from '../domain/answers';
import { getSavedSurveyPage, setSavedSurveyPage } from '../storage/uiSurveyPage';
import { useI18n } from '../i18n/LocaleContext';
import type { AvailableLocale } from '../i18n/types';
import { hasUntranslatedRouteContent } from '../i18n/routeContent';
import {
  buildDetailedQuestionsSchema,
  buildQuickQuestionsSchema,
  getRouteQuestionInventory,
  type PreparationMode
} from '../domain/progressivePreparation';

export interface SurveyProgress {
  readonly currentStep: number;
  readonly totalSteps: number;
  readonly summary: string;
}

export interface SurveyWorkflowViewProps {
  readonly activeRoutePack: RoutePack;
  readonly activeProjectId: string | null;
  readonly answers: Record<string, unknown> | null;
  readonly surveyCompleted: boolean;
  readonly materialProfileIncomplete?: boolean;
  readonly preparationMode?: PreparationMode;
  readonly focusFieldName?: string | null;
  readonly onPreparationModeChange?: (mode: PreparationMode) => void;
  readonly onAnswersChange: (draftAnswers: Record<string, unknown>) => void;
  readonly onSurveyComplete: (completedAnswers: Record<string, unknown>) => void;
  readonly onProgressChange: (progress: SurveyProgress | null) => void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function flattenSurveyAnswers(
  answers: Record<string, unknown>,
  prefix = ''
): Record<string, unknown> {
  const flattened: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(answers)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (isRecord(value)) {
      Object.assign(flattened, flattenSurveyAnswers(value, path));
    } else {
      flattened[path] = value;
    }
  }
  return flattened;
}

function calculateSurveyStepProgress(
  model: Model | null,
  locale: AvailableLocale = 'zh-CN'
): SurveyProgress | null {
  if (!model) return null;
  const visiblePages = model.visiblePages;
  if (!visiblePages || visiblePages.length === 0) return null;
  const currentPage = model.currentPage;
  const currentIndex = currentPage ? visiblePages.indexOf(currentPage) : model.currentPageNo;
  const currentStep = currentIndex >= 0 ? currentIndex + 1 : 1;
  const prefix = locale === 'en' ? 'Questionnaire' : '情况问卷';
  return {
    currentStep,
    totalSteps: visiblePages.length,
    summary: `${prefix} · ${currentStep} / ${visiblePages.length}`
  };
}

export default function SurveyWorkflowView({
  activeRoutePack,
  activeProjectId,
  answers,
  surveyCompleted,
  materialProfileIncomplete,
  preparationMode = 'quick',
  focusFieldName = null,
  onPreparationModeChange,
  onAnswersChange,
  onSurveyComplete,
  onProgressChange
}: SurveyWorkflowViewProps) {
  const { locale, t } = useI18n();
  const localeRef = useRef<AvailableLocale>(locale);
  localeRef.current = locale;
  const isInitializingRef = useRef(false);

  const answersRef = useRef<Record<string, unknown> | null>(answers);
  answersRef.current = answers;

  const onAnswersChangeRef = useRef(onAnswersChange);
  onAnswersChangeRef.current = onAnswersChange;

  const onSurveyCompleteRef = useRef(onSurveyComplete);
  onSurveyCompleteRef.current = onSurveyComplete;

  const onProgressChangeRef = useRef(onProgressChange);
  onProgressChangeRef.current = onProgressChange;

  const activeProjectIdRef = useRef(activeProjectId);
  activeProjectIdRef.current = activeProjectId;

  const questionInventory = useMemo(
    () => getRouteQuestionInventory(activeRoutePack),
    [activeRoutePack]
  );
  const effectiveMode: PreparationMode = questionInventory.hasDetailedQuestions
    ? preparationMode
    : 'quick';
  const activeQuestionsSchema = useMemo(
    () =>
      effectiveMode === 'quick'
        ? buildQuickQuestionsSchema(activeRoutePack, locale, answersRef.current)
        : buildDetailedQuestionsSchema(activeRoutePack, locale),
    [activeRoutePack, effectiveMode, locale]
  );

  const survey = useMemo(() => {
    isInitializingRef.current = true;
    const model = new Model(activeQuestionsSchema);
    model.showProgressBar = 'off';
    const immediateFields = activeRoutePack.immediateEffectFields ?? [];
    const cleanAnswers = activeRoutePack.cleanStaleAnswers ?? ((a) => a);

    if (answersRef.current) {
      model.data = flattenSurveyAnswers(answersRef.current);
    }

    if (model.onCurrentPageChanged && typeof model.onCurrentPageChanged.add === 'function') {
      model.onCurrentPageChanged.add((sender) => {
        const currentPage = sender.currentPage;
        const currentProjectId = activeProjectIdRef.current;
        if (currentPage && currentProjectId) {
          setSavedSurveyPage(currentPage.name, currentProjectId);
        }
        if (!isInitializingRef.current) {
          const stepProgress = calculateSurveyStepProgress(sender, localeRef.current);
          onProgressChangeRef.current(stepProgress);
        }
      });
    }

    if (!surveyCompleted) {
      const savedPageName = activeProjectIdRef.current
        ? getSavedSurveyPage(activeProjectIdRef.current)
        : null;
      const visiblePages = model.visiblePages ?? [];

      const targetPage = savedPageName && typeof model.getPageByName === 'function'
        ? model.getPageByName(savedPageName)
        : null;
      if (targetPage && visiblePages.includes(targetPage)) {
        model.currentPage = targetPage;
      } else if (answersRef.current && Object.keys(answersRef.current).length > 0) {
        const incompletePage = visiblePages.find((page) => {
          return (page.questions ?? []).some((q) => {
            if (!q.isVisible || !q.isRequired) return false;
            return typeof q.isEmpty === 'function' ? q.isEmpty() : false;
          });
        });
        if (incompletePage) {
          model.currentPage = incompletePage;
        } else {
          model.currentPageNo = 0;
        }
      } else {
        model.currentPageNo = 0;
      }
    }

    if (materialProfileIncomplete && surveyCompleted) {
      const pageIndex = model.pages.findIndex((page) => page.name === 'material-background');
      if (pageIndex >= 0) {
        model.currentPageNo = pageIndex;
      }
    } else if (focusFieldName && effectiveMode === 'detailed') {
      const targetQuestion = typeof model.getQuestionByName === 'function'
        ? model.getQuestionByName(focusFieldName)
        : null;
      const targetPageName = targetQuestion?.page?.name;
      const targetPage = targetPageName
        ? (model.visiblePages ?? []).find((page) => page.name === targetPageName)
        : undefined;
      if (targetPage) {
        model.currentPage = targetPage;
      }
    }

    model.onValidateQuestion.add((sender, options) => {
      const { validationErrors, warnings } = activeRoutePack.evaluateEffects(
        normalizeSurveyAnswers(sender.data as Record<string, unknown>)
      );
      options.error = validationErrors[options.name] ?? '';
      const warning = warnings[options.name];
      if (warning && !options.error) {
        const surveyWarning = new SurveyError(warning, options.question);
        surveyWarning.notificationType = 'warning';
        options.errors.push(surveyWarning);
      }
    });

    model.onValueChanged.add((sender, options) => {
      const normalized = normalizeSurveyAnswers(sender.data as Record<string, unknown>);
      const draftAnswers = cleanAnswers(normalized);
      onAnswersChangeRef.current(draftAnswers);

      if (!immediateFields.some((field) => field === options.name)) return;

      const { validationErrors, warnings } = activeRoutePack.evaluateEffects(normalized);
      immediateFields.forEach((name) => {
        const question = sender.getQuestionByName(name);
        if (!question) return;

        const message = validationErrors[name];
        const warning = warnings[name];
        const immediateError = new SurveyError(message ?? warning ?? '', question);
        if (!message && warning) immediateError.notificationType = 'warning';
        question.errors = message || warning ? [immediateError] : [];
      });

      const stepProgress = calculateSurveyStepProgress(sender, localeRef.current);
      onProgressChangeRef.current(stepProgress);
    });

    model.onComplete.add((sender) => {
      const completedAnswers = cleanAnswers(
        normalizeSurveyAnswers(sender.data as Record<string, unknown>)
      );
      onSurveyCompleteRef.current(completedAnswers);
    });

    isInitializingRef.current = false;
    return model;
  }, [activeRoutePack, activeQuestionsSchema, activeProjectId, surveyCompleted, materialProfileIncomplete, effectiveMode, focusFieldName]);

  useEffect(() => {
    if (!survey) return;

    const initialProgress = calculateSurveyStepProgress(survey, localeRef.current);
    onProgressChangeRef.current(initialProgress);

    return () => {
      onProgressChangeRef.current(null);
    };
  }, [survey]);

  useEffect(() => {
    if (!survey) return;
    survey.locale = locale === 'en' ? 'en' : 'zh-cn';
    survey.pagePrevText = t('surveyPrevBtn');
    survey.pageNextText = t('surveyNextBtn');
    survey.completeText = t('surveyCompleteBtn');
    survey.previewText = t('surveyPreviewBtn');
    survey.editText = t('surveyEditBtn');
    onProgressChangeRef.current(calculateSurveyStepProgress(survey, locale));
  }, [survey, locale, t]);

  useEffect(() => {
    if (materialProfileIncomplete && surveyCompleted && survey) {
      const pageIndex = survey.pages.findIndex((page) => page.name === 'material-background');
      if (pageIndex >= 0 && survey.currentPageNo !== pageIndex) {
        survey.currentPageNo = pageIndex;
        const updatedProgress = calculateSurveyStepProgress(survey, localeRef.current);
        onProgressChangeRef.current(updatedProgress);
      }
    }
  }, [materialProfileIncomplete, surveyCompleted, survey]);

  const showFallbackNotice = hasUntranslatedRouteContent(activeRoutePack, locale);

  return (
    <>
      <div className="progressive-mode-bar" role="region" aria-label={locale === 'en' ? 'Preparation Mode' : '准备模式'}>
        <span className="progressive-mode-badge">
          {effectiveMode === 'quick'
            ? locale === 'en'
              ? `Quick Preparation · ${questionInventory.quickQuestionCount} key questions`
              : `快速准备 · ${questionInventory.quickQuestionCount} 个核心问题`
            : locale === 'en'
            ? `Detailed Preparation · ${questionInventory.detailedQuestionCount} questions`
            : `详细准备 · 完整问卷（共 ${questionInventory.detailedQuestionCount} 题）`}
        </span>
        {questionInventory.hasDetailedQuestions && onPreparationModeChange ? (
          <button
            type="button"
            className="secondary"
            onClick={() => onPreparationModeChange(effectiveMode === 'quick' ? 'detailed' : 'quick')}
          >
            {effectiveMode === 'quick'
              ? locale === 'en'
                ? 'Switch to detailed questionnaire'
                : '切换到详细问卷'
              : locale === 'en'
              ? 'Return to quick mode'
              : '返回快速准备'}
          </button>
        ) : null}
      </div>
      {showFallbackNotice ? (
        <p className="locale-fallback-notice" role="note">
          {t('surveyUntranslatedNotice')}
        </p>
      ) : null}
      <Survey model={survey} />
    </>
  );
}
