import { useState } from 'react';
import type { ApplicationHubReadModel } from '../domain/applicationHub';
import { useI18n } from '../i18n/LocaleContext';
import { DataManagementPanel } from './DataManagementPanel';

export interface ApplicationHubViewProps {
  readonly model: ApplicationHubReadModel;
  readonly onBack?: () => void;
  readonly onReturnToActiveApplication?: () => void;
  readonly onNavigateHome?: () => void;
  readonly onOpenApplication?: (applicationId: string) => void;
  readonly onCreateApplicationForPerson?: (personId: string) => void;
  readonly onCreatePerson?: (displayName: string) => Promise<void> | void;
  readonly onDeleteApplication?: (applicationId: string) => void;
  readonly openingApplicationId?: string | null;
  readonly deletingApplicationId?: string | null;
  readonly isCreatingPerson?: boolean;
  readonly errorMessage?: string | null;
  readonly beforeDataOperation?: () => Promise<void>;
  readonly onRestoreComplete?: () => Promise<void> | void;
}

export function ApplicationHubView({
  model,
  onBack,
  onReturnToActiveApplication,
  onNavigateHome,
  onOpenApplication,
  onCreateApplicationForPerson,
  onCreatePerson,
  onDeleteApplication,
  openingApplicationId,
  deletingApplicationId,
  isCreatingPerson = false,
  errorMessage,
  beforeDataOperation,
  onRestoreComplete
}: ApplicationHubViewProps) {
  const { locale, t } = useI18n();
  const { people, issues, hasActiveApplication, relationships } = model;
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);
  const [isAddingPerson, setIsAddingPerson] = useState(false);
  const [newPersonName, setNewPersonName] = useState('');
  const [addPersonError, setAddPersonError] = useState<string | null>(null);

  const formatRelationshipKind = (kind: 'spouse_or_partner' | 'parent_child' | 'guardian_dependent') => {
    switch (kind) {
      case 'spouse_or_partner': return t('relSpouseOrPartner');
      case 'parent_child': return t('relParentChild');
      case 'guardian_dependent': return t('relGuardianDependent');
    }
  };

  return (
    <section className="hub-card">
      <div className="hub-header">
        <div className="hub-header-title-group" style={{ display: 'flex', alignItems: 'center', gap: '.75rem', flexWrap: 'wrap' }}>
          {onNavigateHome ? (
            <button
              type="button"
              className="secondary hub-home-btn"
              onClick={onNavigateHome}
              aria-label={t('hubHomeAria')}
            >
              {t('hubHomeBtn')}
            </button>
          ) : null}
          <div>
            <h2 style={{ margin: 0 }}>{t('hubTitle')}</h2>
            <p style={{ margin: 0, color: '#4b6269', fontSize: '0.95rem' }}>
              {t('hubSubtitle')}
            </p>
          </div>
        </div>
        <div className="hub-header-actions" style={{ display: 'flex', gap: '.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          {onCreatePerson && !isAddingPerson ? (
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setIsAddingPerson(true);
                setAddPersonError(null);
                setNewPersonName('');
              }}
            >
              {t('hubAddPerson')}
            </button>
          ) : null}
          {hasActiveApplication && onReturnToActiveApplication ? (
            <button type="button" className="secondary" onClick={onReturnToActiveApplication}>
              {t('hubReturnActive')}
            </button>
          ) : hasActiveApplication && onBack ? (
            <button type="button" className="secondary" onClick={onBack}>
              {t('hubReturnActive')}
            </button>
          ) : null}
        </div>
      </div>

      {isAddingPerson ? (
        <div className="hub-add-person-card">
          <h4 style={{ margin: '0 0 .5rem 0', color: '#1f2933' }}>{t('hubAddPersonTitle')}</h4>
          <p style={{ color: '#52666d', fontSize: '.9rem', margin: '0 0 .75rem 0' }}>
            {t('hubAddPersonPrompt')}
          </p>
          <input
            type="text"
            className="new-person-input"
            placeholder={t('hubPersonPlaceholder')}
            value={newPersonName}
            onChange={(e) => {
              setNewPersonName(e.target.value);
              setAddPersonError(null);
            }}
            disabled={isCreatingPerson}
            autoFocus
          />
          {addPersonError ? (
            <p className="warning" role="alert" style={{ margin: '.5rem 0' }}>
              {addPersonError}
            </p>
          ) : null}
          <div style={{ display: 'flex', gap: '.5rem', marginTop: '.75rem' }}>
            <button
              type="button"
              disabled={isCreatingPerson}
              onClick={async () => {
                const trimmed = newPersonName.trim();
                if (!trimmed) {
                  setAddPersonError(t('hubPersonNameRequired'));
                  return;
                }
                if (onCreatePerson) {
                  await onCreatePerson(trimmed);
                  setIsAddingPerson(false);
                  setNewPersonName('');
                }
              }}
            >
              {isCreatingPerson ? t('hubCreatingPerson') : t('hubCreateAndSelectRoute')}
            </button>
            <button
              type="button"
              className="secondary"
              disabled={isCreatingPerson}
              onClick={() => {
                setIsAddingPerson(false);
                setNewPersonName('');
                setAddPersonError(null);
              }}
            >
              {t('hubCancel')}
            </button>
          </div>
        </div>
      ) : null}

      {errorMessage ? (
        <div role="alert" className="hub-error-alert">
          <p>{errorMessage}</p>
        </div>
      ) : null}

      {issues.length > 0 ? (
        <div role="alert" className="warning" style={{ marginBottom: '1.25rem' }}>
          <p>{t('hubIssuesWarning')}</p>
        </div>
      ) : null}

      <div className="hub-people-list">
        {people.map((person) => (
          <div key={person.personId} className="hub-person-section">
            <div className="hub-person-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '.75rem' }}>
              <h3 className="hub-person-title" style={{ margin: 0 }}>{person.displayName}</h3>
              {onCreateApplicationForPerson ? (
                <button
                  type="button"
                  className="secondary small-btn"
                  onClick={() => onCreateApplicationForPerson(person.personId)}
                >
                  {t('hubAddApplication')}
                </button>
              ) : null}
            </div>

            {person.applications.length === 0 ? (
              <p className="hub-empty-state">{t('hubNoApplications')}</p>
            ) : (
              <div className="hub-application-list">
                {person.applications.map((app) => (
                  <div
                    key={app.applicationId}
                    className={`hub-application-card${app.isActive ? ' active' : ''}`}
                  >
                    <div className="hub-application-card-main">
                      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '.4rem' }}>
                        <span className="hub-application-title">{app.routeLabel}</span>
                        {app.officialName ? (
                          <span className="hub-application-official">{app.officialName}</span>
                        ) : null}
                        {app.isActive ? (
                          <span className="hub-active-chip">{t('hubActiveChip')}</span>
                        ) : null}
                        {app.stage ? (
                          <span className="hub-stage-chip">{t(`stage_${app.stage}`)}</span>
                        ) : null}
                        {(app.needsReviewCount ?? 0) > 0 ? (
                          <span className="hub-review-chip">
                            {locale === 'en'
                              ? `${app.needsReviewCount} need review`
                              : `${app.needsReviewCount} 项待复核`}
                          </span>
                        ) : null}
                        {!app.isRouteAvailable ? (
                          <span className="hub-unavailable-badge">{t('hubUnavailableRoute')}</span>
                        ) : null}
                      </div>

                      {(app.progressSummary || app.formattedUpdatedAt || (app.formTotalCount ?? 0) > 0 || (app.sourceReviewPendingCount ?? 0) > 0) ? (
                        <div className="hub-application-meta">
                          {app.progressSummary ? (
                            <span className="hub-application-progress">{app.progressSummary}</span>
                          ) : null}
                          {(app.formTotalCount ?? 0) > 0 ? (
                            <>
                              {app.progressSummary ? <span className="hub-application-meta-sep" aria-hidden="true">·</span> : null}
                              <span className="hub-application-forms">
                                {locale === 'en'
                                  ? `Forms ${app.formCompletedCount ?? 0}/${app.formTotalCount}`
                                  : `官方表格 ${app.formCompletedCount ?? 0}/${app.formTotalCount}`}
                              </span>
                            </>
                          ) : null}
                          {(app.sourceReviewPendingCount ?? 0) > 0 ? (
                            <>
                              <span className="hub-application-meta-sep" aria-hidden="true">·</span>
                              <span className="hub-application-sources">
                                {locale === 'en'
                                  ? `${app.sourceReviewPendingCount} sources need review`
                                  : `${app.sourceReviewPendingCount} 项来源待复核`}
                              </span>
                            </>
                          ) : null}
                          {app.formattedUpdatedAt ? (
                            <>
                              {(app.progressSummary || (app.formTotalCount ?? 0) > 0 || (app.sourceReviewPendingCount ?? 0) > 0) ? (
                                <span className="hub-application-meta-sep" aria-hidden="true">·</span>
                              ) : null}
                              <span className="hub-application-updated">{app.formattedUpdatedAt}</span>
                            </>
                          ) : null}
                        </div>
                      ) : null}
                    </div>

                    <div className="hub-application-actions">
                      {app.isActive && app.isRouteAvailable && onReturnToActiveApplication ? (
                        <button
                          type="button"
                          onClick={onReturnToActiveApplication}
                        >
                          {t('hubReturnToThisApp')}
                        </button>
                      ) : null}

                      {!app.isActive && app.isRouteAvailable && onOpenApplication ? (
                        <button
                          type="button"
                          className="secondary"
                          disabled={Boolean(openingApplicationId || deletingApplicationId || confirmingDeleteId === app.applicationId)}
                          onClick={() => onOpenApplication(app.applicationId)}
                        >
                          {openingApplicationId === app.applicationId ? t('hubOpeningApp') : t('hubOpenApp')}
                        </button>
                      ) : null}

                      {onDeleteApplication ? (
                        <button
                          type="button"
                          className="secondary"
                          disabled={Boolean(openingApplicationId || deletingApplicationId || confirmingDeleteId === app.applicationId)}
                          onClick={() => setConfirmingDeleteId(app.applicationId)}
                        >
                          {deletingApplicationId === app.applicationId ? t('hubDeletingApp') : t('hubDeleteApp')}
                        </button>
                      ) : null}
                    </div>

                    {confirmingDeleteId === app.applicationId && onDeleteApplication ? (
                      <div className="hub-delete-confirm">
                        <p>
                          {app.isActive ? t('hubConfirmDeleteActive') : t('hubConfirmDeleteInactive')}
                        </p>
                        <div style={{ display: 'flex', gap: '.5rem' }}>
                          <button
                            type="button"
                            className="danger small-btn"
                            disabled={deletingApplicationId === app.applicationId}
                            onClick={() => {
                              onDeleteApplication(app.applicationId);
                              setConfirmingDeleteId(null);
                            }}
                          >
                            {deletingApplicationId === app.applicationId ? t('hubDeletingApp') : t('hubConfirmDeleteBtn')}
                          </button>
                          <button
                            type="button"
                            className="secondary small-btn"
                            disabled={deletingApplicationId === app.applicationId}
                            onClick={() => setConfirmingDeleteId(null)}
                          >
                            {t('hubCancel')}
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {relationships && relationships.length > 0 ? (
        <section className="hub-relationships-section" aria-label={t('hubRelationshipsTitle')}>
          <h3>{t('hubRelationshipsTitle')}</h3>
          <p className="hub-relationships-notice">{t('hubRelationshipsNotice')}</p>
          <ul className="hub-relationships-list">
            {relationships.map((rel) => (
              <li key={rel.relationshipId}>
                <strong>{formatRelationshipKind(rel.kind)}</strong>: {rel.personAName} ↔ {rel.personBName}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {onRestoreComplete ? (
        <DataManagementPanel
          beforeDataOperation={beforeDataOperation}
          onRestoreComplete={onRestoreComplete}
        />
      ) : null}
    </section>
  );
}
