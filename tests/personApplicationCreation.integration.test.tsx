import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { CURRENT_SAVED_PROJECT_SCHEMA_VERSION, type SavedProject } from '../src/domain/types';
import { prepareSavedWorkspaceForRead, type SavedWorkspace } from '../src/domain/workspacePersistence';
import { prepareSavedProjectForRead } from '../src/storage/projectMigration';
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

let lastCreationResult: CreateWorkspaceApplicationResult | null = null;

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
  deleteProjectAndSaveWorkspace: vi.fn()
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

describe('Slice 5E4 — Create Application from Person Integration', () => {
  const sampleWorkspaceRecord: SavedWorkspace = {
    id: 'default',
    schemaVersion: 1,
    workspace: {
      people: [
        { personId: 'person-alice', displayName: 'Alice Smith' },
        { personId: 'person-bob', displayName: 'Bob Jones' },
        { personId: 'person-charlie', displayName: 'Charlie Brown' }
      ],
      relationships: [],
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

  const projectAlice: SavedProject = {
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

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    lastCreationResult = null;
    surveyEvents.complete.length = 0;
    surveyEvents.valueChanged.length = 0;
    surveyEvents.pageChanged.length = 0;
    surveyEvents.validateQuestion.length = 0;

    storage.saveProject.mockResolvedValue(undefined);
    storage.saveWorkspace.mockResolvedValue(undefined);
    storage.createProjectAndWorkspace.mockResolvedValue(undefined);

    storage.loadWorkspace.mockResolvedValue(prepareSavedWorkspaceForRead(sampleWorkspaceRecord));

    storage.loadProject.mockImplementation(async (id = 'default') => {
      if (id === 'default' || id === 'app-alice-student') {
        return prepareSavedProjectForRead(projectAlice);
      }
      return undefined;
    });

    storage.loadProjectById.mockImplementation(async (id: string) => {
      return storage.loadProject(id);
    });
  });

  it('Hub displays "新增申请" for Person with existing applications and Person with zero applications', async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('checklist-view')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '返回申请中心' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '申请中心' })).toBeInTheDocument();
    });

    const createButtons = screen.getAllByRole('button', { name: '新增申请' });
    // Alice, Bob, and Charlie (who has 0 applications) should all have "新增申请"
    expect(createButtons).toHaveLength(3);
    expect(screen.getByText('Charlie Brown')).toBeInTheDocument();
    expect(screen.getByText('暂无申请')).toBeInTheDocument();
  });

  it('navigates from Hub -> Person route choice -> atomic create -> opens new empty survey', async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('checklist-view')).toBeInTheDocument();
      expect(screen.getByTestId('active-project-id')).toHaveTextContent('app-alice-student');
    });

    fireEvent.click(screen.getByRole('button', { name: '返回申请中心' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '申请中心' })).toBeInTheDocument();
    });

    // Click "新增申请" for Alice
    const createButtons = screen.getAllByRole('button', { name: '新增申请' });
    fireEvent.click(createButtons[0]);

    // Enters PersonApplicationRouteView
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '选择申请路线' })).toBeInTheDocument();
      expect(screen.getByText('Alice Smith')).toBeInTheDocument();
    });

    // Choose NZ Visitor route
    fireEvent.click(screen.getByRole('button', { name: /新西兰/ }));
    fireEvent.click(screen.getByRole('button', { name: /旅游 \/ 访问/ }));
    const visitorBtn = screen.getByRole('button', { name: /新西兰 · 旅游 \/ 访问 · 访客签证/ });
    fireEvent.click(visitorBtn);

    // Atomic createWorkspaceApplication is called and succeeds
    await waitFor(() => {
      expect(lastCreationResult).not.toBeNull();
    });

    expect(lastCreationResult?.success).toBe(true);
    if (!lastCreationResult || !lastCreationResult.success) {
      throw new Error('createWorkspaceApplication did not succeed');
    }

    const createdProject = lastCreationResult.project;
    const createdWorkspace = lastCreationResult.workspace;
    expect(createdProject.routeId).toBe('nz-visitor');
    expect(createdProject.surveyCompleted).toBe(false);
    expect(createdProject.answers).toEqual({});
    expect(createdWorkspace.applications).toHaveLength(3);

    // Matching application identity in workspace
    const newAppIdentity = createdWorkspace.applications.find(
      (a: { applicationId: string }) => a.applicationId === createdProject.id
    );
    expect(newAppIdentity).toBeDefined();
    expect(newAppIdentity?.applicantPersonId).toBe('person-alice');
    expect(newAppIdentity?.routeId).toBe('nz-visitor');

    // Bob remains unaffected
    const bobApp = createdWorkspace.applications.find(
      (a: { applicationId: string }) => a.applicationId === 'app-bob-visitor'
    );
    expect(bobApp).toBeDefined();

    // Route view and Hub close, survey view is entered
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: '选择申请路线' })).not.toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: '申请中心' })).not.toBeInTheDocument();
      expect(screen.getByTestId('survey-container')).toBeInTheDocument();
    });
  });

  it('allows same Person to create another Application with an already-used route', async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('checklist-view')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '返回申请中心' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '申请中心' })).toBeInTheDocument();
    });

    // Alice already has nz-student-fee-paying, now creates another nz-student-fee-paying
    const createButtons = screen.getAllByRole('button', { name: '新增申请' });
    fireEvent.click(createButtons[0]);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '选择申请路线' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /新西兰/ }));
    fireEvent.click(screen.getByRole('button', { name: /学习/ }));
    const studentBtn = screen.getByRole('button', { name: /新西兰 · 学习 · 自费学生签证/ });
    fireEvent.click(studentBtn);

    await waitFor(() => {
      expect(lastCreationResult).not.toBeNull();
    });

    expect(lastCreationResult?.success).toBe(true);
    if (!lastCreationResult || !lastCreationResult.success) {
      throw new Error('createWorkspaceApplication did not succeed');
    }

    const createdProject = lastCreationResult.project;
    const createdWorkspace = lastCreationResult.workspace;
    expect(createdProject.routeId).toBe('nz-student-fee-paying');
    // Alice now has 2 student visa applications
    const aliceApps = createdWorkspace.applications.filter(
      (a: { applicantPersonId: string }) => a.applicantPersonId === 'person-alice'
    );
    expect(aliceApps).toHaveLength(2);
  });

  it('when pending save fails on current application, creation is aborted and error is displayed', async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('checklist-view')).toBeInTheDocument();
    });

    // Fail pending save
    const saveDeferred = deferred<void>();
    storage.saveProject.mockReturnValue(saveDeferred.promise);

    fireEvent.click(screen.getByRole('button', { name: 'Update status' }));
    saveDeferred.reject(new Error('Save disk full'));

    // Open Hub and attempt to create application for Alice
    fireEvent.click(screen.getByRole('button', { name: '返回申请中心' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '申请中心' })).toBeInTheDocument();
    });

    const createButtons = screen.getAllByRole('button', { name: '新增申请' });
    fireEvent.click(createButtons[0]);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '选择申请路线' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /新西兰/ }));
    fireEvent.click(screen.getByRole('button', { name: /旅游 \/ 访问/ }));
    const visitorBtn = screen.getByRole('button', { name: /新西兰 · 旅游 \/ 访问 · 访客签证/ });
    fireEvent.click(visitorBtn);

    // Error alert is shown and createProjectAndWorkspace is never called
    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByText('保存当前申请失败，已取消创建以防止数据丢失。')).toBeInTheDocument();
    });

    expect(lastCreationResult).toBeNull();

    // Back to hub -> back to current application -> Alice remains active
    fireEvent.click(screen.getByRole('button', { name: '返回申请中心' }));
    fireEvent.click(screen.getByRole('button', { name: '返回当前申请' }));

    await waitFor(() => {
      expect(screen.getByTestId('active-project-id')).toHaveTextContent('app-alice-student');
    });
  });

  it('when storage throws during atomic creation, preserves current application and displays error', async () => {
    storage.createProjectAndWorkspace.mockRejectedValue(new Error('IndexedDB quota exceeded'));

    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('checklist-view')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '返回申请中心' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '申请中心' })).toBeInTheDocument();
    });

    const createButtons = screen.getAllByRole('button', { name: '新增申请' });
    fireEvent.click(createButtons[0]);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '选择申请路线' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /新西兰/ }));
    fireEvent.click(screen.getByRole('button', { name: /旅游 \/ 访问/ }));
    const visitorBtn = screen.getByRole('button', { name: /新西兰 · 旅游 \/ 访问 · 访客签证/ });
    fireEvent.click(visitorBtn);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByText('创建新申请失败，请检查浏览器存储设置后重试。')).toBeInTheDocument();
    });

    // Route view remains visible
    expect(screen.getByRole('heading', { name: '选择申请路线' })).toBeInTheDocument();
  });
});
