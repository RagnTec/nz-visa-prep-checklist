import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { CURRENT_SAVED_PROJECT_SCHEMA_VERSION, type SavedProject } from '../src/domain/types';
import { DB_NAME } from '../src/storage/config';
import {
  deletePersonFactProfile,
  deleteProject,
  deleteWorkspace,
  loadProject,
  readWorkspaceDatabaseSnapshot,
  replaceWorkspaceDatabaseSnapshotIfUnchanged,
  savePersonFactProfile,
  saveProject,
  saveWorkspace
} from '../src/storage/db';
import { prepareSavedProjectForRead } from '../src/storage/projectMigration';
import { validateSavedProjectShape } from '../src/storage/projectValidation';
import {
  WORKSPACE_BACKUP_FORMAT,
  WORKSPACE_BACKUP_SCHEMA_VERSION,
  WorkspaceBackupValidationError,
  WorkspaceRestoreConfirmationRequiredError,
  WorkspaceRestoreImpactChangedError,
  calculateWorkspaceRestoreImpact,
  exportWorkspaceBackup,
  restoreWorkspaceBackup,
  validateWorkspaceBackup
} from '../src/storage/workspaceBackup';
import { createSavedWorkspace, type SavedWorkspaceReadResult } from '../src/domain/workspacePersistence';
import { createSavedPersonFactProfile } from '../src/domain/personFactsPersistence';
import { buildPreparationFieldKey } from '../src/domain/preparationFieldState';

function makeProject(overrides: Partial<SavedProject> = {}): SavedProject {
  return {
    id: 'app-1',
    routeId: 'nz-student-fee-paying',
    schemaVersion: CURRENT_SAVED_PROJECT_SCHEMA_VERSION,
    surveyCompleted: true,
    answers: { study: { hasOffer: true } },
    statuses: { 'identity.passport': 'prepared' },
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides
  };
}

function makeWorkspace(
  id = 'default',
  people = [{ personId: 'person-1', displayName: 'Synthetic Applicant' }],
  applications = [{ applicationId: 'app-1', applicantPersonId: 'person-1', routeId: 'nz-student-fee-paying' }]
) {
  return createSavedWorkspace(
    { people, relationships: [], applications },
    { id, updatedAt: '2026-12-01T00:00:00.000Z' }
  );
}

function makeProfile(personId = 'person-1', sourceApplicationId?: string) {
  return createSavedPersonFactProfile(
    {
      personId,
      facts: {
        email: {
          email: 'synthetic@example.test',
          lastConfirmedAt: '2026-12-01T00:00:00.000Z',
          ...(sourceApplicationId ? { sourceApplicationId } : {})
        }
      }
    },
    { updatedAt: '2026-12-01T00:00:00.000Z' }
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

describe('M1-B persistence, validation and transactional backup', () => {
  beforeEach(async () => {
    await clearAllTables();
  });

  it('preserves Public storage namespace nzVisaPrepChecklist', () => {
    expect(DB_NAME).toBe('nzVisaPrepChecklist');
  });

  describe('project validation and migration compatibility', () => {
    it('loads supported legacy v6 projects without fabricating inactiveChecklistState', () => {
      const legacy = makeProject({ schemaVersion: 6, routeId: undefined });
      const read = prepareSavedProjectForRead(legacy);
      expect(read.kind).toBe('current');
      if (read.kind === 'current') {
        expect(read.project.schemaVersion).toBe(7);
        expect(read.project.routeId).toBe('nz-student-fee-paying');
        expect(read.project.inactiveChecklistState).toBeUndefined();
      }
    });

    it('preserves needs_review, inactiveChecklistState, memo, and sourceItemId through save/load round-trip', async () => {
      const fieldKey = buildPreparationFieldKey('application.form', 'sponsorName');
      const project = makeProject({
        statuses: { 'funding.sponsorBank': 'needs_review' },
        preparationFieldStatuses: {
          [fieldKey]: {
            status: 'needs_review',
            sourceItemId: 'funding.sponsorBank',
            memo: 'verify sponsor bank dates'
          }
        },
        inactiveChecklistState: {
          itemIds: ['optional.item'],
          fieldKeys: [buildPreparationFieldKey('application.form', 'optionalField')]
        }
      });

      await saveProject(project);
      const loaded = await loadProject(project.id);
      expect(loaded?.kind).toBe('current');
      if (loaded?.kind === 'current') {
        expect(loaded.project.statuses['funding.sponsorBank']).toBe('needs_review');
        expect(loaded.project.preparationFieldStatuses?.[fieldKey]).toEqual({
          status: 'needs_review',
          sourceItemId: 'funding.sponsorBank',
          memo: 'verify sponsor bank dates'
        });
        expect(loaded.project.inactiveChecklistState).toEqual({
          itemIds: ['optional.item'],
          fieldKeys: [buildPreparationFieldKey('application.form', 'optionalField')]
        });
      }
    });

    it('rejects malformed project shapes and distinguishes future schemas', () => {
      expect(validateSavedProjectShape(makeProject({ id: ' padded ' })).valid).toBe(false);
      expect(validateSavedProjectShape(makeProject({ id: '   ' })).valid).toBe(false);
      expect(validateSavedProjectShape(makeProject({ routeId: ' nz-student-fee-paying ' })).valid).toBe(false);
      expect(validateSavedProjectShape(makeProject({ routeId: '   ' })).valid).toBe(false);
      expect(validateSavedProjectShape(makeProject()).valid).toBe(true);
      expect(
        validateSavedProjectShape(
          makeProject({
            preparationFieldStatuses: { invalidKeyWithoutSeparator: { status: 'prepared' } }
          })
        ).valid
      ).toBe(false);
      expect(
        validateSavedProjectShape(
          makeProject({
            inactiveChecklistState: { itemIds: ['a'], fieldKeys: ['bad-field-key'] }
          })
        ).valid
      ).toBe(false);
      expect(validateSavedProjectShape(makeProject({ updatedAt: 'not-iso' })).valid).toBe(false);

      const future = prepareSavedProjectForRead(makeProject({ schemaVersion: 99 }));
      expect(future.kind).toBe('future');
    });

    it('supports explicit read_failed reason on SavedWorkspaceReadResult', () => {
      const readFailed: SavedWorkspaceReadResult = {
        kind: 'invalid',
        errors: ['IndexedDB read failed'],
        rawData: null,
        reason: 'read_failed'
      };
      expect(readFailed.reason).toBe('read_failed');
    });
  });

  describe('transactional workspace backup and restore', () => {
    it('exports a consistent v1 snapshot and validates referential integrity', async () => {
      const ws = makeWorkspace();
      const project = makeProject();
      const profile = makeProfile('person-1', 'app-1');

      await saveWorkspace(ws);
      await saveProject(project);
      await savePersonFactProfile(profile);

      const backup = await exportWorkspaceBackup(undefined, () => '2026-12-01T12:00:00.000Z');
      expect(backup.format).toBe(WORKSPACE_BACKUP_FORMAT);
      expect(backup.schemaVersion).toBe(WORKSPACE_BACKUP_SCHEMA_VERSION);
      expect(backup.exportedAt).toBe('2026-12-01T12:00:00.000Z');
      expect(backup.workspaces).toHaveLength(1);
      expect(backup.projects).toHaveLength(1);
      expect(backup.personFactProfiles).toHaveLength(1);

      const validation = validateWorkspaceBackup(backup);
      expect(validation.ok).toBe(true);
    });

    it('rejects backups with broken referential integrity or unregistered candidate routes without writes', async () => {
      const existingProject = makeProject({ id: 'existing-app' });
      await saveProject(existingProject);

      const orphanedProfileBackup = {
        format: WORKSPACE_BACKUP_FORMAT,
        schemaVersion: WORKSPACE_BACKUP_SCHEMA_VERSION,
        exportedAt: '2026-12-01T12:00:00.000Z',
        workspaces: [makeWorkspace()],
        projects: [makeProject()],
        personFactProfiles: [makeProfile('ghost-person')]
      };
      expect(validateWorkspaceBackup(orphanedProfileBackup).ok).toBe(false);

      const unregisteredRouteBackup = {
        format: WORKSPACE_BACKUP_FORMAT,
        schemaVersion: WORKSPACE_BACKUP_SCHEMA_VERSION,
        exportedAt: '2026-12-01T12:00:00.000Z',
        workspaces: [
          makeWorkspace(
            'default',
            [{ personId: 'person-1', displayName: 'Synthetic Applicant' }],
            [{ applicationId: 'app-unregistered', applicantPersonId: 'person-1', routeId: 'unregistered-future-route' }]
          )
        ],
        projects: [makeProject({ id: 'app-unregistered', routeId: 'unregistered-future-route' })],
        personFactProfiles: []
      };

      const routeValidation = validateWorkspaceBackup(unregisteredRouteBackup);
      expect(routeValidation.ok).toBe(false);
      if (!routeValidation.ok) {
        expect(routeValidation.unsupportedRouteIds).toEqual(['unregistered-future-route']);
      }

      const emptyImpact = calculateWorkspaceRestoreImpact(
        { workspaces: [], projects: [], personFactProfiles: [] },
        { workspaces: [], projects: [], personFactProfiles: [] }
      );
      await expect(
        restoreWorkspaceBackup(unregisteredRouteBackup, {
          confirmedReplace: true,
          expectedImpact: emptyImpact
        })
      ).rejects.toBeInstanceOf(WorkspaceBackupValidationError);

      // Existing local data remains completely untouched
      const after = await readWorkspaceDatabaseSnapshot();
      expect(after.projects.map((p) => p.id)).toEqual(['existing-app']);
    });

    it('restores newly supported preparation routes while rejecting guide-only routes as preparation workspaces', async () => {
      const guideOnlyBackup = {
        format: WORKSPACE_BACKUP_FORMAT,
        schemaVersion: WORKSPACE_BACKUP_SCHEMA_VERSION,
        exportedAt: '2026-12-01T12:00:00.000Z',
        workspaces: [
          makeWorkspace(
            'default',
            [{ personId: 'person-1', displayName: 'Guide-Only Applicant' }],
            [{ applicationId: 'app-j1', applicantPersonId: 'person-1', routeId: 'us-j1-exchange-visitor' }]
          )
        ],
        projects: [makeProject({ id: 'app-j1', routeId: 'us-j1-exchange-visitor' })],
        personFactProfiles: []
      };

      const guideOnlyValidation = validateWorkspaceBackup(guideOnlyBackup);
      expect(guideOnlyValidation.ok).toBe(false);
      if (!guideOnlyValidation.ok) {
        expect(guideOnlyValidation.unsupportedRouteIds).toEqual(['us-j1-exchange-visitor']);
      }

      const supportedNewRouteBackup = {
        format: WORKSPACE_BACKUP_FORMAT,
        schemaVersion: WORKSPACE_BACKUP_SCHEMA_VERSION,
        exportedAt: '2026-12-01T12:00:00.000Z',
        workspaces: [
          makeWorkspace(
            'default',
            [{ personId: 'person-2', displayName: 'UK Visitor Applicant' }],
            [{ applicationId: 'app-uk', applicantPersonId: 'person-2', routeId: 'uk-standard-visitor' }]
          )
        ],
        projects: [makeProject({ id: 'app-uk', routeId: 'uk-standard-visitor' })],
        personFactProfiles: []
      };

      const supportedValidation = validateWorkspaceBackup(supportedNewRouteBackup);
      expect(supportedValidation.ok).toBe(true);
      if (!supportedValidation.ok) return;

      const currentBefore = await readWorkspaceDatabaseSnapshot();
      const confirmedImpact = calculateWorkspaceRestoreImpact(currentBefore, supportedValidation.snapshot);
      await restoreWorkspaceBackup(supportedNewRouteBackup, {
        confirmedReplace: true,
        expectedImpact: confirmedImpact
      });

      const restored = await readWorkspaceDatabaseSnapshot();
      expect(restored.projects.map((p) => ({ id: p.id, routeId: p.routeId }))).toEqual([
        { id: 'app-uk', routeId: 'uk-standard-visitor' }
      ]);
    });

    it('requires explicit replace confirmation, detects stale restore impact, and succeeds after renewed confirmation', async () => {
      const initialWs = makeWorkspace();
      const initialProject = makeProject({ id: 'app-1' });
      await saveWorkspace(initialWs);
      await saveProject(initialProject);

      const incomingBackup = {
        format: WORKSPACE_BACKUP_FORMAT,
        schemaVersion: WORKSPACE_BACKUP_SCHEMA_VERSION,
        exportedAt: '2026-12-01T12:00:00.000Z',
        workspaces: [
          makeWorkspace(
            'default',
            [{ personId: 'person-2', displayName: 'Restored Applicant' }],
            [{ applicationId: 'app-2', applicantPersonId: 'person-2', routeId: 'ca-study-permit' }]
          )
        ],
        projects: [makeProject({ id: 'app-2', routeId: 'ca-study-permit' })],
        personFactProfiles: [makeProfile('person-2', 'app-2')]
      };

      const validated = validateWorkspaceBackup(incomingBackup);
      expect(validated.ok).toBe(true);
      if (!validated.ok) return;

      const currentBefore = await readWorkspaceDatabaseSnapshot();
      const initialImpact = calculateWorkspaceRestoreImpact(currentBefore, validated.snapshot);
      expect(initialImpact.projects).toEqual({
        current: 1,
        incoming: 1,
        added: 1,
        removed: 1,
        overwritten: 0
      });

      // Missing explicit confirmation fails closed
      await expect(
        restoreWorkspaceBackup(incomingBackup, {
          confirmedReplace: false,
          expectedImpact: initialImpact
        })
      ).rejects.toBeInstanceOf(WorkspaceRestoreConfirmationRequiredError);

      // Edit existing record in-place with identical record counts -> fingerprint detects change and aborts before writes
      await saveProject(
        makeProject({
          id: 'app-1',
          statuses: { 'identity.passport': 'needs_review' },
          updatedAt: '2026-12-01T00:05:00.000Z'
        })
      );
      await expect(
        restoreWorkspaceBackup(incomingBackup, {
          confirmedReplace: true,
          expectedImpact: initialImpact
        })
      ).rejects.toBeInstanceOf(WorkspaceRestoreImpactChangedError);

      const afterSameCountReject = await readWorkspaceDatabaseSnapshot();
      expect(afterSameCountReject.projects).toHaveLength(1);
      expect(afterSameCountReject.projects[0].statuses['identity.passport']).toBe('needs_review');

      // Mutate local state count as well -> stale confirmation fails closed
      await saveProject(makeProject({ id: 'app-extra' }));
      await expect(
        restoreWorkspaceBackup(incomingBackup, {
          confirmedReplace: true,
          expectedImpact: initialImpact
        })
      ).rejects.toBeInstanceOf(WorkspaceRestoreImpactChangedError);

      // Recalculate impact and confirm -> atomic replace succeeds
      const renewedImpact = calculateWorkspaceRestoreImpact(
        await readWorkspaceDatabaseSnapshot(),
        validated.snapshot
      );
      expect(renewedImpact.projects.current).toBe(2);
      expect(renewedImpact.projects.removed).toBe(2);

      await restoreWorkspaceBackup(incomingBackup, {
        confirmedReplace: true,
        expectedImpact: renewedImpact
      });

      const afterRestore = await readWorkspaceDatabaseSnapshot();
      expect(afterRestore.projects.map((p) => p.id)).toEqual(['app-2']);
      expect(afterRestore.workspaces.map((w) => w.id)).toEqual(['default']);
      expect(afterRestore.personFactProfiles.map((pf) => pf.personId)).toEqual(['person-2']);
    });

    it('rolls back all three tables when atomic replacement fails mid-transaction', async () => {
      await saveWorkspace(makeWorkspace('keep-ws'));
      await saveProject(makeProject({ id: 'keep-me' }));
      await savePersonFactProfile(makeProfile('person-1'));
      const backup = {
        format: WORKSPACE_BACKUP_FORMAT,
        schemaVersion: WORKSPACE_BACKUP_SCHEMA_VERSION,
        exportedAt: '2026-12-01T12:00:00.000Z',
        workspaces: [makeWorkspace()],
        projects: [makeProject({ id: 'app-1' })],
        personFactProfiles: []
      };
      const validated = validateWorkspaceBackup(backup);
      expect(validated.ok).toBe(true);
      if (!validated.ok) return;

      const impact = calculateWorkspaceRestoreImpact(
        await readWorkspaceDatabaseSnapshot(),
        validated.snapshot
      );

      await expect(
        restoreWorkspaceBackup(backup, {
          confirmedReplace: true,
          expectedImpact: impact,
          replaceSnapshotIfUnchanged: async () => {
            throw new Error('Simulated transaction failure');
          }
        })
      ).rejects.toThrow('Simulated transaction failure');

      // Real Dexie transaction via fake-indexeddb: invalid primary key during bulkPut aborts and rolls back clears
      await expect(
        replaceWorkspaceDatabaseSnapshotIfUnchanged(
          {
            workspaces: [makeWorkspace()],
            projects: [{} as SavedProject],
            personFactProfiles: []
          },
          () => {}
        )
      ).rejects.toThrow();

      const afterFailure = await readWorkspaceDatabaseSnapshot();
      expect(afterFailure.workspaces.map((w) => w.id)).toEqual(['keep-ws']);
      expect(afterFailure.projects.map((p) => p.id)).toEqual(['keep-me']);
      expect(afterFailure.personFactProfiles.map((pf) => pf.personId)).toEqual(['person-1']);
    });
  });
});
