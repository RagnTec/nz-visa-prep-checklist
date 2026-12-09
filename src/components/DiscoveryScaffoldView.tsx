import React, { useState } from 'react';
import {
  type DiscoveryAnswers,
  type DiscoveryAssetId,
  type DiscoveryGoalId,
  type DiscoveryPlanningContextId,
  type DiscoveryPreferenceId,
  toggleAssetSelection,
  toggleGoalSelection,
  togglePreferenceSelection
} from '../domain/discoveryTypes';
import { useI18n } from '../i18n/LocaleContext';
import { formatJurisdictionLabel } from '../i18n';

const DISCOVERY_JURISDICTIONS = ['nz', 'ca', 'au', 'us', 'uk', 'jp', 'fr', 'ie'] as const;

export interface DiscoveryApplicantOption {
  readonly personId: string;
  readonly displayName: string;
}

export interface DiscoveryScaffoldViewProps {
  readonly answers: DiscoveryAnswers;
  readonly initialStep?: 1 | 'review';
  readonly workspacePeople?: readonly DiscoveryApplicantOption[];
  readonly onAnswersChange: (answers: DiscoveryAnswers) => void;
  readonly onOpenGuideHub: () => void;
  readonly onBackHome: () => void;
}

type DiscoveryStep = 1 | 2 | 3 | 4 | 'review';

const GOAL_OPTIONS: readonly { id: DiscoveryGoalId; label: string }[] = [
  { id: 'study_degree', label: '学习或提升学历' },
  { id: 'work_career', label: '找工作或发展职业' },
  { id: 'exchange_training', label: '交流、实习或培训' },
  { id: 'tourism_visit', label: '观光旅游或短期访问' },
  { id: 'family_accompany', label: '陪伴家人 / 家庭安排' },
  { id: 'experience_living', label: '想先去海外生活一段时间' },
  { id: 'long_term_residence', label: '为长期居留做规划' },
  { id: 'exploring_unclear', label: '还没完全想清楚' }
];

const ASSET_OPTIONS: readonly { id: DiscoveryAssetId; label: string }[] = [
  { id: 'school_offer', label: '已经有学校录取或明确学校机会' },
  { id: 'job_offer', label: '已经有海外工作机会 / 雇主' },
  { id: 'sponsor_invitation', label: '已经有交流、培训或赞助机构' },
  { id: 'family_support', label: '有海外家庭关系或可依赖的家庭安排' },
  { id: 'experience_foundation', label: '有较明确的学习 / 工作经历基础' },
  { id: 'no_concrete_opportunity', label: '目前还没有具体机会' }
];

const PREFERENCE_OPTIONS: readonly { id: DiscoveryPreferenceId; label: string }[] = [
  { id: 'needs_work_rights', label: '需要具备合法工作权利' },
  { id: 'family_accompanied', label: '计划携带配偶或子女同行' },
  { id: 'low_sponsor_dependency', label: '尽量减少对特定雇主或机构的依赖' },
  { id: 'avoid_long_wait', label: '希望避免过长或不确定的等待周期' },
  { id: 'no_strong_preference', label: '暂时没有特别明确的偏好' }
];

const PLANNING_OPTIONS: readonly { id: DiscoveryPlanningContextId; label: string }[] = [
  { id: 'short_term_experience', label: '短期体验或阶段性经历（暂无长期居留打算）' },
  { id: 'finish_stage_then_decide', label: '完成当前阶段学习或工作后再作决定' },
  { id: 'keep_long_term_options', label: '希望为未来保留长期发展或转签可能' },
  { id: 'long_term_residence', label: '有较为明确的长期居留规划' },
  { id: 'unclear', label: '目前尚不明确 / 走一步看一步' }
];

const GOAL_LABEL_MAP = Object.fromEntries(GOAL_OPTIONS.map((o) => [o.id, o.label])) as Record<DiscoveryGoalId, string>;
const ASSET_LABEL_MAP = Object.fromEntries(ASSET_OPTIONS.map((o) => [o.id, o.label])) as Record<DiscoveryAssetId, string>;
const PREFERENCE_LABEL_MAP = Object.fromEntries(PREFERENCE_OPTIONS.map((o) => [o.id, o.label])) as Record<DiscoveryPreferenceId, string>;
const PLANNING_LABEL_MAP = Object.fromEntries(PLANNING_OPTIONS.map((o) => [o.id, o.label])) as Record<DiscoveryPlanningContextId, string>;

export const DiscoveryScaffoldView: React.FC<DiscoveryScaffoldViewProps> = ({
  answers,
  initialStep = 1,
  workspacePeople = [],
  onAnswersChange,
  onOpenGuideHub,
  onBackHome
}) => {
  const { locale, t, isFallbackContent } = useI18n();
  const [currentStep, setCurrentStep] = useState<DiscoveryStep>(initialStep);

  const handleToggleJurisdiction = (jurisdiction: string) => {
    const current = answers.preferredJurisdictions ?? [];
    const next = current.includes(jurisdiction)
      ? current.filter((j) => j !== jurisdiction)
      : [...current, jurisdiction];
    onAnswersChange({ ...answers, preferredJurisdictions: next });
  };

  const handleToggleGoal = (id: DiscoveryGoalId) => {
    const updated = toggleGoalSelection(answers.goals, id);
    onAnswersChange({ ...answers, goals: updated });
  };

  const handleToggleAsset = (id: DiscoveryAssetId) => {
    const updated = toggleAssetSelection(answers.existingAssets, id);
    onAnswersChange({ ...answers, existingAssets: updated });
  };

  const handleTogglePreference = (id: DiscoveryPreferenceId) => {
    const updated = togglePreferenceSelection(answers.practicalPreferences, id);
    onAnswersChange({ ...answers, practicalPreferences: updated });
  };

  const handleSelectPlanning = (id: DiscoveryPlanningContextId) => {
    onAnswersChange({ ...answers, planningContext: id });
  };

  // Review screen
  if (currentStep === 'review') {
    return (
      <section className="discovery-questionnaire-container" aria-label={locale === 'en' ? t('discoveryReviewTitle') : '探索条件总览'}>
        <div className="discovery-header">
          <button
            type="button"
            className="secondary btn-sm"
            onClick={onBackHome}
            aria-label={locale === 'en' ? t('discoveryBackHome') : '返回首页'}
          >
            {t('discoveryBackHome')}
          </button>
          <p className="eyebrow">{t('discoveryReviewEyebrow')}</p>
          <h1>{t('discoveryReviewTitle')}</h1>
          <p className="discovery-lead">{t('discoveryReviewLead')}</p>
          {isFallbackContent ? (
            <p className="locale-fallback-notice" role="note">{t('guideFallbackNotice')}</p>
          ) : null}
        </div>

        <div className="discovery-review-grid" aria-label="问卷回答汇总">
          {/* Group 1: 主要目标 */}
          <article className="discovery-review-card">
            <div className="review-card-header">
              <h2>我的主要目标</h2>
              <button
                type="button"
                className="btn-modify-step"
                onClick={() => setCurrentStep(1)}
                aria-label="修改主要目标"
              >
                修改
              </button>
            </div>
            <div className="review-card-content">
              {answers.goals.length > 0 ? (
                <ul className="review-badge-list">
                  {answers.goals.map((id) => (
                    <li key={id} className="review-fact-tag">
                      {GOAL_LABEL_MAP[id]}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="review-empty-note">未选择特定目标</p>
              )}
            </div>
          </article>

          {/* Group 2: 已具备条件 */}
          <article className="discovery-review-card">
            <div className="review-card-header">
              <h2>我已经具备的条件</h2>
              <button
                type="button"
                className="btn-modify-step"
                onClick={() => setCurrentStep(2)}
                aria-label="修改已具备条件"
              >
                修改
              </button>
            </div>
            <div className="review-card-content">
              {answers.existingAssets.length > 0 ? (
                <ul className="review-badge-list">
                  {answers.existingAssets.map((id) => (
                    <li key={id} className="review-fact-tag">
                      {ASSET_LABEL_MAP[id]}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="review-empty-note">未选择具体条件</p>
              )}
            </div>
          </article>

          {/* Group 3: 在意的现实条件 */}
          <article className="discovery-review-card">
            <div className="review-card-header">
              <h2>我比较在意的现实条件</h2>
              <button
                type="button"
                className="btn-modify-step"
                onClick={() => setCurrentStep(3)}
                aria-label="修改在意的现实条件"
              >
                修改
              </button>
            </div>
            <div className="review-card-content">
              {answers.practicalPreferences.length > 0 ? (
                <ul className="review-badge-list">
                  {answers.practicalPreferences.map((id) => (
                    <li key={id} className="review-fact-tag">
                      {PREFERENCE_LABEL_MAP[id]}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="review-empty-note">未选择强偏好</p>
              )}
            </div>
          </article>

          {/* Group 4: 长期规划 */}
          <article className="discovery-review-card">
            <div className="review-card-header">
              <h2>我的长期规划</h2>
              <button
                type="button"
                className="btn-modify-step"
                onClick={() => setCurrentStep(4)}
                aria-label="修改长期规划"
              >
                修改
              </button>
            </div>
            <div className="review-card-content">
              {answers.planningContext ? (
                <p className="review-single-fact">
                  {PLANNING_LABEL_MAP[answers.planningContext]}
                </p>
              ) : (
                <p className="review-empty-note">未指定长期规划设想</p>
              )}
            </div>
          </article>

          {/* Optional destination preference & applicant association */}
          <article className="discovery-review-card">
            <div className="review-card-header">
              <h2>{locale === 'en' ? 'Preferred Destinations (Optional)' : '意向国家 / 地区（可选）'}</h2>
            </div>
            <div className="review-card-content">
              <div className="filter-pill-group" role="group" aria-label={locale === 'en' ? 'Preferred destinations' : '意向国家/地区筛选'}>
                {DISCOVERY_JURISDICTIONS.map((j) => {
                  const selected = (answers.preferredJurisdictions ?? []).includes(j);
                  return (
                    <button
                      key={j}
                      type="button"
                      className={`filter-pill ${selected ? 'active' : ''}`}
                      aria-pressed={selected}
                      onClick={() => handleToggleJurisdiction(j)}
                    >
                      {formatJurisdictionLabel(j, locale)}
                    </button>
                  );
                })}
              </div>
              {workspacePeople.length > 0 ? (
                <div style={{ marginTop: '0.75rem' }}>
                  <label htmlFor="discovery-applicant-select" style={{ display: 'block', fontSize: '0.88rem', marginBottom: '0.25rem' }}>
                    {locale === 'en' ? 'Associate with applicant (optional):' : '关联已有申请人（可选）：'}
                  </label>
                  <select
                    id="discovery-applicant-select"
                    value={answers.applicantPersonId ?? ''}
                    onChange={(e) =>
                      onAnswersChange({
                        ...answers,
                        applicantPersonId: e.target.value ? e.target.value : null
                      })
                    }
                  >
                    <option value="">{locale === 'en' ? 'Explore without selecting' : '暂不关联特定申请人'}</option>
                    {workspacePeople.map((p) => (
                      <option key={p.personId} value={p.personId}>
                        {p.displayName}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </div>
          </article>
        </div>

        <div className="discovery-review-actions">
          <button
            type="button"
            className="primary btn-finish-discovery"
            onClick={onOpenGuideHub}
          >
            完成整理并浏览路线
          </button>
          <button
            type="button"
            className="secondary"
            onClick={onBackHome}
          >
            返回首页
          </button>
        </div>
      </section>
    );
  }

  // Active step info
  const stepNumber = currentStep;
  const isStep1Valid = answers.goals.length > 0;
  const isStep2Valid = answers.existingAssets.length > 0;
  const isStep3Valid = answers.practicalPreferences.length > 0;
  const isStep4Valid = answers.planningContext !== null;

  return (
    <section className="discovery-questionnaire-container" aria-label="从我的情况开始问卷">
      <div className="discovery-step-header">
        <div className="discovery-top-nav">
          <button
            type="button"
            className="secondary btn-sm"
            onClick={onBackHome}
            aria-label="返回首页"
          >
            ‹ 返回首页
          </button>
          <span className="discovery-step-badge">步骤 {stepNumber} / 4</span>
        </div>

        <div
          className="discovery-progress-bar"
          role="progressbar"
          aria-valuenow={stepNumber}
          aria-valuemin={1}
          aria-valuemax={4}
          aria-label="问卷进度"
        >
          <div
            className="discovery-progress-fill"
            style={{ width: `${(stepNumber / 4) * 100}%` }}
          />
        </div>

        {stepNumber === 1 && (
          <div className="discovery-step-title-block">
            <p className="eyebrow">初步探索 · 步骤 1</p>
            <h1>为什么想出国？</h1>
            <p className="discovery-step-subtitle">
              可多选。勾选目前符合你想法的一项或多项目标，不需要预先对应任何签证代码。
            </p>
          </div>
        )}

        {stepNumber === 2 && (
          <div className="discovery-step-title-block">
            <p className="eyebrow">初步探索 · 步骤 2</p>
            <h1>现在已经有什么？</h1>
            <p className="discovery-step-subtitle">
              勾选目前已经明确具备的具体机会或既有经历基础；若处于起步阶段，可选择「目前还没有具体机会」。
            </p>
          </div>
        )}

        {stepNumber === 3 && (
          <div className="discovery-step-title-block">
            <p className="eyebrow">初步探索 · 步骤 3</p>
            <h1>哪些现实条件对你很重要？</h1>
            <p className="discovery-step-subtitle">
              选择你在考虑路线时在意的实际约束或偏好。选择偏好不等于保证路线满足该条件。
            </p>
          </div>
        )}

        {stepNumber === 4 && (
          <div className="discovery-step-title-block">
            <p className="eyebrow">初步探索 · 步骤 4</p>
            <h1>未来几年怎么考虑？</h1>
            <p className="discovery-step-subtitle">
              单选。当期出国目的与未来长远规划保持独立，请选择最符合你当前设想的一项。
            </p>
          </div>
        )}
      </div>

      {/* Step 1 Options */}
      {stepNumber === 1 && (
        <div className="discovery-options-list" role="group" aria-label="出国目的选项">
          {GOAL_OPTIONS.map((opt) => {
            const isSelected = answers.goals.includes(opt.id);
            return (
              <button
                type="button"
                key={opt.id}
                role="checkbox"
                aria-checked={isSelected}
                className={`discovery-option-row ${isSelected ? 'selected' : ''}`}
                onClick={() => handleToggleGoal(opt.id)}
              >
                <span className="option-indicator" aria-hidden="true">
                  {isSelected ? '✓' : ''}
                </span>
                <span className="option-label">{opt.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Step 2 Options */}
      {stepNumber === 2 && (
        <div className="discovery-options-list" role="group" aria-label="已有条件选项">
          {ASSET_OPTIONS.map((opt) => {
            const isSelected = answers.existingAssets.includes(opt.id);
            return (
              <button
                type="button"
                key={opt.id}
                role="checkbox"
                aria-checked={isSelected}
                className={`discovery-option-row ${isSelected ? 'selected' : ''}`}
                onClick={() => handleToggleAsset(opt.id)}
              >
                <span className="option-indicator" aria-hidden="true">
                  {isSelected ? '✓' : ''}
                </span>
                <span className="option-label">{opt.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Step 3 Options */}
      {stepNumber === 3 && (
        <div className="discovery-options-list" role="group" aria-label="现实偏好选项">
          {PREFERENCE_OPTIONS.map((opt) => {
            const isSelected = answers.practicalPreferences.includes(opt.id);
            return (
              <button
                type="button"
                key={opt.id}
                role="checkbox"
                aria-checked={isSelected}
                className={`discovery-option-row ${isSelected ? 'selected' : ''}`}
                onClick={() => handleTogglePreference(opt.id)}
              >
                <span className="option-indicator" aria-hidden="true">
                  {isSelected ? '✓' : ''}
                </span>
                <span className="option-label">{opt.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Step 4 Options */}
      {stepNumber === 4 && (
        <div className="discovery-options-list" role="radiogroup" aria-label="未来规划选项">
          {PLANNING_OPTIONS.map((opt) => {
            const isSelected = answers.planningContext === opt.id;
            return (
              <button
                type="button"
                key={opt.id}
                role="radio"
                aria-checked={isSelected}
                className={`discovery-option-row ${isSelected ? 'selected' : ''}`}
                onClick={() => handleSelectPlanning(opt.id)}
              >
                <span className="option-indicator radio-indicator" aria-hidden="true">
                  {isSelected ? '●' : ''}
                </span>
                <span className="option-label">{opt.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Footer Navigation */}
      <div className="discovery-nav-footer">
        <button
          type="button"
          className="secondary btn-nav"
          onClick={() => {
            if (stepNumber === 1) {
              onBackHome();
            } else {
              setCurrentStep((prev) => (typeof prev === 'number' && prev > 1 ? ((prev - 1) as DiscoveryStep) : 1));
            }
          }}
          aria-label={stepNumber === 1 ? '返回首页' : '上一步'}
        >
          {stepNumber === 1 ? '‹ 返回首页' : '‹ 上一步'}
        </button>

        <div className="discovery-nav-forward">
          {stepNumber === 1 && (
            <button
              type="button"
              className="primary btn-nav"
              disabled={!isStep1Valid}
              onClick={() => setCurrentStep(2)}
            >
              下一步 ›
            </button>
          )}

          {stepNumber === 2 && (
            <button
              type="button"
              className="primary btn-nav"
              disabled={!isStep2Valid}
              onClick={() => setCurrentStep(3)}
            >
              下一步 ›
            </button>
          )}

          {stepNumber === 3 && (
            <button
              type="button"
              className="primary btn-nav"
              disabled={!isStep3Valid}
              onClick={() => setCurrentStep(4)}
            >
              下一步 ›
            </button>
          )}

          {stepNumber === 4 && (
            <button
              type="button"
              className="primary btn-nav"
              disabled={!isStep4Valid}
              onClick={() => setCurrentStep('review')}
            >
              查看探索条件 ›
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
