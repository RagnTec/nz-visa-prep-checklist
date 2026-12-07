import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { CURRENT_SAVED_PROJECT_SCHEMA_VERSION, type SavedProject } from '../src/domain/types';
import { prepareSavedWorkspaceForRead, type SavedWorkspace } from '../src/domain/workspacePersistence';
import { prepareSavedProjectForRead } from '../src/storage/projectMigration';
import { clearSavedScrollPosition, getSavedScrollPosition, setSavedScrollPosition } from '../src/storage/uiScroll';
import type { DeleteWorkspaceApplicationResult } from '../src/domain/workspaceApplicationDeletion';

let lastDeletionResult: DeleteWorkspaceApplicationResult | null = null;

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

describe('Slice 5E5A — Delete Inactive Application from Hub Integration', () => {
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
          applicationId: 'app-alice-visitor',
          applicantPersonId: 'person-alice',
          routeId: 'nz-visitor'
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
    surveyEvents.complete.length = 0;
    surveyEvents.valueChanged.length = 0;
    surveyEvents.pageChanged.length = 0;
    surveyEvents.validateQuestion.length = 0;

    clearSavedScrollPosition('app-alice-student');
    clearSavedScrollPosition('app-bob-visitor');
    clearSavedScrollPosition('app-alice-visitor');

    setSavedScrollPosition(150, 'app-alice-student');
    setSavedScrollPosition(300, 'app-bob-visitor');

    storage.saveProject.mockResolvedValue(undefined);
    storage.saveWorkspace.mockResolvedValue(undefined);
    storage.deleteProjectAndSaveWorkspace.mockResolvedValue(undefined);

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

  it('deletes inactive Application B from Hub while Application A remains active, untouched, and Hub open', async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('checklist-view')).toBeInTheDocument();
      expect(screen.getByTestId('active-project-id')).toHaveTextContent('app-alice-student');
      expect(screen.getByText('Alice Smith', { selector: '.context-applicant-name' })).toBeInTheDocument();
    });

    // Open Hub
    fireEvent.click(screen.getByRole('button', { name: '返回申请中心' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '申请中心' })).toBeInTheDocument();
    });

    // Bob has 1 application: app-bob-visitor
    expect(screen.getByText('Bob Jones')).toBeInTheDocument();
    expect(screen.queryByText('暂无申请')).not.toBeInTheDocument();

    // Locate Bob's inactive Visitor application card
    const bobSection = screen.getByText('Bob Jones').closest('.hub-person-section');
    expect(bobSection).toBeInstanceOf(HTMLElement);
    if (!(bobSection instanceof HTMLElement)) throw new Error('Expected HTMLElement');
    const bobCard = within(bobSection).getByText('新西兰 · 旅游/访问签证').closest('.hub-application-card');
    expect(bobCard).toBeInstanceOf(HTMLElement);
    if (!(bobCard instanceof HTMLElement)) throw new Error('Expected HTMLElement');
    expect(bobCard).not.toHaveClass('active');

    // Delete Bob's application: click "删除申请" on Bob's card
    const deleteBobBtn = within(bobCard).getByRole('button', { name: '删除申请' });
    fireEvent.click(deleteBobBtn);

    // Inline confirmation appears within Bob's card
    expect(
      within(bobCard).getByText('确认删除此申请？此操作会删除该申请在当前浏览器中的保存数据。')
    ).toBeInTheDocument();
    expect(within(bobCard).queryByText('app-bob-visitor')).not.toBeInTheDocument();

    // Click "确认删除"
    fireEvent.click(within(bobCard).getByRole('button', { name: '确认删除' }));

    // Atomic deleteWorkspaceApplication is called with target applicationId
    await waitFor(() => {
      expect(lastDeletionResult).not.toBeNull();
    });

    expect(lastDeletionResult?.success).toBe(true);
    if (!lastDeletionResult || !lastDeletionResult.success) {
      throw new Error('deleteWorkspaceApplication did not succeed');
    }

    expect(lastDeletionResult.removedApplicationIdentity.applicationId).toBe('app-bob-visitor');
    const updatedWs = lastDeletionResult.workspace;
    // Updated workspace no longer contains Bob's application
    expect(updatedWs.applications).toHaveLength(2);
    expect(updatedWs.applications.some((a: { applicationId: string }) => a.applicationId === 'app-bob-visitor')).toBe(false);
    // Alice's applications remain in updated workspace
    expect(updatedWs.applications.some((a: { applicationId: string }) => a.applicationId === 'app-alice-student')).toBe(true);
    expect(updatedWs.applications.some((a: { applicationId: string }) => a.applicationId === 'app-alice-visitor')).toBe(true);
    // Relationships and people remain intact
    expect(updatedWs.relationships).toHaveLength(1);
    expect(updatedWs.people).toHaveLength(2);

    // Person Fact Profile was never touched
    expect(storage.deletePersonFactProfile).not.toHaveBeenCalled();

    // Hub remains open and Bob now shows "暂无申请"
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '申请中心' })).toBeInTheDocument();
      expect(screen.getByText('Bob Jones')).toBeInTheDocument();
      expect(screen.getByText('暂无申请')).toBeInTheDocument();
    });

    // Scroll position for Bob is cleared, but Alice's scroll position remains
    expect(getSavedScrollPosition('app-bob-visitor')).toBeNull();
    expect(getSavedScrollPosition('app-alice-student')).toBe(150);

    // Return to current application: Alice is active, untouched
    fireEvent.click(screen.getByRole('button', { name: '返回当前申请' }));

    await waitFor(() => {
      expect(screen.getByTestId('checklist-view')).toBeInTheDocument();
      expect(screen.getByTestId('active-project-id')).toHaveTextContent('app-alice-student');
      expect(screen.getByText('Alice Smith', { selector: '.context-applicant-name' })).toBeInTheDocument();
      expect(screen.getByTestId('study-offer-status')).toHaveTextContent('prepared');
    });
  });

  it('when delete storage operation fails, preserves applications, keeps Hub open, and displays concise error', async () => {
    storage.deleteProjectAndSaveWorkspace.mockRejectedValue(new Error('IndexedDB delete failed'));

    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('checklist-view')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '返回申请中心' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '申请中心' })).toBeInTheDocument();
    });

    const bobSection = screen.getByText('Bob Jones').closest('.hub-person-section');
    expect(bobSection).toBeInstanceOf(HTMLElement);
    if (!(bobSection instanceof HTMLElement)) throw new Error('Expected HTMLElement');
    const bobCard = within(bobSection).getByText('新西兰 · 旅游/访问签证').closest('.hub-application-card');
    expect(bobCard).toBeInstanceOf(HTMLElement);
    if (!(bobCard instanceof HTMLElement)) throw new Error('Expected HTMLElement');
    const deleteBobBtn = within(bobCard).getByRole('button', { name: '删除申请' });
    fireEvent.click(deleteBobBtn);

    fireEvent.click(within(bobCard).getByRole('button', { name: '确认删除' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByText('删除申请失败，本地数据未发生变更。')).toBeInTheDocument();
    });

    // Hub remains open
    expect(screen.getByRole('heading', { name: '申请中心' })).toBeInTheDocument();
    // Bob's application remains visible (not empty state)
    expect(screen.queryByText('暂无申请')).not.toBeInTheDocument();
    // Bob's scroll position is NOT cleared on failure
    expect(getSavedScrollPosition('app-bob-visitor')).toBe(300);
  });

  it('deleting an inactive application does not alter the active application runtime state or survey', async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('checklist-view')).toBeInTheDocument();
      expect(screen.getByTestId('active-project-id')).toHaveTextContent('app-alice-student');
    });

    fireEvent.click(screen.getByRole('button', { name: '返回申请中心' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '申请中心' })).toBeInTheDocument();
    });

    // Locate Alice's inactive visitor application card
    const aliceSection = screen.getByText('Alice Smith').closest('.hub-person-section');
    expect(aliceSection).toBeInstanceOf(HTMLElement);
    if (!(aliceSection instanceof HTMLElement)) throw new Error('Expected HTMLElement');
    const aliceVisitorCard = within(aliceSection).getByText('新西兰 · 旅游/访问签证').closest('.hub-application-card');
    expect(aliceVisitorCard).toBeInstanceOf(HTMLElement);
    if (!(aliceVisitorCard instanceof HTMLElement)) throw new Error('Expected HTMLElement');
    expect(aliceVisitorCard).not.toHaveClass('active');

    // Delete Alice's inactive visitor application
    fireEvent.click(within(aliceVisitorCard).getByRole('button', { name: '删除申请' }));
    fireEvent.click(within(aliceVisitorCard).getByRole('button', { name: '确认删除' }));

    await waitFor(() => {
      expect(lastDeletionResult).not.toBeNull();
    });

    expect(lastDeletionResult?.success).toBe(true);
    if (!lastDeletionResult || !lastDeletionResult.success) {
      throw new Error('deleteWorkspaceApplication did not succeed');
    }

    expect(lastDeletionResult.removedApplicationIdentity.applicationId).toBe('app-alice-visitor');

    // Return to current application
    fireEvent.click(screen.getByRole('button', { name: '返回当前申请' }));

    // Alice's active student application remains active, checklist available, answers and statuses preserved
    await waitFor(() => {
      expect(screen.getByTestId('checklist-view')).toBeInTheDocument();
      expect(screen.getByTestId('active-project-id')).toHaveTextContent('app-alice-student');
      expect(screen.getByText('Alice Smith', { selector: '.context-applicant-name' })).toBeInTheDocument();
      expect(screen.getByTestId('study-offer-status')).toHaveTextContent('prepared');
    });
  });
});
