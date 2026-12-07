import type { Workspace, Person } from './workspace';
import type { SavedProject } from './types';
import {
  isRegisteredRouteId,
  getRoutePack,
  SUPPORTED_ROUTE_OPTIONS
} from '../content/registry';
import { buildPreparationSnapshot, type PreparationStage } from './preparationSnapshot';
import { getSavedSurveyPage } from '../storage/uiSurveyPage';
import type { RoutePack } from './route';
import { getMessages, formatRoutePrimaryLabel, type ApplicationProgressFormatters } from '../i18n';

export interface HubApplicationSummary {
  readonly applicationId: string;
  readonly applicantPersonId: string;
  readonly routeId: string;
  readonly routeLabel: string;
  readonly officialName?: string;
  readonly isRouteAvailable: boolean;
  readonly isActive: boolean;
  readonly progressSummary?: string;
  readonly progressPercent?: number;
  readonly completedCount?: number;
  readonly totalCount?: number;
  readonly stage?: PreparationStage;
  readonly needsReviewCount?: number;
  readonly formCompletedCount?: number;
  readonly formTotalCount?: number;
  readonly sourceReviewPendingCount?: number;
  readonly updatedAt?: string;
  readonly formattedUpdatedAt?: string;
}

export interface HubPerson {
  readonly personId: string;
  readonly displayName: string;
  readonly applications: readonly HubApplicationSummary[];
}

export interface HubIntegrityIssue {
  readonly kind: 'missing_person' | 'malformed_identity' | 'duplicate_application_id';
  readonly applicationId?: string;
  readonly applicantPersonId?: string;
  readonly routeId?: string;
  readonly message: string;
}

export interface HubRelationship {
  readonly relationshipId: string;
  readonly kind: 'spouse_or_partner' | 'parent_child' | 'guardian_dependent';
  readonly personAName: string;
  readonly personBName: string;
}

export interface ApplicationHubReadModel {
  readonly people: readonly HubPerson[];
  readonly activeApplicationId: string | null;
  readonly hasActiveApplication: boolean;
  readonly issues: readonly HubIntegrityIssue[];
  readonly relationships?: readonly HubRelationship[];
}

export interface RouteResolution {
  readonly label: string;
  readonly isAvailable: boolean;
  readonly officialName?: string;
}

export interface ApplicationProjectData {
  readonly progressSummary?: string;
  readonly updatedAt?: string;
  readonly formattedUpdatedAt?: string;
}

export interface BuildApplicationHubInput {
  readonly workspace: Workspace;
  readonly activeApplicationId?: string | null;
  readonly resolveRoute?: (routeId: string) => RouteResolution;
  readonly resolveRoutePack?: (routeId: string) => RoutePack;
  readonly projects?: ReadonlyMap<string, SavedProject> | Record<string, SavedProject> | readonly SavedProject[];
  readonly resolveProjectSummary?: (applicationId: string) => ApplicationProjectData | undefined;
}

export function formatApplicationTimestamp(isoString?: string | null): string | undefined {
  if (!isoString || typeof isoString !== 'string') return undefined;
  try {
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return undefined;
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `更新于 ${month}-${day} ${hours}:${minutes}`;
  } catch {
    return undefined;
  }
}

export type ApplicationProgressState =
  | { readonly kind: 'checklist'; readonly completeCount: number; readonly totalCount: number }
  | { readonly kind: 'survey_in_progress' }
  | { readonly kind: 'survey_step'; readonly currentStep: number; readonly totalSteps: number }
  | { readonly kind: 'material_profile_incomplete' };

export function formatApplicationProgress(
  state: ApplicationProgressState,
  formatters: ApplicationProgressFormatters = getMessages().applicationProgress
): string {
  switch (state.kind) {
    case 'checklist':
      return formatters.checklistComplete(state.completeCount, state.totalCount);
    case 'survey_in_progress':
      return formatters.surveyInProgress;
    case 'survey_step':
      return formatters.surveyStep(state.currentStep, state.totalSteps);
    case 'material_profile_incomplete':
      return '情况问卷信息待补充';
  }
}

export function deriveApplicationProgressState(
  project: SavedProject,
  resolveRoutePack: (routeId: string) => RoutePack = getRoutePack
): ApplicationProgressState | undefined {
  if (!project || typeof project !== 'object') return undefined;

  const routeId = project.routeId;
  if (!routeId) {
    return undefined;
  }

  if (resolveRoutePack === getRoutePack && !isRegisteredRouteId(routeId)) {
    return undefined;
  }

  let routePack: RoutePack;
  try {
    routePack = resolveRoutePack(routeId);
  } catch {
    return undefined;
  }

  const isCompleted = typeof project.surveyCompleted === 'boolean'
    ? project.surveyCompleted
    : Object.keys(project.answers ?? {}).length > 0;

  if (isCompleted) {
    try {
      const snapshot = buildPreparationSnapshot({ pack: routePack, project });
      if (snapshot.materialProfileIncomplete) {
        return { kind: 'material_profile_incomplete' };
      }
      return {
        kind: 'checklist',
        completeCount: snapshot.completedCount,
        totalCount: snapshot.totalCount
      };
    } catch {
      return undefined;
    }
  }

  // Incomplete survey progress
  const pages = Array.isArray(routePack.questions?.pages)
    ? (routePack.questions.pages as readonly unknown[])
    : [];

  if (pages.length === 0) {
    return undefined;
  }

  const hasConditionalPage = pages.some((p) => {
    if (!p || typeof p !== 'object') return false;
    const pageObj = p as Record<string, unknown>;
    const visibleIf = pageObj.visibleIf;
    if (typeof visibleIf === 'string' && visibleIf.trim().length > 0) {
      return true;
    }
    if (pageObj.visible === false) {
      return true;
    }
    return false;
  });

  if (hasConditionalPage) {
    return { kind: 'survey_in_progress' };
  }

  const totalPages = pages.length;
  const hasAnswers = Object.keys(project.answers ?? {}).length > 0;
  const savedPageName = getSavedSurveyPage(project.id);

  if (savedPageName) {
    const pageIndex = pages.findIndex(
      (p) => p && typeof p === 'object' && (p as Record<string, unknown>).name === savedPageName
    );
    if (pageIndex >= 0) {
      return {
        kind: 'survey_step',
        currentStep: pageIndex + 1,
        totalSteps: totalPages
      };
    }
    // Invalid saved page
    return hasAnswers
      ? { kind: 'survey_in_progress' }
      : { kind: 'survey_step', currentStep: 1, totalSteps: totalPages };
  }

  // No saved page
  return hasAnswers
    ? { kind: 'survey_in_progress' }
    : { kind: 'survey_step', currentStep: 1, totalSteps: totalPages };
}

export function deriveApplicationProgress(
  project: SavedProject,
  resolveRoutePack: (routeId: string) => RoutePack = getRoutePack,
  formatters?: ApplicationProgressFormatters
): string | undefined {
  const state = deriveApplicationProgressState(project, resolveRoutePack);
  if (!state) return undefined;
  return formatApplicationProgress(state, formatters);
}

export function defaultRouteResolver(routeId: string): RouteResolution {
  const option = SUPPORTED_ROUTE_OPTIONS.find((o) => o.routeId === routeId);
  if (option) {
    return { label: option.label, isAvailable: true, officialName: option.eyebrow };
  }
  if (isRegisteredRouteId(routeId)) {
    try {
      const pack = getRoutePack(routeId);
      return {
        label: formatRoutePrimaryLabel(pack.jurisdiction, pack.routeCategory),
        isAvailable: true,
        officialName: pack.eyebrow
      };
    } catch {
      // ignore
    }
  }
  return {
    label: '暂不可用的申请路线',
    isAvailable: false
  };
}

export function buildApplicationHubReadModel(
  input: BuildApplicationHubInput
): ApplicationHubReadModel {
  const { workspace } = input;
  const resolver = input.resolveRoute ?? defaultRouteResolver;
  const trimmedActiveId =
    typeof input.activeApplicationId === 'string' && input.activeApplicationId.trim()
      ? input.activeApplicationId.trim()
      : null;

  const personMap = new Map<string, { person: Person; apps: HubApplicationSummary[] }>();
  const peopleOrder: string[] = [];

  for (const person of workspace.people) {
    if (!person.personId || typeof person.personId !== 'string' || !person.personId.trim()) {
      continue;
    }
    const trimmedId = person.personId.trim();
    if (!personMap.has(trimmedId)) {
      personMap.set(trimmedId, {
        person: {
          personId: trimmedId,
          displayName: person.displayName
        },
        apps: []
      });
      peopleOrder.push(trimmedId);
    }
  }

  const issues: HubIntegrityIssue[] = [];

  // Detect duplicate normalized applicationId values across Workspace
  const appIdCounts = new Map<string, number>();
  for (const app of workspace.applications) {
    const trimmedAppId = typeof app.applicationId === 'string' ? app.applicationId.trim() : '';
    if (trimmedAppId) {
      appIdCounts.set(trimmedAppId, (appIdCounts.get(trimmedAppId) ?? 0) + 1);
    }
  }

  const duplicateAppIds = new Set<string>();
  for (const [appId, count] of appIdCounts.entries()) {
    if (count > 1) {
      duplicateAppIds.add(appId);
      issues.push({
        kind: 'duplicate_application_id',
        applicationId: appId,
        message: `Duplicate applicationId "${appId}" found (${count} occurrences). Ambiguous application identity is excluded.`
      });
    }
  }

  let foundActiveAppId: string | null = null;

  for (const app of workspace.applications) {
    const trimmedAppId = typeof app.applicationId === 'string' ? app.applicationId.trim() : '';
    const trimmedPersonId = typeof app.applicantPersonId === 'string' ? app.applicantPersonId.trim() : '';
    const trimmedRouteId = typeof app.routeId === 'string' ? app.routeId.trim() : '';

    if (!trimmedAppId || !trimmedPersonId || !trimmedRouteId) {
      issues.push({
        kind: 'malformed_identity',
        applicationId: trimmedAppId || undefined,
        applicantPersonId: trimmedPersonId || undefined,
        routeId: trimmedRouteId || undefined,
        message: 'ApplicationIdentity has missing or malformed identifier(s).'
      });
      continue;
    }

    // Fail closed for ambiguous duplicate applicationId: do not attach to any Person or mark active
    if (duplicateAppIds.has(trimmedAppId)) {
      continue;
    }

    const personEntry = personMap.get(trimmedPersonId);
    if (!personEntry) {
      issues.push({
        kind: 'missing_person',
        applicationId: trimmedAppId,
        applicantPersonId: trimmedPersonId,
        routeId: trimmedRouteId,
        message: `Application "${trimmedAppId}" references non-existent person "${trimmedPersonId}".`
      });
      continue;
    }

    const { label, isAvailable, officialName } = resolver(trimmedRouteId);
    const isActive = trimmedActiveId !== null && trimmedAppId === trimmedActiveId;
    if (isActive) {
      foundActiveAppId = trimmedAppId;
    }

    let progressSummary: string | undefined;
    let updatedAt: string | undefined;
    let formattedUpdatedAt: string | undefined;
    let snapshotFields: Partial<HubApplicationSummary> = {};

    if (input.resolveProjectSummary) {
      const customSummary = input.resolveProjectSummary(trimmedAppId);
      if (customSummary) {
        progressSummary = customSummary.progressSummary;
        updatedAt = customSummary.updatedAt;
        formattedUpdatedAt = customSummary.formattedUpdatedAt ?? formatApplicationTimestamp(customSummary.updatedAt);
      }
    } else if (input.projects) {
      let project: SavedProject | undefined;
      if (input.projects instanceof Map || typeof (input.projects as ReadonlyMap<string, SavedProject>).get === 'function') {
        project = (input.projects as ReadonlyMap<string, SavedProject>).get(trimmedAppId);
      } else if (Array.isArray(input.projects)) {
        project = (input.projects as readonly SavedProject[]).find((p) => p.id === trimmedAppId);
      } else if (typeof input.projects === 'object') {
        project = (input.projects as Record<string, SavedProject>)[trimmedAppId];
      }
      if (project) {
        progressSummary = deriveApplicationProgress(project, input.resolveRoutePack);
        updatedAt = project.updatedAt;
        formattedUpdatedAt = formatApplicationTimestamp(project.updatedAt);
        const packResolver = input.resolveRoutePack ?? getRoutePack;
        if (project.routeId && (packResolver !== getRoutePack || isRegisteredRouteId(project.routeId))) {
          try {
            const pack = packResolver(project.routeId);
            const snapshot = buildPreparationSnapshot({ pack, project });
            snapshotFields = {
              progressPercent: snapshot.percent,
              completedCount: snapshot.completedCount,
              totalCount: snapshot.totalCount,
              stage: snapshot.stage,
              needsReviewCount: snapshot.needsReviewCount,
              formCompletedCount: snapshot.formCompletedCount,
              formTotalCount: snapshot.formTotalCount,
              sourceReviewPendingCount: snapshot.sourceReviewPendingCount
            };
          } catch {
            // Preserve partial hub rendering if route pack lookup fails
          }
        }
      }
    }

    const summary: HubApplicationSummary = {
      applicationId: trimmedAppId,
      applicantPersonId: trimmedPersonId,
      routeId: trimmedRouteId,
      routeLabel: label,
      officialName,
      isRouteAvailable: isAvailable,
      isActive,
      ...(progressSummary !== undefined ? { progressSummary } : {}),
      ...snapshotFields,
      ...(updatedAt !== undefined ? { updatedAt } : {}),
      ...(formattedUpdatedAt !== undefined ? { formattedUpdatedAt } : {})
    };

    personEntry.apps.push(summary);
  }

  const people: HubPerson[] = peopleOrder.map((id) => {
    const entry = personMap.get(id)!;
    return {
      personId: entry.person.personId,
      displayName: entry.person.displayName,
      applications: entry.apps
    };
  });

  const relationships: HubRelationship[] = [];
  for (const rel of workspace.relationships) {
    const personAId =
      rel.kind === 'spouse_or_partner'
        ? rel.personAId
        : rel.kind === 'parent_child'
        ? rel.parentPersonId
        : rel.guardianPersonId;
    const personBId =
      rel.kind === 'spouse_or_partner'
        ? rel.personBId
        : rel.kind === 'parent_child'
        ? rel.childPersonId
        : rel.dependentPersonId;
    const personA = personMap.get(personAId)?.person;
    const personB = personMap.get(personBId)?.person;
    if (personA && personB) {
      relationships.push({
        relationshipId: rel.relationshipId,
        kind: rel.kind,
        personAName: personA.displayName,
        personBName: personB.displayName
      });
    }
  }

  return {
    people,
    activeApplicationId: foundActiveAppId,
    hasActiveApplication: foundActiveAppId !== null,
    issues,
    ...(relationships.length > 0 ? { relationships } : {})
  };
}

export function findApplicationHubPerson(
  model: ApplicationHubReadModel,
  personId: string
): HubPerson | undefined {
  if (!personId || typeof personId !== 'string') return undefined;
  const trimmed = personId.trim();
  return model.people.find((p) => p.personId === trimmed);
}

export function findApplicationSummary(
  model: ApplicationHubReadModel,
  applicationId: string
): HubApplicationSummary | undefined {
  if (!applicationId || typeof applicationId !== 'string') return undefined;
  const trimmed = applicationId.trim();
  for (const person of model.people) {
    const found = person.applications.find((app) => app.applicationId === trimmed);
    if (found) return found;
  }
  return undefined;
}

export function getApplicationsForPerson(
  model: ApplicationHubReadModel,
  personId: string
): readonly HubApplicationSummary[] {
  const person = findApplicationHubPerson(model, personId);
  return person ? person.applications : [];
}
