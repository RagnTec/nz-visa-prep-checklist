import {
  prepareSavedPersonFactProfileForRead,
  type SavedPersonFactProfile
} from '../domain/personFactsPersistence';
import {
  prepareSavedWorkspaceForRead,
  type SavedWorkspace
} from '../domain/workspacePersistence';
import { prepareSavedProjectForRead } from './projectMigration';
import {
  readWorkspaceDatabaseSnapshot,
  replaceWorkspaceDatabaseSnapshotIfUnchanged,
  type WorkspaceDatabaseSnapshot
} from './db';
import type { SavedProject } from '../domain/types';

export const WORKSPACE_BACKUP_FORMAT = 'visa-prep-workspace' as const;
export const WORKSPACE_BACKUP_SCHEMA_VERSION = 1 as const;

export interface WorkspaceBackup {
  readonly format: typeof WORKSPACE_BACKUP_FORMAT;
  readonly schemaVersion: typeof WORKSPACE_BACKUP_SCHEMA_VERSION;
  readonly exportedAt: string;
  readonly workspaces: readonly SavedWorkspace[];
  readonly projects: readonly SavedProject[];
  readonly personFactProfiles: readonly SavedPersonFactProfile[];
}

export interface WorkspaceRestoreImpactRow {
  readonly current: number;
  readonly incoming: number;
  readonly added: number;
  readonly removed: number;
  readonly overwritten: number;
}

export interface WorkspaceRestoreImpact {
  readonly workspaces: WorkspaceRestoreImpactRow;
  readonly projects: WorkspaceRestoreImpactRow;
  readonly personFactProfiles: WorkspaceRestoreImpactRow;
  /** Deterministic content fingerprint of the current snapshot at impact-calculation time. */
  readonly currentSnapshotFingerprint: string;
}

export type WorkspaceBackupValidationResult =
  | { readonly ok: true; readonly snapshot: WorkspaceDatabaseSnapshot }
  | {
      readonly ok: false;
      readonly errors: readonly string[];
      readonly unsupportedRouteIds?: readonly string[];
    };

export class WorkspaceBackupValidationError extends Error {
  readonly errors: readonly string[];
  readonly unsupportedRouteIds: readonly string[];

  constructor(errors: readonly string[], unsupportedRouteIds: readonly string[] = []) {
    super(`Invalid workspace backup:\n${errors.join('\n')}`);
    this.name = 'WorkspaceBackupValidationError';
    this.errors = [...errors];
    this.unsupportedRouteIds = [...unsupportedRouteIds];
  }
}

export class WorkspaceRestoreConfirmationRequiredError extends Error {
  constructor() {
    super('Explicit replace confirmation is required before restoring a workspace backup.');
    this.name = 'WorkspaceRestoreConfirmationRequiredError';
  }
}

export class WorkspaceRestoreImpactChangedError extends Error {
  readonly expectedImpact: WorkspaceRestoreImpact;
  readonly actualImpact: WorkspaceRestoreImpact;

  constructor(expectedImpact: WorkspaceRestoreImpact, actualImpact: WorkspaceRestoreImpact) {
    super('Workspace state changed after restore impact was calculated; renewed confirmation is required.');
    this.name = 'WorkspaceRestoreImpactChangedError';
    this.expectedImpact = expectedImpact;
    this.actualImpact = actualImpact;
  }
}

export interface WorkspaceBackupRestoreOptions {
  readonly confirmedReplace: boolean;
  readonly expectedImpact: WorkspaceRestoreImpact;
  readonly replaceSnapshotIfUnchanged?: typeof replaceWorkspaceDatabaseSnapshotIfUnchanged;
}

const MAX_BACKUP_DEPTH = 64;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isIsoTimestamp(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value));
}

function exceedsMaxDepth(value: unknown, depth = 0): boolean {
  if (depth > MAX_BACKUP_DEPTH) return true;
  if (Array.isArray(value)) return value.some((entry) => exceedsMaxDepth(entry, depth + 1));
  if (isRecord(value)) return Object.values(value).some((entry) => exceedsMaxDepth(entry, depth + 1));
  return false;
}

function assertUniqueWorkspaceChildIds(workspace: SavedWorkspace, errors: string[]): void {
  const data = workspace.workspace;
  const people = new Set<string>();
  data.people.forEach((person) => {
    if (people.has(person.personId)) {
      errors.push(`workspace "${workspace.id}" contains duplicate personId "${person.personId}".`);
    }
    people.add(person.personId);
  });

  const relationships = new Set<string>();
  data.relationships.forEach((relationship) => {
    if (relationships.has(relationship.relationshipId)) {
      errors.push(`workspace "${workspace.id}" contains duplicate relationshipId "${relationship.relationshipId}".`);
    }
    relationships.add(relationship.relationshipId);
  });

  const applications = new Set<string>();
  data.applications.forEach((application) => {
    if (applications.has(application.applicationId)) {
      errors.push(`workspace "${workspace.id}" contains duplicate applicationId "${application.applicationId}".`);
    }
    applications.add(application.applicationId);
  });
}

export async function exportWorkspaceBackup(
  readSnapshot: () => Promise<WorkspaceDatabaseSnapshot> = readWorkspaceDatabaseSnapshot,
  now: () => string = () => new Date().toISOString()
): Promise<WorkspaceBackup> {
  const snapshot = await readSnapshot();
  return {
    format: WORKSPACE_BACKUP_FORMAT,
    schemaVersion: WORKSPACE_BACKUP_SCHEMA_VERSION,
    exportedAt: now(),
    workspaces: snapshot.workspaces,
    projects: snapshot.projects,
    personFactProfiles: snapshot.personFactProfiles
  };
}

export function validateWorkspaceBackup(raw: unknown): WorkspaceBackupValidationResult {
  if (exceedsMaxDepth(raw)) {
    return { ok: false, errors: [`Backup nesting exceeds maximum depth of ${MAX_BACKUP_DEPTH}.`] };
  }
  if (!isRecord(raw)) {
    return { ok: false, errors: ['Backup payload must be a JSON object.'] };
  }

  const errors: string[] = [];
  const unsupportedRouteIds = new Set<string>();

  if (raw.format !== WORKSPACE_BACKUP_FORMAT) {
    errors.push(`Unsupported backup format "${String(raw.format)}"; expected "${WORKSPACE_BACKUP_FORMAT}".`);
  }
  if (raw.schemaVersion !== WORKSPACE_BACKUP_SCHEMA_VERSION) {
    errors.push(`Unsupported backup schemaVersion "${String(raw.schemaVersion)}"; expected ${WORKSPACE_BACKUP_SCHEMA_VERSION}.`);
  }
  if (!isIsoTimestamp(raw.exportedAt)) {
    errors.push('exportedAt must be a valid ISO timestamp string.');
  }
  if (!Array.isArray(raw.workspaces)) errors.push('workspaces must be an array.');
  if (!Array.isArray(raw.projects)) errors.push('projects must be an array.');
  if (!Array.isArray(raw.personFactProfiles)) errors.push('personFactProfiles must be an array.');

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const workspaces: SavedWorkspace[] = [];
  const workspaceIds = new Set<string>();
  const allPersonIds = new Set<string>();
  const allApplicationRoutes = new Map<string, string>();

  (raw.workspaces as unknown[]).forEach((entry, index) => {
    const read = prepareSavedWorkspaceForRead(entry);
    if (read.kind === 'future') {
      errors.push(`workspaces[${index}] has unsupported future schemaVersion ${read.schemaVersion}.`);
      return;
    }
    if (read.kind !== 'current') {
      const detail = read.kind === 'invalid' ? read.errors.join('; ') : 'empty workspace record';
      errors.push(`workspaces[${index}] is invalid: ${detail}`);
      return;
    }
    const saved = read.savedWorkspace;
    if (workspaceIds.has(saved.id)) {
      errors.push(`Duplicate workspace id "${saved.id}".`);
    }
    workspaceIds.add(saved.id);
    assertUniqueWorkspaceChildIds(saved, errors);
    saved.workspace.people.forEach((person) => allPersonIds.add(person.personId));
    saved.workspace.applications.forEach((app) => {
      allApplicationRoutes.set(app.applicationId, app.routeId);
    });
    workspaces.push(saved);
  });

  const projects: SavedProject[] = [];
  const projectsById = new Map<string, SavedProject & { routeId: string }>();

  (raw.projects as unknown[]).forEach((entry, index) => {
    if (!isRecord(entry)) {
      errors.push(`projects[${index}] must be an object.`);
      return;
    }
    const read = prepareSavedProjectForRead(entry as SavedProject);
    if (read.kind === 'future') {
      errors.push(`projects[${index}] has unsupported future schemaVersion ${read.schemaVersion}.`);
      return;
    }
    if (read.kind === 'unknown_route') {
      unsupportedRouteIds.add(read.routeId);
      errors.push(`projects[${index}] references unsupported routeId "${read.routeId}".`);
      return;
    }
    if (read.kind !== 'current') {
      errors.push(`projects[${index}] is invalid.`);
      return;
    }
    if (projectsById.has(read.project.id)) {
      errors.push(`Duplicate project id "${read.project.id}".`);
    }
    projectsById.set(read.project.id, read.project);
    projects.push(read.project);
  });

  const personFactProfiles: SavedPersonFactProfile[] = [];
  const profilePersonIds = new Set<string>();

  (raw.personFactProfiles as unknown[]).forEach((entry, index) => {
    const read = prepareSavedPersonFactProfileForRead(entry);
    if (read.kind === 'future') {
      errors.push(`personFactProfiles[${index}] has unsupported future schemaVersion ${read.schemaVersion}.`);
      return;
    }
    if (read.kind !== 'current') {
      const detail = read.kind === 'invalid' ? read.errors.join('; ') : 'empty profile record';
      errors.push(`personFactProfiles[${index}] is invalid: ${detail}`);
      return;
    }
    const saved = read.savedProfile;
    if (profilePersonIds.has(saved.personId)) {
      errors.push(`Duplicate personFactProfile personId "${saved.personId}".`);
    }
    profilePersonIds.add(saved.personId);
    personFactProfiles.push(saved);
  });

  // Cross-table referential integrity
  for (const [applicationId, routeId] of allApplicationRoutes.entries()) {
    const project = projectsById.get(applicationId);
    if (!project) {
      errors.push(`Workspace application "${applicationId}" has no matching project record.`);
    } else if (project.routeId !== routeId) {
      errors.push(`Workspace application "${applicationId}" routeId "${routeId}" does not match project routeId "${project.routeId}".`);
    }
  }

  for (const profile of personFactProfiles) {
    if (!allPersonIds.has(profile.personId)) {
      errors.push(`PersonFactProfile "${profile.personId}" does not match any person in workspaces.`);
    }
    const factSources = [
      profile.facts.dateOfBirth?.sourceApplicationId,
      profile.facts.email?.sourceApplicationId,
      profile.facts.residentialAddress?.sourceApplicationId
    ];
    for (const sourceAppId of factSources) {
      if (sourceAppId && !allApplicationRoutes.has(sourceAppId)) {
        errors.push(`PersonFactProfile "${profile.personId}" references unknown sourceApplicationId "${sourceAppId}".`);
      }
    }
  }

  if (errors.length > 0) {
    return {
      ok: false,
      errors,
      ...(unsupportedRouteIds.size > 0 ? { unsupportedRouteIds: [...unsupportedRouteIds] } : {})
    };
  }

  return {
    ok: true,
    snapshot: { workspaces, projects, personFactProfiles }
  };
}

function computeImpactRow(currentIds: ReadonlySet<string>, incomingIds: ReadonlySet<string>): WorkspaceRestoreImpactRow {
  let added = 0;
  let overwritten = 0;
  for (const id of incomingIds) {
    if (currentIds.has(id)) overwritten++;
    else added++;
  }
  let removed = 0;
  for (const id of currentIds) {
    if (!incomingIds.has(id)) removed++;
  }
  return {
    current: currentIds.size,
    incoming: incomingIds.size,
    added,
    removed,
    overwritten
  };
}

function canonicalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalizeValue);
  }
  if (isRecord(value)) {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) {
      const entry = value[key];
      if (entry !== undefined) {
        sorted[key] = canonicalizeValue(entry);
      }
    }
    return sorted;
  }
  return value;
}

/**
 * Computes a deterministic, synchronous fingerprint covering all workspace, project,
 * and person-fact records so confirmation checks detect content edits as well as count changes.
 */
export function computeWorkspaceSnapshotFingerprint(snapshot: WorkspaceDatabaseSnapshot): string {
  const normalized = {
    workspaces: [...snapshot.workspaces].sort((a, b) => a.id.localeCompare(b.id)).map(canonicalizeValue),
    projects: [...snapshot.projects].sort((a, b) => a.id.localeCompare(b.id)).map(canonicalizeValue),
    personFactProfiles: [...snapshot.personFactProfiles]
      .sort((a, b) => a.personId.localeCompare(b.personId))
      .map(canonicalizeValue)
  };
  return JSON.stringify(normalized);
}

export function calculateWorkspaceRestoreImpact(
  current: WorkspaceDatabaseSnapshot,
  incoming: WorkspaceDatabaseSnapshot
): WorkspaceRestoreImpact {
  return {
    workspaces: computeImpactRow(
      new Set(current.workspaces.map((item) => item.id)),
      new Set(incoming.workspaces.map((item) => item.id))
    ),
    projects: computeImpactRow(
      new Set(current.projects.map((item) => item.id)),
      new Set(incoming.projects.map((item) => item.id))
    ),
    personFactProfiles: computeImpactRow(
      new Set(current.personFactProfiles.map((item) => item.personId)),
      new Set(incoming.personFactProfiles.map((item) => item.personId))
    ),
    currentSnapshotFingerprint: computeWorkspaceSnapshotFingerprint(current)
  };
}

function impactRowsEqual(left: WorkspaceRestoreImpactRow, right: WorkspaceRestoreImpactRow): boolean {
  return left.current === right.current
    && left.incoming === right.incoming
    && left.added === right.added
    && left.removed === right.removed
    && left.overwritten === right.overwritten;
}

export function restoreImpactsEqual(
  left: WorkspaceRestoreImpact,
  right: WorkspaceRestoreImpact
): boolean {
  return left.currentSnapshotFingerprint === right.currentSnapshotFingerprint
    && impactRowsEqual(left.workspaces, right.workspaces)
    && impactRowsEqual(left.projects, right.projects)
    && impactRowsEqual(left.personFactProfiles, right.personFactProfiles);
}

/**
 * Validates and atomically replaces all local workspace tables from a backup payload.
 * Performs the final current-state read, impact/fingerprint verification, and table
 * replacement inside a single Dexie read-write transaction.
 */
export async function restoreWorkspaceBackup(
  raw: unknown,
  options: WorkspaceBackupRestoreOptions
): Promise<{ readonly impact: WorkspaceRestoreImpact; readonly snapshot: WorkspaceDatabaseSnapshot }> {
  const validation = validateWorkspaceBackup(raw);
  if (!validation.ok) {
    throw new WorkspaceBackupValidationError(validation.errors, validation.unsupportedRouteIds);
  }
  if (!options.confirmedReplace) {
    throw new WorkspaceRestoreConfirmationRequiredError();
  }

  const atomicReplace = options.replaceSnapshotIfUnchanged ?? replaceWorkspaceDatabaseSnapshotIfUnchanged;
  let confirmedImpact: WorkspaceRestoreImpact | null = null;

  await atomicReplace(validation.snapshot, (currentSnapshot) => {
    const actualImpact = calculateWorkspaceRestoreImpact(currentSnapshot, validation.snapshot);
    if (!restoreImpactsEqual(options.expectedImpact, actualImpact)) {
      throw new WorkspaceRestoreImpactChangedError(options.expectedImpact, actualImpact);
    }
    confirmedImpact = actualImpact;
  });

  return { impact: confirmedImpact!, snapshot: validation.snapshot };
}
