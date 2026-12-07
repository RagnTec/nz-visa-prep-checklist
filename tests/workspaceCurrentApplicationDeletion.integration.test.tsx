import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { CURRENT_SAVED_PROJECT_SCHEMA_VERSION, type SavedProject } from '../src/domain/types';
import { prepareSavedWorkspaceForRead, type SavedWorkspace } from '../src/domain/workspacePersistence';
import { prepareSavedProjectForRead } from '../src/storage/projectMigration';
import { clearSavedScrollPosition, getSavedScrollPosition, setSavedScrollPosition } from '../src/storage/uiScroll';
import type { DeleteWorkspaceApplicationResult } from '../src/domain/workspaceApplicationDeletion';
import type { CreateWorkspaceApplicationResult } from '../src/domain/workspaceApplicationCreation';

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, reject, resolve };
}

let lastDeletionResult: DeleteWorkspaceApplicationResult | null = null;
let lastCreationResult: CreateWorkspaceApplicationResult | null = null;

vi.mock('../src/domain/workspaceApplicationDeletion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/domain/workspaceApplicationDeletion')>();
  return {
    ...actual,
    deleteWorkspaceApplication: vi.fn(async (...args: Parameters<typeof actual.deleteWorkspaceApplication>) => {
      const result = await actual.deleteWorkspaceApplication(...args);
      lastDeletionResult = result;
      return result;
    })
  };
});

vi.mock('../src/domain/workspaceApplicationCreation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/domain/workspaceApplicationCreation')>();
  return {
    ...actual,
    createWorkspaceApplication: vi.fn(async (...args: Parameters<typeof actual.createWorkspaceApplication>) => {
      const result = await actual.createWorkspaceApplication(...args);
      lastCreationResult = result;
      return result;
    })
  };
});

const storage = vi.hoisted(() => ({
  StaleWriteGenerationError: class StaleWriteGenerationError extends Error {
    expectedGeneration: number;
    actualGeneration: number;
    constructor(expectedGeneration: number, actualGeneration: number) {
      super(`Stale write rejected: expected generation ${expectedGeneration}, actual ${actualGeneration}`);
      this.name = 'StaleWriteGenerationError';
      this.expectedGeneration = expectedGeneration;
      this.actualGeneration = actualGeneration;
    }
  },
  getWorkspaceRestoreGeneration: vi.fn().mockResolvedValue(0),
  deleteProject: vi.fn(),
  loadProject: vi.fn(),
  loadProjectWithGeneration: vi.fn(async (id?: string) => ({
    readResult: await storage.loadProject(id),
    restoreGeneration: 0
  })),
  loadProjectById: vi.fn(),
  saveProject: vi.fn(),
  loadWorkspace: vi.fn(),
  loadWorkspaceWithGeneration: vi.fn(async (id?: string) => ({
    readResult: await storage.loadWorkspace(id),
    restoreGeneration: 0
  })),
  saveWorkspace: vi.fn(),
  deleteWorkspace: vi.fn(),
  createProjectAndWorkspace: vi.fn(),
  deleteProjectAndSaveWorkspace: vi.fn(),
  loadPersonFactProfile: vi.fn(),
  savePersonFactProfile: vi.fn(),
  deletePersonFactProfile: vi.fn()
}));

const surveyEvents = vi.hoisted(() => ({
  complete: [] as Array<(sender: { data: Record<string, unknown> }) => void>,
  valueChanged: [] as Array<(
    sender: { data: Record<string, unknown>; getQuestionByName: (name: string) => unknown },
    options: { name: string; question: object }
  ) => void>,
  pageChanged: [] as Array<(
    sender: {
      currentPage: { name: string } | null;
      visiblePages: Array<{ name: string; questions: Array<{ isVisible: boolean; isRequired: boolean; isEmpty: () => boolean }> }>;
      currentPageNo: number;
    }
  ) => void>,
  validateQuestion: [] as Array<(
    sender: { data: Record<string, unknown> },
    options: {
      name: string;
      error: string;
      errors: Array<{ notificationType: string; text: string }>;
      question: object;
    }
  ) => void>
}));

vi.mock('../src/storage/db', () => storage);

vi.mock('survey-core', () => ({
  SurveyError: class {
    notificationType = 'error';
    constructor(public text: string) {}
  },
  Model: class {
    data: Record<string, unknown> = {};
    currentPageNo = 0;
    pages = [
      { name: 'scope', questions: [] },
      { name: 'material-background', questions: [] }
    ];
    visiblePages = [
      { name: 'scope', questions: [] },
      { name: 'material-background', questions: [] }
    ];
    _currentPage: { name: string; questions?: unknown[] } | null = null;
    get currentPage() {
      return this._currentPage || this.visiblePages[this.currentPageNo] || null;
    }
    set currentPage(page: { name: string; questions?: unknown[] } | null) {
      this._currentPage = page;
      const idx = this.visiblePages.findIndex((p) => p.name === page?.name);
      if (idx >= 0) this.currentPageNo = idx;
      surveyEvents.pageChanged.forEach((h) => h(this as any));
    }
    getPageByName(name: string) {
      return this.visiblePages.find((p) => p.name === name) || null;
    }
    onComplete = {
      add: vi.fn((handler: (typeof surveyEvents.complete)[number]) => {
        surveyEvents.complete.push(handler);
      })
    };
    onValueChanged = {
      add: vi.fn((handler: (typeof surveyEvents.valueChanged)[number]) => {
        surveyEvents.valueChanged.push(handler);
      })
    };
    onCurrentPageChanged = {
      add: vi.fn((handler: (typeof surveyEvents.pageChanged)[number]) => {
        surveyEvents.pageChanged.push(handler);
      })
    };
    onValidateQuestion = {
      add: vi.fn((handler: (typeof surveyEvents.validateQuestion)[number]) => {
        surveyEvents.validateQuestion.push(handler);
      })
    };
    getQuestionByName = vi.fn();
    clear = vi.fn();
    constructor() {
      this._currentPage = this.visiblePages[0];
    }
  }
}));

vi.mock('survey-react-ui', () => ({
  Survey: () => <div data-testid="survey-container">Survey Form Mock</div>
}));

vi.mock('../src/components/ChecklistView', () => ({
  ChecklistView: ({
    onExport,
    onRestart,
    onStatusChange,
    onViewProfile,
    onViewHub,
    statuses,
    applicantDisplayName,
    projectId
  }: {
    onExport: () => void;
    onRestart: () => void;
    onStatusChange: (id: string, status: 'in_progress') => void;
    onViewProfile?: () => void;
    onViewHub?: () => void;
    statuses: Record<string, string>;
    applicantDisplayName?: string;
    projectId?: string;
  }) => (
    <div data-testid="checklist-view">
      <span>Checklist view</span>
      <span data-testid="active-project-id">{projectId}</span>
      <span data-testid="applicant-name">{applicantDisplayName}</span>
      <span data-testid="study-offer-status">{statuses['study.offer']}</span>
      <button type="button" onClick={() => onStatusChange('study.offer', 'in_progress')}>
        Update status
      </button>
      <button type="button" onClick={onExport}>Export project</button>
      <button type="button" onClick={onRestart}>Restart project</button>
      {onViewProfile ? <button type="button" onClick={onViewProfile}>申请人档案</button> : null}
      {onViewHub ? <button type="button" onClick={onViewHub}>申请中心</button> : null}
    </div>
  )
}));

describe('Slice 5E5B — Current Application Deletion and No-active Workspace Lifecycle', () => {
  const initialWorkspaceRecord: SavedWorkspace = {
    id: 'default',
    schemaVersion: 1,
    workspace: {
      people: [
        { personId: 'person-alice', displayName: 'Alice Smith' },
        { personId: 'person-bob', displayName: 'Bob Jones' }
      ],
      relationships: [
        {
          relationshipId: 'rel-1',
          personAId: 'person-alice',
          personBId: 'person-bob',
          kind: 'spouse_or_partner'
        }
      ],
      applications: [
        {
          applicationId: 'app-alice-student',
          applicantPersonId: 'person-alice',
          routeId: 'nz-student-fee-paying'
        },
        {
          applicationId: 'app-bob-visitor',
          applicantPersonId: 'person-bob',
          routeId: 'nz-visitor'
        }
      ]
    },
    updatedAt: '2026-09-02T10:00:00.000Z'
  };

  const projectAliceStudent: SavedProject = {
    id: 'app-alice-student',
    routeId: 'nz-student-fee-paying',
    schemaVersion: CURRENT_SAVED_PROJECT_SCHEMA_VERSION,
    surveyCompleted: true,
    answers: {
      study: { hasOffer: true },
      background: { applicantType: 'other_or_unclear', studyRelation: 'unclear' },
      education: { recordContexts: ['completed_qualification'] },
      english: { providerEvidenceStatus: 'available' },
      documents: { originContext: 'other', nonEnglishEvidenceStatus: 'none_known' },
      family: { linkedApplicationContext: 'none' }
    },
    statuses: { 'study.offer': 'prepared' },
    updatedAt: '2026-09-02T10:00:00.000Z'
  };

  const projectBobVisitor: SavedProject = {
    id: 'app-bob-visitor',
    routeId: 'nz-visitor',
    schemaVersion: CURRENT_SAVED_PROJECT_SCHEMA_VERSION,
    surveyCompleted: false,
    answers: {},
    statuses: {},
    updatedAt: '2026-09-02T10:00:00.000Z'
  };

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    lastDeletionResult = null;
    lastCreationResult = null;
    surveyEvents.complete.length = 0;
    surveyEvents.valueChanged.length = 0;
    surveyEvents.pageChanged.length = 0;
    surveyEvents.validateQuestion.length = 0;

    clearSavedScrollPosition('app-alice-student');
    clearSavedScrollPosition('app-bob-visitor');

    setSavedScrollPosition(150, 'app-alice-student');
    setSavedScrollPosition(300, 'app-bob-visitor');

    storage.saveProject.mockResolvedValue(undefined);
    storage.saveWorkspace.mockResolvedValue(undefined);
    storage.deleteProjectAndSaveWorkspace.mockResolvedValue(undefined);
    storage.createProjectAndWorkspace.mockResolvedValue(undefined);

    storage.loadWorkspace.mockResolvedValue(prepareSavedWorkspaceForRead(initialWorkspaceRecord));

    storage.loadProject.mockImplementation(async (id = 'default') => {
      if (id === 'default' || id === 'app-alice-student') {
        return prepareSavedProjectForRead(projectAliceStudent);
      }
      if (id === 'app-bob-visitor') {
        return prepareSavedProjectForRead(projectBobVisitor);
      }
      return undefined;
    });

    storage.loadProjectById.mockImplementation(async (id: string) => {
      return storage.loadProject(id);
    });
  });

  it('deleting active Application A removes A atomically, leaves B un-opened, stays in Hub without active app, and allows subsequent opening of B', async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('checklist-view')).toBeInTheDocument();
      expect(screen.getByTestId('active-project-id')).toHaveTextContent('app-alice-student');
    });

    // Enter Hub
    fireEvent.click(screen.getByRole('button', { name: '返回申请中心' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '申请中心' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '返回当前申请' })).toBeInTheDocument();
    });

    // Alice has the active student application
    const studentCard = screen.getByText('新西兰 · 学生签证').closest('.hub-application-card')!;
    expect(studentCard).toHaveClass('active');
    expect(studentCard).toHaveTextContent('当前申请');

    // Click "删除申请" on active card
    const deleteActiveBtn = studentCard.querySelector('button.secondary')!;
    expect(deleteActiveBtn).toHaveTextContent('删除申请');
    fireEvent.click(deleteActiveBtn);

    // Active-specific confirmation explanation
    expect(
      screen.getByText('确认删除当前申请？删除后将返回申请中心，其他申请和申请人资料不会被删除。')
    ).toBeInTheDocument();

    // Click "确认删除"
    fireEvent.click(screen.getByRole('button', { name: '确认删除' }));

    // Atomic deletion called for Alice's active app
    await waitFor(() => {
      expect(lastDeletionResult).not.toBeNull();
    });

    expect(lastDeletionResult?.success).toBe(true);
    if (!lastDeletionResult || !lastDeletionResult.success) {
      throw new Error('deleteWorkspaceApplication failed');
    }

    expect(lastDeletionResult.removedApplicationIdentity.applicationId).toBe('app-alice-student');
    const updatedWs = lastDeletionResult.workspace;
    expect(updatedWs.applications).toHaveLength(1);
    expect(updatedWs.applications[0].applicationId).toBe('app-bob-visitor');
    expect(updatedWs.people).toHaveLength(2);
    expect(updatedWs.relationships).toHaveLength(1);

    // Person Fact Profile untouched
    expect(storage.deletePersonFactProfile).not.toHaveBeenCalled();

    // Deleted A scroll cleared, B scroll preserved
    expect(getSavedScrollPosition('app-alice-student')).toBeNull();
    expect(getSavedScrollPosition('app-bob-visitor')).toBe(300);

    // App remains in Hub with NO active application
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '申请中心' })).toBeInTheDocument();
      expect(screen.getByText('Alice Smith')).toBeInTheDocument();
      expect(screen.getByText('暂无申请')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: '返回当前申请' })).not.toBeInTheDocument();
      expect(screen.queryByText('当前申请')).not.toBeInTheDocument();
    });

    // Bob is not auto-opened, still in Hub with "打开申请"
    expect(screen.getByText('Bob Jones')).toBeInTheDocument();
    const openBobBtn = screen.getByRole('button', { name: '打开申请' });
    expect(openBobBtn).toBeInTheDocument();

    // Now explicitly open Bob from no-active Hub
    fireEvent.click(openBobBtn);

    // Switches to Bob's application
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: '申请中心' })).not.toBeInTheDocument();
      expect(screen.getByTestId('survey-container')).toBeInTheDocument();
    });
  });

  it('from no-active Hub, user can create a new application for a Person using Person → Route flow', async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('checklist-view')).toBeInTheDocument();
    });

    // Enter Hub and delete active Alice application
    fireEvent.click(screen.getByRole('button', { name: '返回申请中心' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '申请中心' })).toBeInTheDocument();
    });

    const studentCard = screen.getByText('新西兰 · 学生签证').closest('.hub-application-card')!;
    fireEvent.click(studentCard.querySelector('button.secondary')!);
    fireEvent.click(screen.getByRole('button', { name: '确认删除' }));

    // Now Hub has no active application, Alice has 0 applications
    await waitFor(() => {
      expect(screen.getByText('Alice Smith')).toBeInTheDocument();
      expect(screen.getByText('暂无申请')).toBeInTheDocument();
    });

    // Click "新增申请" for Alice
    const createButtons = screen.getAllByRole('button', { name: '新增申请' });
    fireEvent.click(createButtons[0]);

    // Enters PersonApplicationRouteView
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '选择申请路线' })).toBeInTheDocument();
      expect(screen.getByText('Alice Smith')).toBeInTheDocument();
    });

    // Select NZ Visitor
    fireEvent.click(screen.getByRole('button', { name: /新西兰/ }));
    fireEvent.click(screen.getByRole('button', { name: /旅游 \/ 访问/ }));
    fireEvent.click(screen.getByRole('button', { name: /新西兰 · 旅游 \/ 访问 · 访客签证/ }));

    // Atomic creation succeeds
    await waitFor(() => {
      expect(lastCreationResult).not.toBeNull();
    });

    expect(lastCreationResult?.success).toBe(true);
    if (!lastCreationResult || !lastCreationResult.success) {
      throw new Error('createWorkspaceApplication did not succeed');
    }
    expect(lastCreationResult.project.routeId).toBe('nz-visitor');

    // Opens brand new survey
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: '选择申请路线' })).not.toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: '申请中心' })).not.toBeInTheDocument();
      expect(screen.getByTestId('survey-container')).toBeInTheDocument();
    });
  });

  it('when pending save fails on active application, active deletion is aborted', async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('checklist-view')).toBeInTheDocument();
    });

    // Fail pending save
    const saveDeferred = deferred<void>();
    storage.saveProject.mockReturnValue(saveDeferred.promise);

    fireEvent.click(screen.getByRole('button', { name: 'Update status' }));
    saveDeferred.reject(new Error('Save disk full'));

    // Open Hub and attempt to delete active application
    fireEvent.click(screen.getByRole('button', { name: '返回申请中心' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '申请中心' })).toBeInTheDocument();
    });

    const studentCard = screen.getByText('新西兰 · 学生签证').closest('.hub-application-card')!;
    fireEvent.click(studentCard.querySelector('button.secondary')!);
    fireEvent.click(screen.getByRole('button', { name: '确认删除' }));

    // Error alert is shown and deleteWorkspaceApplication is not called
    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByText('保存当前申请失败，已取消删除以防止数据丢失。')).toBeInTheDocument();
    });

    expect(lastDeletionResult).toBeNull();
    expect(studentCard).toBeInTheDocument();
    expect(getSavedScrollPosition('app-alice-student')).toBe(150);
  });

  it('when delete storage throws on active application, preserves active application and displays error', async () => {
    storage.deleteProjectAndSaveWorkspace.mockRejectedValue(new Error('IndexedDB failure'));

    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('checklist-view')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '返回申请中心' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '申请中心' })).toBeInTheDocument();
    });

    const studentCard = screen.getByText('新西兰 · 学生签证').closest('.hub-application-card')!;
    fireEvent.click(studentCard.querySelector('button.secondary')!);
    fireEvent.click(screen.getByRole('button', { name: '确认删除' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByText('删除申请失败，本地数据未发生变更。')).toBeInTheDocument();
    });

    // Hub stays open and active application is still displayed
    expect(screen.getByRole('heading', { name: '申请中心' })).toBeInTheDocument();
    expect(studentCard).toHaveClass('active');
    expect(getSavedScrollPosition('app-alice-student')).toBe(150);
  });
});
