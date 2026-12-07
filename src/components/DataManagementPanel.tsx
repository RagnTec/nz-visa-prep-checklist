import React, { useState } from 'react';
import {
  calculateWorkspaceRestoreImpact,
  exportWorkspaceBackup,
  restoreWorkspaceBackup,
  validateWorkspaceBackup,
  WorkspaceBackupValidationError,
  WorkspaceRestoreImpactChangedError,
  type WorkspaceRestoreImpact
} from '../storage/workspaceBackup';
import { readWorkspaceDatabaseSnapshot } from '../storage/db';
import { downloadTextFile } from '../domain/fileDownload';
import { useI18n } from '../i18n/LocaleContext';

export interface DataManagementPanelProps {
  readonly beforeDataOperation?: () => Promise<void>;
  readonly onRestoreComplete?: () => Promise<void> | void;
}

interface PendingRestoreState {
  readonly rawPayload: unknown;
  readonly impact: WorkspaceRestoreImpact;
  readonly fileName: string;
}

export const DataManagementPanel: React.FC<DataManagementPanelProps> = ({
  beforeDataOperation,
  onRestoreComplete
}) => {
  const { locale, t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [pendingRestore, setPendingRestore] = useState<PendingRestoreState | null>(null);
  const [confirmedReplace, setConfirmedReplace] = useState(false);

  const handleExportBackup = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setBusy(true);
    try {
      await beforeDataOperation?.();
      const backup = await exportWorkspaceBackup();
      const dateSlug = backup.exportedAt.slice(0, 10);
      downloadTextFile(
        `visahelper-workspace-${dateSlug}.json`,
        JSON.stringify(backup, null, 2),
        'application/json;charset=utf-8'
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : t('dataMgmtInvalidFile'));
    } finally {
      setBusy(false);
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setErrorMessage(null);
    setStatusMessage(null);
    setPendingRestore(null);
    setConfirmedReplace(false);
    setBusy(true);

    try {
      await beforeDataOperation?.();
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const validation = validateWorkspaceBackup(parsed);

      if (!validation.ok) {
        const routeMsg = validation.unsupportedRouteIds?.length
          ? `${t('dataMgmtUnsupportedRoutesPrefix')}${validation.unsupportedRouteIds.join(', ')}. `
          : '';
        setErrorMessage(`${routeMsg}${validation.errors.join(' ')}`);
        return;
      }

      const currentSnapshot = await readWorkspaceDatabaseSnapshot();
      const impact = calculateWorkspaceRestoreImpact(currentSnapshot, validation.snapshot);
      setPendingRestore({
        rawPayload: parsed,
        impact,
        fileName: file.name
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : t('dataMgmtInvalidFile'));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore || !confirmedReplace) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setBusy(true);

    try {
      await beforeDataOperation?.();
      await restoreWorkspaceBackup(pendingRestore.rawPayload, {
        confirmedReplace: true,
        expectedImpact: pendingRestore.impact
      });
      setPendingRestore(null);
      setConfirmedReplace(false);
      setStatusMessage(t('dataMgmtRestoreSuccess'));
      await onRestoreComplete?.();
    } catch (err) {
      if (err instanceof WorkspaceRestoreImpactChangedError) {
        setPendingRestore({
          ...pendingRestore,
          impact: err.actualImpact
        });
        setConfirmedReplace(false);
        setErrorMessage(t('dataMgmtImpactChangedError'));
      } else if (err instanceof WorkspaceBackupValidationError) {
        const routeMsg = err.unsupportedRouteIds.length
          ? `${t('dataMgmtUnsupportedRoutesPrefix')}${err.unsupportedRouteIds.join(', ')}. `
          : '';
        setErrorMessage(`${routeMsg}${err.errors.join(' ')}`);
      } else {
        setErrorMessage(err instanceof Error ? err.message : t('dataMgmtInvalidFile'));
      }
    } finally {
      setBusy(false);
    }
  };

  const impactRows = pendingRestore
    ? [
        { label: t('dataMgmtTableWorkspaces'), row: pendingRestore.impact.workspaces },
        { label: t('dataMgmtTableProjects'), row: pendingRestore.impact.projects },
        { label: t('dataMgmtTableProfiles'), row: pendingRestore.impact.personFactProfiles }
      ]
    : [];

  return (
    <section className="data-management-panel" aria-label={t('dataMgmtTitle')}>
      <div className="data-management-header">
        <h3>{t('dataMgmtTitle')}</h3>
        <p className="data-management-privacy">{t('dataMgmtPrivacyNotice')}</p>
      </div>

      <div className="data-management-actions">
        <button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={() => void handleExportBackup()}
        >
          {t('dataMgmtExportBtn')}
        </button>

        <label className="data-management-file-label">
          <span>{busy && !pendingRestore ? t('dataMgmtValidating') : t('dataMgmtImportLabel')}</span>
          <input
            type="file"
            accept=".json,application/json"
            disabled={busy}
            onChange={(e) => void handleFileChange(e)}
          />
        </label>
      </div>

      {errorMessage ? (
        <div role="alert" className="warning data-management-alert">
          <p>{errorMessage}</p>
        </div>
      ) : null}

      {statusMessage ? (
        <div role="status" className="data-management-status">
          <p>{statusMessage}</p>
        </div>
      ) : null}

      {pendingRestore ? (
        <div className="data-management-preview" role="region" aria-label={t('dataMgmtImpactTitle')}>
          <h4>{t('dataMgmtImpactTitle')}</h4>
          <p className="data-management-file-name">{pendingRestore.fileName}</p>
          <table className="data-management-impact-table">
            <thead>
              <tr>
                <th>{locale === 'en' ? 'Table' : '数据表'}</th>
                <th>{locale === 'en' ? 'Current' : '当前'}</th>
                <th>{locale === 'en' ? 'Backup' : '备份'}</th>
                <th>{locale === 'en' ? 'Added' : '新增'}</th>
                <th>{locale === 'en' ? 'Overwritten' : '替换'}</th>
                <th>{locale === 'en' ? 'Removed' : '移除'}</th>
              </tr>
            </thead>
            <tbody>
              {impactRows.map(({ label, row }) => (
                <tr key={label}>
                  <td>{label}</td>
                  <td>{row.current}</td>
                  <td>{row.incoming}</td>
                  <td>{row.added}</td>
                  <td>{row.overwritten}</td>
                  <td>{row.removed}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <label className="data-management-confirm-check">
            <input
              type="checkbox"
              checked={confirmedReplace}
              disabled={busy}
              onChange={(e) => setConfirmedReplace(e.target.checked)}
            />
            <span>{t('dataMgmtConfirmCheckbox')}</span>
          </label>

          <div className="data-management-preview-actions">
            <button
              type="button"
              className="danger"
              disabled={busy || !confirmedReplace}
              onClick={() => void handleConfirmRestore()}
            >
              {busy ? t('dataMgmtRestoring') : t('dataMgmtConfirmRestoreBtn')}
            </button>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => {
                setPendingRestore(null);
                setConfirmedReplace(false);
                setErrorMessage(null);
              }}
            >
              {t('hubCancel')}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
};
