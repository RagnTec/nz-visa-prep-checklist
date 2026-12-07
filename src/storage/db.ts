import Dexie, { type EntityTable } from 'dexie';
import type { SavedProject } from '../domain/types';
import { DB_NAME } from './config';
import {
  prepareSavedProjectForRead,
  type SavedProjectReadResult
} from './projectMigration';
import {
  prepareSavedWorkspaceForRead,
  type SavedWorkspace,
  type SavedWorkspaceReadResult
} from '../domain/workspacePersistence';
import {
  prepareSavedPersonFactProfileForRead,
  type SavedPersonFactProfile,
  type SavedPersonFactProfileReadResult
} from '../domain/personFactsPersistence';

export interface StorageMetadataRecord {
  readonly key: string;
  readonly value: number;
}

const db = new Dexie(DB_NAME) as Dexie & {
  projects: EntityTable<SavedProject, 'id'>;
  workspaces: EntityTable<SavedWorkspace, 'id'>;
  personFactProfiles: EntityTable<SavedPersonFactProfile, 'personId'>;
  metadata: EntityTable<StorageMetadataRecord, 'key'>;
};

db.version(1).stores({
  projects: 'id, updatedAt'
});

db.version(2).stores({
  projects: 'id, updatedAt',
  workspaces: 'id, updatedAt'
});

db.version(3).stores({
  projects: 'id, updatedAt',
  workspaces: 'id, updatedAt',
  personFactProfiles: 'personId, updatedAt'
});

db.version(4).stores({
  projects: 'id, updatedAt',
  workspaces: 'id, updatedAt',
  personFactProfiles: 'personId, updatedAt',
  metadata: 'key'
});

const RESTORE_GENERATION_META_KEY = 'restoreGeneration';

export interface WriteAuthorityOptions {
  readonly expectedRestoreGeneration?: number;
}

export class StaleWriteGenerationError extends Error {
  readonly expectedGeneration: number;
  readonly actualGeneration: number;

  constructor(expectedGeneration: number, actualGeneration: number) {
    super(
      `Stale write rejected: expected restore generation ${expectedGeneration}, but current generation is ${actualGeneration}.`
    );
    this.name = 'StaleWriteGenerationError';
    this.expectedGeneration = expectedGeneration;
    this.actualGeneration = actualGeneration;
  }
}

async function readRestoreGenerationInTx(): Promise<number> {
  const record = await db.metadata.get(RESTORE_GENERATION_META_KEY);
  const value = record?.value;
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : 0;
}

export async function getWorkspaceRestoreGeneration(): Promise<number> {
  return db.transaction('r', db.metadata, () => readRestoreGenerationInTx());
}

async function assertWriteAuthorityInTx(options?: WriteAuthorityOptions): Promise<void> {
  if (options?.expectedRestoreGeneration === undefined) return;
  const actual = await readRestoreGenerationInTx();
  if (actual !== options.expectedRestoreGeneration) {
    throw new StaleWriteGenerationError(options.expectedRestoreGeneration, actual);
  }
}

export async function saveProject(
  project: SavedProject,
  options?: WriteAuthorityOptions
): Promise<void> {
  await db.transaction('rw', db.projects, db.metadata, async () => {
    await assertWriteAuthorityInTx(options);
    await db.projects.put(project);
  });
}

export async function loadProject(id = 'default'): Promise<SavedProjectReadResult | undefined> {
  const project = await db.projects.get(id);
  return project ? prepareSavedProjectForRead(project) : undefined;
}

export async function loadProjectWithGeneration(
  id = 'default'
): Promise<{ readonly readResult: SavedProjectReadResult | undefined; readonly restoreGeneration: number }> {
  return db.transaction('r', db.projects, db.metadata, async () => {
    const [project, restoreGeneration] = await Promise.all([
      db.projects.get(id),
      readRestoreGenerationInTx()
    ]);
    return {
      readResult: project ? prepareSavedProjectForRead(project) : undefined,
      restoreGeneration
    };
  });
}

export async function loadProjectById(id: string): Promise<SavedProjectReadResult | undefined> {
  return loadProject(id);
}

export async function deleteProject(
  id = 'default',
  options?: WriteAuthorityOptions
): Promise<void> {
  await db.transaction('rw', db.projects, db.metadata, async () => {
    await assertWriteAuthorityInTx(options);
    await db.projects.delete(id);
  });
}

export async function saveWorkspace(
  workspace: SavedWorkspace,
  options?: WriteAuthorityOptions
): Promise<void> {
  await db.transaction('rw', db.workspaces, db.metadata, async () => {
    await assertWriteAuthorityInTx(options);
    await db.workspaces.put(workspace);
  });
}

export async function loadWorkspace(id = 'default'): Promise<SavedWorkspaceReadResult> {
  const record = await db.workspaces.get(id);
  return prepareSavedWorkspaceForRead(record);
}

export async function loadWorkspaceWithGeneration(
  id = 'default'
): Promise<{ readonly readResult: SavedWorkspaceReadResult; readonly restoreGeneration: number }> {
  return db.transaction('r', db.workspaces, db.metadata, async () => {
    const [record, restoreGeneration] = await Promise.all([
      db.workspaces.get(id),
      readRestoreGenerationInTx()
    ]);
    return {
      readResult: prepareSavedWorkspaceForRead(record),
      restoreGeneration
    };
  });
}

export async function deleteWorkspace(
  id = 'default',
  options?: WriteAuthorityOptions
): Promise<void> {
  await db.transaction('rw', db.workspaces, db.metadata, async () => {
    await assertWriteAuthorityInTx(options);
    await db.workspaces.delete(id);
  });
}

export async function createProjectAndWorkspace(
  project: SavedProject,
  workspace: SavedWorkspace,
  options?: WriteAuthorityOptions
): Promise<void> {
  await db.transaction('rw', db.projects, db.workspaces, db.metadata, async () => {
    await assertWriteAuthorityInTx(options);
    await db.projects.add(project);
    await db.workspaces.put(workspace);
  });
}

export async function deleteProjectAndSaveWorkspace(
  projectId: string,
  workspace: SavedWorkspace,
  options?: WriteAuthorityOptions
): Promise<void> {
  await db.transaction('rw', db.projects, db.workspaces, db.metadata, async () => {
    await assertWriteAuthorityInTx(options);
    await db.projects.delete(projectId);
    await db.workspaces.put(workspace);
  });
}

export async function savePersonFactProfile(
  profile: SavedPersonFactProfile,
  options?: WriteAuthorityOptions
): Promise<void> {
  await db.transaction('rw', db.personFactProfiles, db.metadata, async () => {
    await assertWriteAuthorityInTx(options);
    await db.personFactProfiles.put(profile);
  });
}

export async function loadPersonFactProfile(
  personId: string
): Promise<SavedPersonFactProfileReadResult> {
  const record = await db.personFactProfiles.get(personId);
  return prepareSavedPersonFactProfileForRead(record, personId);
}

export async function deletePersonFactProfile(
  personId: string,
  options?: WriteAuthorityOptions
): Promise<void> {
  await db.transaction('rw', db.personFactProfiles, db.metadata, async () => {
    await assertWriteAuthorityInTx(options);
    await db.personFactProfiles.delete(personId);
  });
}

export interface WorkspaceDatabaseSnapshot {
  readonly workspaces: readonly SavedWorkspace[];
  readonly projects: readonly SavedProject[];
  readonly personFactProfiles: readonly SavedPersonFactProfile[];
}

/** Reads every local workspace table in one consistent transaction without normalizing records. */
export async function readWorkspaceDatabaseSnapshot(): Promise<WorkspaceDatabaseSnapshot> {
  return db.transaction('r', db.projects, db.workspaces, db.personFactProfiles, async () => {
    const [workspaces, projects, personFactProfiles] = await Promise.all([
      db.workspaces.toArray(),
      db.projects.toArray(),
      db.personFactProfiles.toArray()
    ]);
    return { workspaces, projects, personFactProfiles };
  });
}

/**
 * Atomically replaces all three local workspace tables in a single Dexie transaction.
 * If any write fails, Dexie rolls back the entire transaction so no partial write persists.
 */
export async function replaceWorkspaceDatabaseSnapshot(
  snapshot: WorkspaceDatabaseSnapshot
): Promise<void> {
  await db.transaction('rw', db.projects, db.workspaces, db.personFactProfiles, db.metadata, async () => {
    await db.projects.clear();
    await db.workspaces.clear();
    await db.personFactProfiles.clear();
    if (snapshot.projects.length > 0) {
      await db.projects.bulkPut([...snapshot.projects]);
    }
    if (snapshot.workspaces.length > 0) {
      await db.workspaces.bulkPut([...snapshot.workspaces]);
    }
    if (snapshot.personFactProfiles.length > 0) {
      await db.personFactProfiles.bulkPut([...snapshot.personFactProfiles]);
    }
    const currentGen = await readRestoreGenerationInTx();
    await db.metadata.put({ key: RESTORE_GENERATION_META_KEY, value: currentGen + 1 });
  });
}

/**
 * Reads the current snapshot, invokes a synchronous assertion against it, and atomically
 * replaces all three workspace tables and increments the restore generation within one
 * Dexie read-write transaction. If any step throws, Dexie rolls back data and generation.
 */
export async function replaceWorkspaceDatabaseSnapshotIfUnchanged(
  snapshot: WorkspaceDatabaseSnapshot,
  assertCurrentSnapshot: (current: WorkspaceDatabaseSnapshot) => void
): Promise<WorkspaceDatabaseSnapshot> {
  return db.transaction('rw', db.projects, db.workspaces, db.personFactProfiles, db.metadata, async () => {
    const [workspaces, projects, personFactProfiles] = await Promise.all([
      db.workspaces.toArray(),
      db.projects.toArray(),
      db.personFactProfiles.toArray()
    ]);
    const current: WorkspaceDatabaseSnapshot = { workspaces, projects, personFactProfiles };
    assertCurrentSnapshot(current);
    await db.projects.clear();
    await db.workspaces.clear();
    await db.personFactProfiles.clear();
    if (snapshot.projects.length > 0) {
      await db.projects.bulkPut([...snapshot.projects]);
    }
    if (snapshot.workspaces.length > 0) {
      await db.workspaces.bulkPut([...snapshot.workspaces]);
    }
    if (snapshot.personFactProfiles.length > 0) {
      await db.personFactProfiles.bulkPut([...snapshot.personFactProfiles]);
    }
    const currentGen = await readRestoreGenerationInTx();
    await db.metadata.put({ key: RESTORE_GENERATION_META_KEY, value: currentGen + 1 });
    return current;
  });
}




