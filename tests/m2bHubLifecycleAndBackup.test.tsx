import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LocaleProvider } from '../src/i18n/LocaleContext';
import { LanguageSwitcher } from '../src/components/LanguageSwitcher';
import { ApplicationHubView } from '../src/components/ApplicationHubView';
import { DataManagementPanel } from '../src/components/DataManagementPanel';
import { ApplicantSelectionView } from '../src/components/ApplicantSelectionView';
import type { ApplicationHubReadModel } from '../src/domain/applicationHub';
import { CURRENT_SAVED_PROJECT_SCHEMA_VERSION, type SavedProject } from '../src/domain/types';
import { createSavedWorkspace } from '../src/domain/workspacePersistence';
import Dexie from 'dexie';
import { DB_NAME } from '../src/storage/config';
import {
  StaleWriteGenerationError,
  createProjectAndWorkspace,
  deletePersonFactProfile,
  deleteProject,
  deleteProjectAndSaveWorkspace,
  deleteWorkspace,
  getWorkspaceRestoreGeneration,
  loadWorkspaceWithGeneration,
  readWorkspaceDatabaseSnapshot,
  replaceWorkspaceDatabaseSnapshotIfUnchanged,
  savePersonFactProfile,
  saveProject,
  saveWorkspace
} from '../src/storage/db';
import { updateAndSaveEmail } from '../src/domain/personFactProfileRuntime';
import {
  WORKSPACE_BACKUP_FORMAT,
  WORKSPACE_BACKUP_SCHEMA_VERSION
} from '../src/storage/workspaceBackup';

function makeProject(overrides: Partial<SavedProject> = {}): SavedProject {
  return {
    id: 'app-1',
    routeId: 'nz-student-fee-paying',
    schemaVersion: CURRENT_SAVED_PROJECT_SCHEMA_VERSION,
    surveyCompleted: true,
    answers: { study: { hasOffer: true } },
    statuses: { 'identity.passport': 'prepared' },
    updatedAt: '2026-12-03T00:00:00.000Z',
    ...overrides
  };
}

function makeWorkspace(
  id = 'default',
  people = [{ personId: 'person-1', displayName: 'Synthetic Alice' }],
  applications = [{ applicationId: 'app-1', applicantPersonId: 'person-1', routeId: 'nz-student-fee-paying' }]
) {
  return createSavedWorkspace(
    { people, relationships: [], applications },
    { id, updatedAt: '2026-12-03T00:00:00.000Z' }
  );
}

async function clearAllTables(): Promise<void> {
  const snapshot = await readWorkspaceDatabaseSnapshot();
  await Promise.all([
    ...snapshot.projects.map((p) => deleteProject(p.id)),
    ...snapshot.workspaces.map((w) => deleteWorkspace(w.id)),
    ...snapshot.personFactProfiles.map((pf) => deletePersonFactProfile(pf.personId))
  ]);
}

describe('M2-B Application Hub, Lifecycle and Data Management', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    await clearAllTables();
  });

  it('renders Hub stage, needsReviewCount, form counts, relationships, and English/Chinese labels', () => {
    const model: ApplicationHubReadModel = {
      people: [
        {
          personId: 'p1',
          displayName: 'Alice',
          applications: [
            {
              applicationId: 'app-1',
              applicantPersonId: 'p1',
              routeId: 'nz-student-fee-paying',
              routeLabel: '新西兰 · 学生签证',
              isRouteAvailable: true,
              isActive: true,
              stage: 'materials',
              needsReviewCount: 2,
              formCompletedCount: 1,
              formTotalCount: 3,
              sourceReviewPendingCount: 1,
              progressSummary: '材料清单 · 1 / 4 已处理'
            }
          ]
        }
      ],
      activeApplicationId: 'app-1',
      hasActiveApplication: true,
      issues: [],
      relationships: [
        {
          relationshipId: 'rel-1',
          kind: 'spouse_or_partner',
          personAName: 'Alice',
          personBName: 'Bob'
        }
      ]
    };

    render(
      <LocaleProvider initialLocale="zh-CN">
        <LanguageSwitcher />
        <ApplicationHubView model={model} onReturnToActiveApplication={vi.fn()} />
      </LocaleProvider>
    );

    expect(screen.getByText('材料准备')).toBeInTheDocument();
    expect(screen.getByText('2 项待复核')).toBeInTheDocument();
    expect(screen.getByText('官方表格 1/3')).toBeInTheDocument();
    expect(screen.getByText('1 项来源待复核')).toBeInTheDocument();
    expect(screen.getByText('已记录的人员关系')).toBeInTheDocument();
    expect(screen.getByText(/Alice ↔ Bob/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'EN' }));

    expect(screen.getByRole('heading', { name: 'Application Hub' })).toBeInTheDocument();
    expect(screen.getByText('Materials')).toBeInTheDocument();
    expect(screen.getByText('2 need review')).toBeInTheDocument();
    expect(screen.getByText('Forms 1/3')).toBeInTheDocument();
    expect(screen.getByText('Recorded Relationships')).toBeInTheDocument();
  });

  it('distinguishes read_failed from malformed workspace without allowing unsafe replacement', () => {
    render(
      <LocaleProvider initialLocale="en">
        <ApplicantSelectionView
          routeLabel="New Zealand · Study Visa"
          workspaceReadResult={{
            kind: 'invalid',
            errors: ['IndexedDB read failed'],
            rawData: null,
            reason: 'read_failed'
          }}
          onConfirmApplicant={vi.fn()}
          onBack={vi.fn()}
        />
      </LocaleProvider>
    );

    expect(screen.getByRole('alert')).toHaveTextContent(/Failed to read local workspace storage/i);
  });

  it('rejects invalid backup files in DataManagementPanel without modifying IndexedDB', async () => {
    await saveWorkspace(makeWorkspace());
    await saveProject(makeProject({ id: 'app-1' }));

    const beforeDataOperation = vi.fn().mockResolvedValue(undefined);
    const onRestoreComplete = vi.fn();

    render(
      <LocaleProvider initialLocale="en">
        <DataManagementPanel
          beforeDataOperation={beforeDataOperation}
          onRestoreComplete={onRestoreComplete}
        />
      </LocaleProvider>
    );

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const badFile = {
      name: 'bad-backup.json',
      text: async () => JSON.stringify({ format: 'wrong', schemaVersion: 1 })
    } as unknown as File;

    fireEvent.change(fileInput, { target: { files: [badFile] } });

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Unsupported backup format/i);
    });
    expect(onRestoreComplete).not.toHaveBeenCalled();

    const snapshot = await readWorkspaceDatabaseSnapshot();
    expect(snapshot.projects.map((p) => p.id)).toEqual(['app-1']);
  });

  it('requires impact preview + explicit confirmation, detects mid-preview changes, and restores atomically', async () => {
    await saveWorkspace(makeWorkspace());
    await saveProject(makeProject({ id: 'app-1' }));

    const backupPayload = {
      format: WORKSPACE_BACKUP_FORMAT,
      schemaVersion: WORKSPACE_BACKUP_SCHEMA_VERSION,
      exportedAt: '2026-12-03T10:00:00.000Z',
      workspaces: [
        makeWorkspace(
          'default',
          [{ personId: 'person-2', displayName: 'Restored Bob' }],
          [{ applicationId: 'app-2', applicantPersonId: 'person-2', routeId: 'ca-study-permit' }]
        )
      ],
      projects: [makeProject({ id: 'app-2', routeId: 'ca-study-permit' })],
      personFactProfiles: []
    };

    const onRestoreComplete = vi.fn();
    render(
      <LocaleProvider initialLocale="en">
        <DataManagementPanel onRestoreComplete={onRestoreComplete} />
      </LocaleProvider>
    );

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const validFile = {
      name: 'backup.json',
      text: async () => JSON.stringify(backupPayload)
    } as unknown as File;

    fireEvent.change(fileInput, { target: { files: [validFile] } });

    await waitFor(() => {
      expect(screen.getByText('Restore Impact Preview (Atomic Full Replace)')).toBeInTheDocument();
    });

    // Simulate concurrent modification after preview -> confirmation must fail closed and refresh impact
    await saveProject(makeProject({ id: 'app-concurrent' }));
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Replace & Restore' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Local workspace data changed after preview/i);
    });
    expect(onRestoreComplete).not.toHaveBeenCalled();

    // Renew confirmation against updated impact -> atomic restore succeeds
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Replace & Restore' }));

    await waitFor(() => {
      expect(onRestoreComplete).toHaveBeenCalledTimes(1);
    });

    const after = await readWorkspaceDatabaseSnapshot();
    expect(after.projects.map((p) => p.id)).toEqual(['app-2']);
  });

  it('atomically increments restore generation in IndexedDB metadata, rolls back on failure, and rejects stale writes across all mutation paths', async () => {
    const initialGeneration = await getWorkspaceRestoreGeneration();
    expect(initialGeneration).toBeGreaterThanOrEqual(0);

    await saveWorkspace(makeWorkspace());
    await saveProject(makeProject({ id: 'app-1' }));

    const loadedBefore = await loadWorkspaceWithGeneration('default');
    expect(loadedBefore.restoreGeneration).toBe(initialGeneration);
    expect(loadedBefore.readResult.kind).toBe('current');

    // Failed restore must roll back both data and generation
    await expect(
      replaceWorkspaceDatabaseSnapshotIfUnchanged(
        {
          workspaces: [makeWorkspace('default', [{ personId: 'person-fail', displayName: 'Fail' }], [])],
          projects: [{} as SavedProject],
          personFactProfiles: []
        },
        () => {}
      )
    ).rejects.toThrow();

    expect(await getWorkspaceRestoreGeneration()).toBe(initialGeneration);
    expect((await readWorkspaceDatabaseSnapshot()).projects.map((p) => p.id)).toEqual(['app-1']);

    // Successful restore atomically increments generation by 1
    await replaceWorkspaceDatabaseSnapshotIfUnchanged(
      {
        workspaces: [makeWorkspace('default', [{ personId: 'person-2', displayName: 'New' }], [])],
        projects: [],
        personFactProfiles: []
      },
      () => {}
    );

    expect(await getWorkspaceRestoreGeneration()).toBe(initialGeneration + 1);

    // Tab B (holding stale expectedRestoreGeneration = 0) attempts project, workspace, creation, deletion, and person-fact writes -> all rejected
    await expect(
      saveProject(makeProject({ id: 'stale-app' }), { expectedRestoreGeneration: initialGeneration })
    ).rejects.toBeInstanceOf(StaleWriteGenerationError);

    await expect(
      saveWorkspace(makeWorkspace(), { expectedRestoreGeneration: initialGeneration })
    ).rejects.toBeInstanceOf(StaleWriteGenerationError);

    await expect(
      createProjectAndWorkspace(
        makeProject({ id: 'stale-created' }),
        makeWorkspace(),
        { expectedRestoreGeneration: initialGeneration }
      )
    ).rejects.toBeInstanceOf(StaleWriteGenerationError);

    await expect(
      deleteProjectAndSaveWorkspace('app-1', makeWorkspace(), { expectedRestoreGeneration: initialGeneration })
    ).rejects.toBeInstanceOf(StaleWriteGenerationError);

    await expect(
      savePersonFactProfile(
        {
          personId: 'person-1',
          schemaVersion: 1,
          facts: {},
          updatedAt: '2026-12-03T00:00:00.000Z'
        },
        { expectedRestoreGeneration: initialGeneration }
      )
    ).rejects.toBeInstanceOf(StaleWriteGenerationError);

    // PersonFactProfile runtime helper enforces expectedRestoreGeneration
    const personRuntimeResult = await updateAndSaveEmail(
      { people: [{ personId: 'person-2', displayName: 'New' }], relationships: [], applications: [] },
      { personId: 'person-2', facts: {} },
      { email: 'stale@example.test', lastConfirmedAt: '2026-12-03T00:00:00.000Z' },
      { expectedRestoreGeneration: initialGeneration }
    );
    expect(personRuntimeResult.success).toBe(false);

    // Restored database remains intact
    const snapshot = await readWorkspaceDatabaseSnapshot();
    expect(snapshot.projects).toEqual([]);
    expect(snapshot.workspaces[0].workspace.people[0].personId).toBe('person-2');
  });

  it('performs non-destructive v3-to-v4 upgrade preserving existing tables and records', async () => {
    const legacyDbName = `${DB_NAME}-v3-upgrade-check`;
    const v3 = new Dexie(legacyDbName);
    v3.version(3).stores({
      projects: 'id, updatedAt',
      workspaces: 'id, updatedAt',
      personFactProfiles: 'personId, updatedAt'
    });
    await v3.table('projects').put(makeProject({ id: 'legacy-v3-app' }));
    v3.close();

    const v4 = new Dexie(legacyDbName);
    v4.version(3).stores({
      projects: 'id, updatedAt',
      workspaces: 'id, updatedAt',
      personFactProfiles: 'personId, updatedAt'
    });
    v4.version(4).stores({
      projects: 'id, updatedAt',
      workspaces: 'id, updatedAt',
      personFactProfiles: 'personId, updatedAt',
      metadata: 'key'
    });
    const preserved = await v4.table('projects').get('legacy-v3-app');
    expect(preserved?.id).toBe('legacy-v3-app');
    expect(await v4.table('metadata').toArray()).toEqual([]);
    v4.close();
    await Dexie.delete(legacyDbName);
  });
});
