import { useState } from 'react';
import type { ApplicantSelection } from '../domain/workspaceApplicationCreation';
import type { SavedWorkspaceReadResult } from '../domain/workspacePersistence';
import { useI18n } from '../i18n/LocaleContext';

interface ApplicantSelectionViewProps {
  readonly routeLabel: string;
  readonly routeDescription?: string;
  readonly officialName?: string;
  readonly workspaceReadResult: SavedWorkspaceReadResult | null;
  readonly onConfirmApplicant: (applicant: ApplicantSelection) => Promise<void>;
  readonly onBack: () => void;
  readonly errorMessage?: string | null;
}

function generatePersonId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `person-${crypto.randomUUID()}`;
  }
  return `person-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function ApplicantSelectionView({
  routeLabel,
  routeDescription,
  officialName,
  workspaceReadResult,
  onConfirmApplicant,
  onBack,
  errorMessage
}: ApplicantSelectionViewProps) {
  const { locale, t } = useI18n();
  const isInvalid = workspaceReadResult?.kind === 'invalid';
  const isReadFailed = workspaceReadResult?.kind === 'invalid' && workspaceReadResult.reason === 'read_failed';
  const isFuture = workspaceReadResult?.kind === 'future';
  const people =
    workspaceReadResult?.kind === 'current' || workspaceReadResult?.kind === 'empty'
      ? workspaceReadResult.workspace.people
      : [];

  const [selectionMode, setSelectionMode] = useState<'existing' | 'new'>(
    people.length > 0 ? 'existing' : 'new'
  );
  const [selectedPersonId, setSelectedPersonId] = useState<string>(
    people[0]?.personId ?? ''
  );
  const [newPersonName, setNewPersonName] = useState<string>('');
  const [localValidation, setLocalValidation] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (isInvalid) {
    return (
      <section className="applicant-card">
        <h2>{t('applicantSelectTitle')}</h2>
        <div className="route-badge">{t('applicantRoutePrefix')}{routeLabel}{officialName ? `（${officialName}）` : ''}</div>
        <p className="warning" role="alert">
          {isReadFailed ? t('applicantWorkspaceReadFailed') : t('applicantWorkspaceInvalid')}
        </p>
        <div className="actions">
          <button type="button" className="secondary" onClick={onBack}>
            {t('applicantBackToRoutes')}
          </button>
        </div>
      </section>
    );
  }

  if (isFuture) {
    return (
      <section className="applicant-card">
        <h2>{t('applicantSelectTitle')}</h2>
        <div className="route-badge">{t('applicantRoutePrefix')}{routeLabel}{officialName ? `（${officialName}）` : ''}</div>
        <p className="warning" role="alert">
          {locale === 'en'
            ? t('applicantWorkspaceFuture')
            : `此本地工作区由较新版本创建（版本 ${workspaceReadResult.schemaVersion}），当前版本无法在此工作区创建新申请。`}
        </p>
        <div className="actions">
          <button type="button" className="secondary" onClick={onBack}>
            {t('applicantBackToRoutes')}
          </button>
        </div>
      </section>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalValidation(null);

    let applicant: ApplicantSelection;

    if (selectionMode === 'existing') {
      if (!selectedPersonId) {
        setLocalValidation(t('applicantSelectExistingError'));
        return;
      }
      applicant = { kind: 'existing', personId: selectedPersonId };
    } else {
      const trimmedName = newPersonName.trim();
      if (!trimmedName) {
        setLocalValidation(t('hubPersonNameRequired'));
        return;
      }
      applicant = {
        kind: 'new',
        person: {
          personId: generatePersonId(),
          displayName: trimmedName
        }
      };
    }

    try {
      setSubmitting(true);
      await onConfirmApplicant(applicant);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="applicant-card">
      <h2>{t('applicantSelectTitle')}</h2>
      <div className="route-badge">{t('applicantRoutePrefix')}{routeLabel}{officialName ? `（${officialName}）` : ''}</div>
      {routeDescription ? <p className="route-option-desc">{routeDescription}</p> : null}

      {errorMessage ? (
        <p className="warning" role="alert">
          {errorMessage}
        </p>
      ) : null}

      {localValidation ? (
        <p className="warning" role="alert">
          {localValidation}
        </p>
      ) : null}

      <form onSubmit={handleSubmit}>
        {people.length > 0 ? (
          <div className="applicant-section">
            <h3>{t('applicantChooseSection')}</h3>
            <div className="people-options">
              <label className="person-option-label">
                <input
                  type="radio"
                  name="applicantMode"
                  value="existing"
                  checked={selectionMode === 'existing'}
                  onChange={() => {
                    setSelectionMode('existing');
                    setLocalValidation(null);
                  }}
                />
                <span>{t('applicantModeExisting')}</span>
              </label>

              {selectionMode === 'existing' ? (
                <div style={{ marginLeft: '1.8rem', display: 'grid', gap: '.5rem' }}>
                  {people.map((person) => (
                    <label key={person.personId} className="person-option-label">
                      <input
                        type="radio"
                        name="existingPerson"
                        value={person.personId}
                        checked={selectedPersonId === person.personId}
                        onChange={() => {
                          setSelectedPersonId(person.personId);
                          setLocalValidation(null);
                        }}
                      />
                      <span>{person.displayName}</span>
                    </label>
                  ))}
                </div>
              ) : null}

              <label className="person-option-label">
                <input
                  type="radio"
                  name="applicantMode"
                  value="new"
                  checked={selectionMode === 'new'}
                  onChange={() => {
                    setSelectionMode('new');
                    setLocalValidation(null);
                  }}
                />
                <span>{t('applicantModeNew')}</span>
              </label>
            </div>
          </div>
        ) : null}

        {selectionMode === 'new' ? (
          <div className="applicant-section">
            <h3>{people.length === 0 ? t('applicantFirstPersonTitle') : t('applicantNewPersonTitle')}</h3>
            <p style={{ color: '#52666d', fontSize: '.9rem', margin: '.25rem 0 .75rem' }}>
              {people.length === 0 ? t('applicantFirstPersonPrompt') : t('applicantNewPersonPrompt')}
            </p>
            <input
              type="text"
              className="new-person-input"
              placeholder={t('hubPersonPlaceholder')}
              value={newPersonName}
              onChange={(e) => {
                setNewPersonName(e.target.value);
                setLocalValidation(null);
              }}
              disabled={submitting}
              autoFocus
            />
          </div>
        ) : null}

        <div className="actions">
          <button type="submit" disabled={submitting}>
            {submitting ? t('applicantSubmitting') : t('applicantCreateAndStart')}
          </button>
          <button type="button" className="secondary" onClick={onBack} disabled={submitting}>
            {t('applicantBackToRoutes')}
          </button>
        </div>
      </form>
    </section>
  );
}
