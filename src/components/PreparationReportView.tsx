import React, { useMemo, useState } from 'react';
import type { RoutePack } from '../domain/route';
import type {
  ChecklistItem,
  ChecklistStatus,
  PreparationFieldStatus
} from '../domain/types';
import {
  buildPreparationReport,
  renderPreparationReportHtml
} from '../domain/preparationReport';
import { getSourceReviewState, isSafeOfficialSourceUrl } from '../domain/sourceReview';
import { downloadTextFile } from '../domain/fileDownload';
import { useI18n } from '../i18n/LocaleContext';
import { formatPreparationStage } from '../i18n';

export interface PreparationReportViewProps {
  readonly pack: RoutePack;
  readonly items: readonly ChecklistItem[];
  readonly answers: Record<string, unknown>;
  readonly statuses: Record<string, ChecklistStatus>;
  readonly preparationFieldStatuses?: Record<string, PreparationFieldStatus>;
  readonly onClose: () => void;
}

export const PreparationReportView: React.FC<PreparationReportViewProps> = ({
  pack,
  items,
  answers,
  statuses,
  preparationFieldStatuses,
  onClose
}) => {
  const { locale, messages, t } = useI18n();
  const [includeFacts, setIncludeFacts] = useState(false);

  const report = useMemo(() => {
    return buildPreparationReport({
      pack,
      items,
      answers,
      statuses,
      preparationFieldStatuses,
      locale,
      includeFacts
    });
  }, [pack, items, answers, statuses, preparationFieldStatuses, locale, includeFacts]);

  const itemsMap = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);

  const handleExportHtml = () => {
    const html = renderPreparationReportHtml(report);
    downloadTextFile(
      `visahelper-report-${pack.id}.html`,
      html,
      'text/html;charset=utf-8'
    );
  };

  return (
    <section
      className="preparation-report-panel no-print"
      aria-label={t('reportTitle')}
    >
      <div className="preparation-report-header">
        <div>
          <h2>{t('reportTitle')}</h2>
          <p className="preparation-report-subtitle">
            {report.route.title}
            {report.route.officialName ? ` · ${report.route.officialName}` : ''}
          </p>
        </div>
        <div className="preparation-report-actions">
          <button
            type="button"
            className="primary small-btn"
            onClick={handleExportHtml}
          >
            {t('reportExportHtmlBtn')}
          </button>
          <button
            type="button"
            className="secondary small-btn"
            onClick={onClose}
          >
            {t('reportCloseBtn')}
          </button>
        </div>
      </div>

      <p className="data-mgmt-privacy-notice" role="note">
        {t('reportPrivacyNotice')}
      </p>

      <label className="data-mgmt-confirm-label">
        <input
          type="checkbox"
          checked={includeFacts}
          onChange={(e) => setIncludeFacts(e.target.checked)}
        />
        <span>{t('reportIncludeFactsLabel')}</span>
      </label>

      {includeFacts ? (
        <div className="preparation-report-section">
          <h3>{t('reportFactsTitle')}</h3>
          {report.facts.length > 0 ? (
            <ul>
              {report.facts.map((fact) => (
                <li key={fact.key}>
                  <strong>{fact.label}:</strong> {fact.value}
                </li>
              ))}
            </ul>
          ) : (
            <p className="prompt-prep-muted">{t('reportFactsNoneAvailable')}</p>
          )}
        </div>
      ) : null}

      <div className="preparation-dashboard-grid">
        <div className="preparation-stat-card">
          <span className="stat-label">{t('reportSummaryProgress')}</span>
          <strong className="stat-value">
            {report.progress.completed} / {report.progress.total} ({report.progress.percent}%)
          </strong>
          <span className="stat-meta">{formatPreparationStage(report.stage, locale)}</span>
        </div>
        <div className="preparation-stat-card">
          <span className="stat-label">{t('reportSummaryReview')}</span>
          <strong className="stat-value">{report.needsReviewCount}</strong>
        </div>
        <div className="preparation-stat-card">
          <span className="stat-label">{t('reportSummarySourceReview')}</span>
          <strong className="stat-value">{report.sourceReviewPendingCount}</strong>
        </div>
        <div className="preparation-stat-card">
          <span className="stat-label">{t('reportSummaryForms')}</span>
          <strong className="stat-value">{report.forms.length}</strong>
        </div>
      </div>

      <div className="preparation-report-section">
        <h3>{t('reportUnresolvedTitle')}</h3>
        {report.unresolvedItemIds.length === 0 ? (
          <p className="prompt-prep-muted">{t('reportAllResolved')}</p>
        ) : (
          <ul>
            {report.unresolvedItemIds.map((id) => {
              const item = itemsMap.get(id);
              const status = report.statuses[id] ?? 'not_started';
              return (
                <li key={id}>
                  <strong>{item?.title ?? id}</strong> — {messages.checklistStatus[status]}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {report.forms.length > 0 ? (
        <div className="preparation-report-section">
          <h3>{t('reportFormsTitle')}</h3>
          {report.forms.map((form) => (
            <div key={form.itemId} className="preparation-report-form-block">
              <h4>{form.title}</h4>
              <ul>
                {form.fields.map((field) => (
                  <li key={field.key}>
                    {field.label} — {field.status}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : null}

      <div className="preparation-report-section">
        <h3>{t('reportSourcesTitle')}</h3>
        <ul>
          {report.sources.map((source) => {
            const review = getSourceReviewState(source, report.sourceReviewPolicy);
            const badge =
              review.state === 'stored'
                ? t('checklistSourceVerifiedBadge')
                : t('checklistSourceNeedsReviewBadge');
            return (
              <li key={source.id}>
                {isSafeOfficialSourceUrl(source) ? (
                  <a href={source.url} target="_blank" rel="noopener noreferrer">
                    {source.publisher} · {source.title}
                  </a>
                ) : (
                  <span>
                    {source.publisher} · {source.title}
                  </span>
                )}{' '}
                <span className={`source-review-badge state-${review.state}`}>
                  {badge}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
};
