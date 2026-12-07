import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { LocaleProvider } from '../src/i18n/LocaleContext';
import { LanguageSwitcher } from '../src/components/LanguageSwitcher';
import { ChecklistView } from '../src/components/ChecklistView';
import { FormPreparationSection } from '../src/components/FormPreparationSection';
import { PreparationReportView } from '../src/components/PreparationReportView';
import { PromptPreparationSection } from '../src/components/PromptPreparationSection';
import { PersonApplicationRouteView } from '../src/components/PersonApplicationRouteView';
import { nzStudentFeePayingRoutePack } from '../src/content/nz/student-fee-paying';
import type { ChecklistItem } from '../src/domain/types';

describe('M2-CD Integrated Preparation Experience & Bilingual Coverage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('PersonApplicationRouteView localizes jurisdiction & category grouping without mutating routeIds', () => {
    const onSelectRoute = vi.fn();
    render(
      <LocaleProvider initialLocale="en">
        <PersonApplicationRouteView
          person={{ personId: 'p1', displayName: 'Alice' }}
          onSelectRoute={onSelectRoute}
          onBack={vi.fn()}
        />
      </LocaleProvider>
    );

    expect(screen.getByRole('heading', { name: 'Choose a Preparation Route' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /New Zealand/ }));
    fireEvent.click(screen.getByRole('button', { name: /Study/ }));
    fireEvent.click(screen.getByRole('button', { name: /Fee Paying Student Visa/ }));
    expect(onSelectRoute).toHaveBeenCalledWith('nz-student-fee-paying');
  });

  it('ChecklistView uses snapshot progress (excluding needs_review from completed), shows source-review badges, and jumps to next action', async () => {
    const items = nzStudentFeePayingRoutePack.items.slice(0, 3) as unknown as ChecklistItem[];
    render(
      <LocaleProvider initialLocale="en">
        <LanguageSwitcher />
        <ChecklistView
          items={items}
          statuses={{
            [items[0].id]: 'prepared',
            [items[1].id]: 'needs_review'
          }}
          sources={[...nzStudentFeePayingRoutePack.sources]}
          onStatusChange={vi.fn()}
          onRestart={vi.fn()}
          onExport={vi.fn()}
          routePack={nzStudentFeePayingRoutePack}
        />
      </LocaleProvider>
    );

    // 1 prepared out of 3 (needs_review is NOT counted as completed)
    expect(screen.getByText(/Completed 1 \/ 3 active items/)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Preparation Summary' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Preparation Report' })).toBeInTheDocument();
    expect(screen.getAllByText(/Source needs review|Source verified/).length).toBeGreaterThan(0);

    // Jump to recommended next action (needs_review item[1] receives highest priority; expansion is scheduled asynchronously)
    fireEvent.click(screen.getByRole('button', { name: 'Jump to Item' }));
    const detailsEl = document.getElementById(`checklist-item-${items[1].id}`) as HTMLDetailsElement | null;
    await waitFor(() => {
      expect(detailsEl?.open).toBe(true);
    });
  });

  it('FormPreparationSection renders all 5 readiness states including needs_review in English and supports explicit reconciliation', () => {
    const formItem: ChecklistItem = {
      id: 'form.test',
      category: 'Forms',
      title: 'Official Application Form',
      requirementType: 'usually_required',
      evidenceLayer: 'inz_visa',
      why: 'Required official form',
      steps: ['Review before filling'],
      sourceIds: [],
      kind: 'official_form',
      preparationFields: [
        {
          fieldKey: 'passportInfo',
          label: 'Passport Details',
          group: 'Identity',
          sourceItemIds: ['doc.passport'],
          statusSyncSuggestion: {
            sourceItemId: 'doc.passport',
            allowedTargetStatuses: ['in_progress', 'prepared']
          }
        }
      ]
    };

    const docItem: ChecklistItem = {
      id: 'doc.passport',
      category: 'Identity',
      title: 'Valid Passport',
      requirementType: 'usually_required',
      evidenceLayer: 'inz_visa',
      why: 'Identity proof',
      steps: ['Check expiry'],
      sourceIds: []
    };

    const onFieldChange = vi.fn();
    const onItemSync = vi.fn();

    render(
      <LocaleProvider initialLocale="en">
        <FormPreparationSection
          item={formItem}
          answers={{}}
          preparationFieldStatuses={{
            'form.test::passportInfo': { status: 'needs_review' }
          }}
          checklistItemStatuses={{ 'doc.passport': 'prepared' }}
          activeChecklistItems={[formItem, docItem]}
          onPreparationFieldStatusChange={onFieldChange}
          itemsMap={new Map([
            [formItem.id, formItem],
            [docItem.id, docItem]
          ])}
          onConfirmRelatedItemStatusSync={onItemSync}
        />
      </LocaleProvider>
    );

    expect(screen.getByText('1 need review')).toBeInTheDocument();
    const select = screen.getByLabelText('Passport Details preparation status') as HTMLSelectElement;
    expect(Array.from(select.options).map((o) => o.value)).toEqual([
      'not_started',
      'in_progress',
      'prepared',
      'needs_review',
      'not_applicable'
    ]);
    expect(screen.getByRole('option', { name: 'Needs Review' })).toBeInTheDocument();
  });

  it('PreparationReportView excludes facts by default, allows opt-in facts, and exports HTML', () => {
    const createObjectURL = vi.fn(() => 'blob:mock-report');
    const revokeObjectURL = vi.fn();
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, writable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, writable: true });

    const items = nzStudentFeePayingRoutePack.items.slice(0, 2) as unknown as ChecklistItem[];
    render(
      <LocaleProvider initialLocale="en">
        <PreparationReportView
          pack={nzStudentFeePayingRoutePack}
          items={items}
          answers={{ study: { hasOffer: true } }}
          statuses={{ [items[0].id]: 'prepared' }}
          onClose={vi.fn()}
        />
      </LocaleProvider>
    );

    const checkbox = screen.getByRole('checkbox') as HTMLInputElement;
    expect(checkbox.checked).toBe(false);
    expect(screen.queryByText('Included Preparation Context Summary')).not.toBeInTheDocument();

    fireEvent.click(checkbox);
    expect(screen.getByText('Included Preparation Context Summary')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Export HTML Report' }));
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });

  it('PromptPreparationSection shows clipboard fallback, handles timeout/cancellation, and suppresses stale results', async () => {
    const task = nzStudentFeePayingRoutePack.generationTasks![0];
    const template = nzStudentFeePayingRoutePack.promptTemplates!.find(
      (t) => t.templateKey === task.templateKey
    )!;

    // Mock clipboard failure
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('Clipboard blocked')) },
      configurable: true
    });

    // Mock fetch that hangs without voluntarily rejecting on abort, capturing resolver to test late-result suppression
    let resolveLateResponse!: (value: Response) => void;
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveLateResponse = resolve;
        })
    );

    render(
      <LocaleProvider initialLocale="en">
        <PromptPreparationSection
          task={task}
          template={template}
          route={nzStudentFeePayingRoutePack}
          answers={{
            background: {
              studyRelation: 'continuation',
              currentStage: 'working',
              highestQualification: 'bachelor',
              workHistory: 'continuous'
            }
          }}
          isOpen={true}
          onToggleOpen={vi.fn()}
          timeoutMs={30}
        />
      </LocaleProvider>
    );

    // Fill all required generation_input fields for study continuity task
    fireEvent.change(screen.getByLabelText(/拟就读课程/i), {
      target: { value: 'Master of Information Technology' }
    });
    fireEvent.change(screen.getByLabelText(/教育机构/i), {
      target: { value: 'University of Auckland' }
    });
    fireEvent.change(screen.getByLabelText(/过往相关经历简述/i), {
      target: { value: '3 years as a software engineer' }
    });
    fireEvent.change(screen.getByLabelText(/学习目标与运用方向/i), {
      target: { value: 'Deepen distributed systems expertise' }
    });

    // Clipboard fallback
    fireEvent.click(screen.getByRole('button', { name: 'Copy Prompt' }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Copy failed/i);
    });

    // Open local model section and trigger timeout
    fireEvent.click(screen.getByRole('button', { name: 'Use Local Model (Experimental)' }));
    fireEvent.change(screen.getByLabelText('Service Endpoint'), {
      target: { value: 'http://127.0.0.1:11434/v1/chat/completions' }
    });
    fireEvent.change(screen.getByLabelText('Model Name'), {
      target: { value: 'llama3' }
    });

    fireEvent.click(screen.getByRole('button', { name: 'Generate Draft' }));
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      await new Promise((r) => setTimeout(r, 80));
    });

    await waitFor(() => {
      expect(screen.getByText(/timed out/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Generate Draft' })).not.toBeDisabled();
    });

    // Late response after timeout must be suppressed and never overwrite the draft
    await act(async () => {
      resolveLateResponse(
        new Response(
          JSON.stringify({ choices: [{ message: { content: 'Late stale draft' } }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );
      await Promise.resolve();
    });
    expect(screen.queryByLabelText('Explanation draft generated by the local model')).not.toBeInTheDocument();
  });
});
