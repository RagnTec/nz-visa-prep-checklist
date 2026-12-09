import { useI18n } from '../i18n/LocaleContext';

export interface SurveyStepProgress {
  readonly currentStep: number;
  readonly totalSteps: number;
}

export interface ApplicationContextBarProps {
  readonly applicantDisplayName: string;
  readonly routeLabel: string;
  readonly onViewHub: () => void;
  readonly onViewProfile?: () => void;
  readonly preparationModeLabel?: string | null;
  readonly progressSummary?: string | null;
  readonly surveyStepProgress?: SurveyStepProgress | null;
}

export function ApplicationContextBar({
  applicantDisplayName,
  routeLabel,
  onViewHub,
  onViewProfile,
  preparationModeLabel,
  progressSummary,
  surveyStepProgress
}: ApplicationContextBarProps) {
  const { locale, t } = useI18n();

  return (
    <header className="app-context-bar no-print" aria-label={t('contextBarAria')}>
      <div className="app-context-bar-inner">
        <div className="app-context-primary">
          <button
            type="button"
            className="context-hub-btn"
            onClick={onViewHub}
            aria-label={t('contextBackToHubAria')}
          >
            {t('contextBackToHub')}
          </button>
          <div className="context-identity">
            <span className="context-applicant-name">{applicantDisplayName}</span>
            <span className="context-separator" aria-hidden="true">·</span>
            <span className="context-route-label">{routeLabel}</span>
            {preparationModeLabel ? (
              <>
                <span className="context-separator" aria-hidden="true">·</span>
                <span className="context-mode-badge">{preparationModeLabel}</span>
              </>
            ) : null}
            {progressSummary ? (
              <>
                <span className="context-separator" aria-hidden="true">·</span>
                <span className="context-progress-summary">{progressSummary}</span>
              </>
            ) : null}
            {surveyStepProgress && surveyStepProgress.totalSteps > 0 ? (
              <ol className="context-stepper" aria-label={t('contextSurveyProgressAria')}>
                {Array.from({ length: surveyStepProgress.totalSteps }, (_, idx) => {
                  const stepNumber = idx + 1;
                  const isCompleted = stepNumber < surveyStepProgress.currentStep;
                  const isCurrent = stepNumber === surveyStepProgress.currentStep;
                  const status = isCurrent ? 'current' : isCompleted ? 'completed' : 'upcoming';
                  const statusClass = isCurrent ? 'step-current' : isCompleted ? 'step-completed' : 'step-upcoming';
                  const stepStatusText = locale === 'en'
                    ? (isCurrent ? 'current' : isCompleted ? 'completed' : 'upcoming')
                    : (isCurrent ? '当前' : isCompleted ? '已完成' : '未开始');
                  const stepAriaLabel = locale === 'en'
                    ? `Step ${stepNumber} of ${surveyStepProgress.totalSteps} (${stepStatusText})`
                    : `第 ${stepNumber} 步，共 ${surveyStepProgress.totalSteps} 步（${stepStatusText}）`;
                  return (
                    <li
                      key={stepNumber}
                      className={`context-step-segment ${statusClass}`}
                      aria-current={isCurrent ? 'step' : undefined}
                      data-status={status}
                      aria-label={stepAriaLabel}
                    />
                  );
                })}
              </ol>
            ) : null}
          </div>
        </div>

        {onViewProfile ? (
          <div className="app-context-actions">
            <button
              type="button"
              className="context-profile-btn"
              onClick={onViewProfile}
            >
              {t('contextProfileBtn')}
            </button>
          </div>
        ) : null}
      </div>
    </header>
  );
}

