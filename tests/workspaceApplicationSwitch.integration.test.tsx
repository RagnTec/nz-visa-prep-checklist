import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { CURRENT_SAVED_PROJECT_SCHEMA_VERSION, type SavedProject } from '../src/domain/types';
import { prepareSavedWorkspaceForRead, type SavedWorkspace } from '../src/domain/workspacePersistence';
import { prepareSavedProjectForRead } from '../src/storage/projectMigration';

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, reject, resolve };
}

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

describe('Slice 5E3B — Existing Application Switch Integration', () => {
  const sampleWorkspaceRecord: SavedWorkspace = {
    id: 'default',
    schemaVersion: 1,
    workspace: {
      people: [
        { personId: 'person-alice', displayName: 'Alice Smith' },
        { personId: 'person-bob', displayName: 'Bob Jones' }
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

  const projectBob: SavedProject = {
    id: 'app-bob-visitor',
    routeId: 'nz-visitor',
    schemaVersion: CURRENT_SAVED_PROJECT_SCHEMA_VERSION,
    surveyCompleted: true,
    answers: {
      scope: { isAdultApplicant: 'yes' },
      visit: { primaryPurpose: 'tourism_holiday' },
      travel: { hasSpecificDates: 'no_approximate', intendedStayDuration: 'up_to_1_month', outwardTravelBasis: 'already_booked' },
      funding: { fundingSource: 'self_funded', hasPrepaidAccommodation: 'yes', selfFundingEvidenceTypes: ['bank_statements'] },
      genuineVisitor: { employmentOrStudyStatus: 'employed', hasVisaDeclineHistory: 'no' },
      health: { hasTbRiskHistory: 'no', hasSignificantMedicalCondition: 'no' },
      character: { totalStayInNz24MonthsOrMore: 'no', hasCriminalOrRemovalHistory: 'no' },
      identity: { hasValidPassport: 'yes', passportValidityConfirmed: 'yes', hasOtherNames: 'no' }
    },
    statuses: { 'identity.passport': 'in_progress' },
    updatedAt: '2026-09-02T11:00:00.000Z'
  };

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    surveyEvents.complete.length = 0;
    surveyEvents.valueChanged.length = 0;
    surveyEvents.pageChanged.length = 0;
    surveyEvents.validateQuestion.length = 0;

    storage.saveProject.mockResolvedValue(undefined);
    storage.saveWorkspace.mockResolvedValue(undefined);

    storage.loadWorkspace.mockResolvedValue(prepareSavedWorkspaceForRead(sampleWorkspaceRecord));

    storage.loadProject.mockImplementation(async (id = 'default') => {
      if (id === 'default' || id === 'app-alice-student') {
        return prepareSavedProjectForRead(projectAlice);
      }
      if (id === 'app-bob-visitor') {
        return prepareSavedProjectForRead(projectBob);
      }
      return undefined;
    });

    storage.loadProjectById.mockImplementation(async (id: string) => {
      return storage.loadProject(id);
    });
  });

  it('switches from Application A to Application B, flushes pending save, and updates App state', async () => {
    render(<App />);

    // Initially loads Alice's student visa checklist
    await waitFor(() => {
      expect(screen.getByTestId('checklist-view')).toBeInTheDocument();
      expect(screen.getByTestId('active-project-id')).toHaveTextContent('app-alice-student');
      expect(screen.getByText('Alice Smith', { selector: '.context-applicant-name' })).toBeInTheDocument();
    });

    // Open Application Hub
    fireEvent.click(screen.getByRole('button', { name: '返回申请中心' }));

    await waitFor(() => {
      expect(screen.getByText('申请中心')).toBeInTheDocument();
      expect(screen.getByText('Alice Smith')).toBeInTheDocument();
      expect(screen.getByText('Bob Jones')).toBeInTheDocument();
    });

    // Click "打开申请" on Bob's application
    const openButtons = screen.getAllByRole('button', { name: '打开申请' });
    expect(openButtons).toHaveLength(1);
    fireEvent.click(openButtons[0]);

    // Hub closes and Bob's checklist is installed
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: '申请中心' })).not.toBeInTheDocument();
      expect(screen.getByTestId('checklist-view')).toBeInTheDocument();
      expect(screen.getByTestId('active-project-id')).toHaveTextContent('app-bob-visitor');
      expect(screen.getByText('Bob Jones', { selector: '.context-applicant-name' })).toBeInTheDocument();
    });

    // Verify storage.loadProjectById was called with Bob's applicationId
    expect(storage.loadProjectById).toHaveBeenCalledWith('app-bob-visitor');
  });

  it('clicking return or switching to current active application is a no-op apart from closing Hub', async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('checklist-view')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '返回申请中心' }));

    await waitFor(() => {
      expect(screen.getByText('申请中心')).toBeInTheDocument();
    });

    // Alice's application has "返回此申请"
    fireEvent.click(screen.getByRole('button', { name: '返回此申请' }));

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: '申请中心' })).not.toBeInTheDocument();
      expect(screen.getByTestId('active-project-id')).toHaveTextContent('app-alice-student');
    });

    // No redundant loadProjectById calls for the already active project
    expect(storage.loadProjectById).not.toHaveBeenCalled();
  });

  it('when target SavedProject is missing (project_not_found), leaves A active and displays generic error in Hub', async () => {
    // Bob's project returns undefined (missing from storage)
    storage.loadProject.mockImplementation(async (id = 'default') => {
      if (id === 'default' || id === 'app-alice-student') {
        return prepareSavedProjectForRead(projectAlice);
      }
      return undefined;
    });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('checklist-view')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '返回申请中心' }));

    await waitFor(() => {
      expect(screen.getByText('申请中心')).toBeInTheDocument();
    });

    const openBtn = screen.getByRole('button', { name: '打开申请' });
    fireEvent.click(openBtn);

    // Hub stays open and displays generic error
    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByText('无法打开该申请，本地申请记录可能不完整或与当前版本不兼容。')).toBeInTheDocument();
    });

    // Close hub and verify Alice is still active
    fireEvent.click(screen.getByRole('button', { name: '返回当前申请' }));

    await waitFor(() => {
      expect(screen.getByTestId('active-project-id')).toHaveTextContent('app-alice-student');
    });
  });

  it('when storage throws an error during switch, leaves A active and displays storage error in Hub', async () => {
    storage.loadProjectById.mockRejectedValue(new Error('IndexedDB blocked'));

    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('checklist-view')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '返回申请中心' }));

    await waitFor(() => {
      expect(screen.getByText('申请中心')).toBeInTheDocument();
    });

    const openBtn = screen.getByRole('button', { name: '打开申请' });
    fireEvent.click(openBtn);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByText('无法使用浏览器本地存储。你仍可继续使用，但本次内容可能无法自动保存。')).toBeInTheDocument();
    });

    // Alice remains active
    fireEvent.click(screen.getByRole('button', { name: '返回当前申请' }));
    await waitFor(() => {
      expect(screen.getByTestId('active-project-id')).toHaveTextContent('app-alice-student');
    });
  });

  it('when pending save fails, aborts switch to prevent data loss', async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('checklist-view')).toBeInTheDocument();
    });

    // Make next saveProject fail
    const saveDeferred = deferred<void>();
    storage.saveProject.mockReturnValue(saveDeferred.promise);

    // Trigger status change on current Application A, which queues a real saveProject call
    fireEvent.click(screen.getByRole('button', { name: 'Update status' }));
    expect(storage.saveProject).toHaveBeenCalled();

    // Reject the pending save
    saveDeferred.reject(new Error('Save disk full'));

    // Try to open Hub and switch A -> B
    fireEvent.click(screen.getByRole('button', { name: '返回申请中心' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '申请中心' })).toBeInTheDocument();
    });

    const openBtn = screen.getByRole('button', { name: '打开申请' });
    fireEvent.click(openBtn);

    // Target loading is not allowed to replace A; exact abort error message is visible
    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByText('保存当前申请失败，已取消切换以防止数据丢失。')).toBeInTheDocument();
    });

    // Storage load for Bob was never initiated
    expect(storage.loadProjectById).not.toHaveBeenCalledWith('app-bob-visitor');

    // Hub remains open
    expect(screen.getByRole('heading', { name: '申请中心' })).toBeInTheDocument();

    // Close Hub and prove Application A remains active
    fireEvent.click(screen.getByRole('button', { name: '返回当前申请' }));
    await waitFor(() => {
      expect(screen.getByTestId('active-project-id')).toHaveTextContent('app-alice-student');
      expect(screen.getByText('Alice Smith', { selector: '.context-applicant-name' })).toBeInTheDocument();
    });
  });

  it('a subsequent successful save clears pending-save failure and allows switching', async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('checklist-view')).toBeInTheDocument();
    });

    // 1. First save fails
    const firstSave = deferred<void>();
    storage.saveProject.mockReturnValueOnce(firstSave.promise);

    fireEvent.click(screen.getByRole('button', { name: 'Update status' }));
    firstSave.reject(new Error('Transient IO error'));

    // 2. Second save succeeds
    storage.saveProject.mockResolvedValueOnce(undefined);
    fireEvent.click(screen.getByRole('button', { name: 'Update status' }));

    // 3. Open Hub and switch A -> B
    fireEvent.click(screen.getByRole('button', { name: '返回申请中心' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '申请中心' })).toBeInTheDocument();
    });

    const openBtn = screen.getByRole('button', { name: '打开申请' });
    fireEvent.click(openBtn);

    // Switch succeeds now that the save failure is cleared
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: '申请中心' })).not.toBeInTheDocument();
      expect(screen.getByTestId('active-project-id')).toHaveTextContent('app-bob-visitor');
    });
  });

  it('legacy non-Workspace flow operates without Workspace or Hub access', async () => {
    storage.loadWorkspace.mockResolvedValue({ kind: 'empty' });
    storage.loadProject.mockResolvedValue(prepareSavedProjectForRead(projectAlice));

    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('checklist-view')).toBeInTheDocument();
    });

    // Neither Hub nor Person Profile buttons are rendered in legacy mode
    expect(screen.queryByRole('button', { name: '返回申请中心' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '申请人档案' })).not.toBeInTheDocument();
  });
});
