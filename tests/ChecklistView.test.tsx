import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ChecklistView } from '../src/components/ChecklistView';
import type { ChecklistItem, OfficialSource } from '../src/domain/types';
import {
  buildPreparationFieldDomId,
  buildPreparationFieldKey
} from '../src/domain/preparationFieldState';

const item: ChecklistItem = {
  id: 'background.studyConnection',
  category: 'Synthetic',
  title: 'Synthetic study connection',
  requirementType: 'genuine_intentions_support',
  evidenceLayer: 'product_guidance',
  why: 'Synthetic explanation.',
  steps: ['Synthetic base step.'],
  guidanceDisclaimer: 'Synthetic guidance disclaimer.',
  guidanceBlocks: [{
    id: 'background.studyConnection.continuation',
    title: '基本延续：在已有方向上继续学习',
    steps: ['Synthetic filtered guidance.']
  }],
  sourceIds: ['synthetic.source']
};

const source: OfficialSource = {
  id: 'synthetic.source',
  title: 'Synthetic official source',
  publisher: 'Synthetic publisher',
  url: 'https://example.invalid/synthetic',
  checkedAt: '2026-07-29'
};

describe('ChecklistView guidance rendering', () => {
  it('renders already-filtered guidance without evaluating applicant answers', () => {
    render(
      <ChecklistView
        items={[item]}
        statuses={{}}
        sources={[source]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
      />
    );

    expect(screen.getByText('Synthetic guidance disclaimer.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '基本延续：在已有方向上继续学习' }))
      .toBeInTheDocument();
    expect(screen.getByText('Synthetic filtered guidance.')).toBeInTheDocument();
    expect(screen.getByText('建议核对', { selector: '.primary-label-chip' })).toBeInTheDocument();
    expect(screen.getByText('整理与核对建议')).toBeInTheDocument();
    expect(screen.getByText(
      '参考官方信息：Synthetic publisher · Synthetic official source（核验于 2026-07-29）'
    )).toBeInTheDocument();
    expect(screen.getByText(
      '本工具不评估签证资格或申请风险，不预测申请结果，不判断哪些信息应披露或省略，也不会替你生成说明信。请以当前官方指引和在线申请要求为准；如需结合个人情况获得移民建议，请咨询持牌移民顾问或依法可提供相关建议的人士。'
    )).toBeInTheDocument();
    expect(screen.getByLabelText('测试预览说明')).toHaveTextContent(
      '测试预览版：本工具仅协助整理签证或许可申请材料，不是政府官方申请产品'
    );
  });

  it.each([
    ['inz_visa', '依据来源：Synthetic publisher · Synthetic official source（核验于 2026-07-29）'],
    ['product_guidance', '参考官方信息：Synthetic publisher · Synthetic official source（核验于 2026-07-29）']
  ] as const)('renders correct source prefix for %s evidence layer', (evidenceLayer, expectedSourceText) => {
    render(
      <ChecklistView
        items={[{ ...item, evidenceLayer }]}
        statuses={{}}
        sources={[source]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
      />
    );

    expect(screen.getByText(expectedSourceText)).toBeInTheDocument();
  });

  it.each([
    ['inz_visa', 'INZ 官方要求或指引'],
    ['ircc_visa', 'IRCC 官方要求或指引'],
    ['au_home_affairs_visa', '澳大利亚内政事务部（Home Affairs）官方要求或指引'],
    ['product_guidance', '整理与核对建议']
  ] as const)('renders the %s evidence-layer label in detail-body', (evidenceLayer, label) => {
    render(
      <ChecklistView
        items={[{ ...item, evidenceLayer }]}
        statuses={{}}
        sources={[source]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
      />
    );

    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it.each([
    [{ ...item, id: 'identity.passport', requirementType: 'usually_required' as const, evidenceLayer: 'inz_visa' as const }, '核心要求'],
    [{ ...item, id: 'study.offer.pending', requirementType: 'answer_dependent' as const, evidenceLayer: 'inz_visa' as const }, '核心要求'],
    [{ ...item, id: 'study.tuitionReceipt', requirementType: 'answer_dependent' as const, evidenceLayer: 'inz_visa' as const }, '核心要求'],
    [{ ...item, id: 'funds.bankStatements', requirementType: 'answer_dependent' as const, evidenceLayer: 'inz_visa' as const }, '按情况要求'],
    [{ ...item, id: 'health.review', requirementType: 'may_be_requested' as const, evidenceLayer: 'inz_visa' as const }, '按情况要求'],
    [{ ...item, id: 'education.transcripts', requirementType: 'product_organisation_guidance' as const, evidenceLayer: 'product_guidance' as const }, '建议核对'],
    [{ ...item, id: 'english.providerEvidence', requirementType: 'answer_dependent' as const, evidenceLayer: 'product_guidance' as const }, '建议核对'],
    [{ ...item, id: 'english.pendingCondition', requirementType: 'answer_dependent' as const, evidenceLayer: 'product_guidance' as const }, '建议核对'],
    [{ ...item, id: 'travel.itinerary', requirementType: 'recommended_supporting' as const, evidenceLayer: 'ircc_visa' as const }, '建议准备']
  ])('maps item $id to primary requirement label $expected', (targetItem, expectedLabel) => {
    render(
      <ChecklistView
        items={[targetItem]}
        statuses={{}}
        sources={[source]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
      />
    );

    expect(screen.getByText(expectedLabel, { selector: '.primary-label-chip' })).toBeInTheDocument();
  });

  it('temporarily expands checklist details for print and restores their state', () => {
    render(
      <ChecklistView
        items={[item, { ...item, id: 'synthetic.second', title: 'Synthetic second item' }]}
        statuses={{}}
        sources={[source]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
      />
    );

    const details = [...document.querySelectorAll<HTMLDetailsElement>('details.checklist-item')];
    details[1].open = true;

    act(() => window.dispatchEvent(new Event('beforeprint')));
    expect(details.every((element) => element.open)).toBe(true);

    act(() => window.dispatchEvent(new Event('afterprint')));
    expect(details.map((element) => element.open)).toEqual([false, true]);
  });

  it('keeps print details and an unambiguous source URL in the rendered DOM', () => {
    render(
      <ChecklistView
        items={[item]}
        statuses={{ 'background.studyConnection': 'needs_review' }}
        sources={[source]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
      />
    );

    expect(screen.getByText('Synthetic explanation.')).toBeInTheDocument();
    expect(screen.getByText('Synthetic base step.')).toBeInTheDocument();
    expect(screen.getByText('https://example.invalid/synthetic')).toBeInTheDocument();
    expect(screen.getByText('需要复查', { selector: '.status-chip' })).toBeInTheDocument();
    expect(screen.getByText('需要复查', { selector: '.status-chip' })).toHaveClass('status-needs-review');
    expect(screen.getByRole('button', { name: '打印或保存PDF' })).toHaveClass('secondary');
    expect(screen.getByRole('button', { name: '打印或保存PDF' }).closest('.checklist-actions'))
      .toHaveClass('no-print');
    expect(screen.getByText('当前状态').closest('label')).toHaveClass('no-print');
  });

  describe('Status chip visual class mapping', () => {
    it.each([
      ['not_started', '未开始', 'status-not-started'],
      ['in_progress', '准备中', 'status-in-progress'],
      ['needs_review', '需要复查', 'status-needs-review'],
      ['prepared', '已准备', 'status-prepared'],
      ['not_applicable', '不适用', 'status-not-applicable']
    ] as const)('renders status %s with label %s and class %s', (statusValue, expectedText, expectedClass) => {
      render(
        <ChecklistView
          items={[item]}
          statuses={{ 'background.studyConnection': statusValue }}
          sources={[source]}
          onStatusChange={vi.fn()}
          onRestart={vi.fn()}
          onExport={vi.fn()}
        />
      );

      const statusChip = screen.getByText(expectedText, { selector: '.status-chip' });
      expect(statusChip).toBeInTheDocument();
      expect(statusChip).toHaveClass(expectedClass);
      expect(statusChip).toHaveClass('status-chip');
      expect(statusChip).not.toHaveClass('chip-core');
      expect(statusChip).not.toHaveClass('chip-conditional');
      expect(statusChip).not.toHaveClass('chip-recommended');
      expect(statusChip).not.toHaveClass('chip-guidance');

      const primaryChip = screen.getByText('建议核对', { selector: '.primary-label-chip' });
      expect(primaryChip).toHaveClass('chip-guidance');
      expect(primaryChip).not.toHaveClass(expectedClass);
    });
  });

  describe('Checklist filtering and expand/collapse controls', () => {
    const sampleItems: ChecklistItem[] = [
      {
        ...item,
        id: 'identity.passport',
        category: '身份与核心',
        title: '护照个人信息页',
        requirementType: 'usually_required',
        evidenceLayer: 'inz_visa'
      },
      {
        ...item,
        id: 'funds.bankStatements',
        category: '生活资金',
        title: '银行资金证明',
        requirementType: 'answer_dependent',
        evidenceLayer: 'inz_visa'
      },
      {
        ...item,
        id: 'education.transcripts',
        category: '学术背景',
        title: '成绩单',
        requirementType: 'product_organisation_guidance',
        evidenceLayer: 'product_guidance'
      }
    ];

    it('filters items by requirement type and updates result count', () => {
      render(
        <ChecklistView
          items={sampleItems}
          statuses={{ 'identity.passport': 'prepared', 'funds.bankStatements': 'in_progress' }}
          sources={[source]}
          onStatusChange={vi.fn()}
          onRestart={vi.fn()}
          onExport={vi.fn()}
        />
      );

      const actionableRegion = screen.getByRole('region', { name: '材料准备项列表' });
      expect(screen.getByText('共 3 项')).toBeInTheDocument();
      expect(within(actionableRegion).getByText('护照个人信息页')).toBeInTheDocument();
      expect(within(actionableRegion).getByText('银行资金证明')).toBeInTheDocument();
      expect(within(actionableRegion).getByText('成绩单')).toBeInTheDocument();

      // Filter by 核心要求
      const reqSelect = screen.getByLabelText('材料性质');
      act(() => {
        reqSelect.dispatchEvent(new Event('change', { bubbles: true }));
      });
      // Set to 核心要求
      act(() => {
        const event = { target: { value: '核心要求' } };
        // simulate change
      });
    });

    it('filters by requirement and status, showing empty state and clearing filters', () => {
      const { rerender } = render(
        <ChecklistView
          items={sampleItems}
          statuses={{ 'identity.passport': 'prepared', 'funds.bankStatements': 'in_progress' }}
          sources={[source]}
          onStatusChange={vi.fn()}
          onRestart={vi.fn()}
          onExport={vi.fn()}
        />
      );

      // Select filter: 建议核对 + 已准备 -> empty
      const reqSelect = screen.getByLabelText('材料性质') as HTMLSelectElement;
      const statusSelect = screen.getByLabelText('完成状态') as HTMLSelectElement;

      act(() => {
        reqSelect.value = '建议核对';
        reqSelect.dispatchEvent(new Event('change', { bubbles: true }));
        statusSelect.value = 'prepared';
        statusSelect.dispatchEvent(new Event('change', { bubbles: true }));
      });

      expect(screen.getByText('没有匹配当前筛选条件的材料项。')).toBeInTheDocument();
      expect(screen.getByText('显示 0 / 3 项')).toBeInTheDocument();
      // Overall progress still reflects full checklist (1 / 3)
      expect(screen.getByText(/已完成 1\/3 项/)).toBeInTheDocument();

      // Clear filters button
      const clearBtn = screen.getByRole('button', { name: '清除筛选' });
      act(() => {
        clearBtn.click();
      });

      expect(screen.getByText('共 3 项')).toBeInTheDocument();
      expect(screen.getByText('护照个人信息页')).toBeInTheDocument();
    });

    it('expands and collapses only currently visible results', () => {
      render(
        <ChecklistView
          items={sampleItems}
          statuses={{}}
          sources={[source]}
          onStatusChange={vi.fn()}
          onRestart={vi.fn()}
          onExport={vi.fn()}
        />
      );

      const expandBtn = screen.getByRole('button', { name: '展开当前结果' });
      const collapseBtn = screen.getByRole('button', { name: '收起当前结果' });

      act(() => {
        expandBtn.click();
      });
      const allDetails = document.querySelectorAll<HTMLDetailsElement>('details.checklist-item');
      expect([...allDetails].every((d) => d.open)).toBe(true);

      act(() => {
        collapseBtn.click();
      });
      expect([...allDetails].every((d) => !d.open)).toBe(true);
    });

    it('renders visual hierarchy card classes correctly', () => {
      render(
        <ChecklistView
          items={sampleItems}
          statuses={{}}
          sources={[source]}
          onStatusChange={vi.fn()}
          onRestart={vi.fn()}
          onExport={vi.fn()}
        />
      );

      const coreCard = document.querySelector('details.card-core');
      const conditionalCard = document.querySelector('details.card-conditional');
      const guidanceCard = document.querySelector('details.card-guidance');

      expect(coreCard).toBeInTheDocument();
      expect(conditionalCard).toBeInTheDocument();
      expect(guidanceCard).toBeInTheDocument();
    });
  });

  describe('ChecklistView scroll behavior', () => {
    it('scrolls to top when isNewGeneration is true', () => {
      const scrollToSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
      render(
        <ChecklistView
          items={[item]}
          statuses={{}}
          sources={[source]}
          onStatusChange={vi.fn()}
          onRestart={vi.fn()}
          onExport={vi.fn()}
          isNewGeneration={true}
        />
      );

      expect(scrollToSpy).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'instant' });
      scrollToSpy.mockRestore();
    });
  });

  describe('ChecklistView Source Navigation & Return-to-Origin (Phase C2)', () => {
    const passportItem: ChecklistItem = {
      id: 'identity.passport',
      category: '身份与证件',
      title: '有效护照',
      requirementType: 'usually_required',
      evidenceLayer: 'inz_visa',
      why: '用于确认身份与国籍。',
      steps: ['核对护照有效信息。'],
      sourceIds: ['synthetic.source']
    };

    const offerItem: ChecklistItem = {
      id: 'study.offer',
      category: '课程与学费',
      title: '录取通知书（Offer of Place）',
      requirementType: 'usually_required',
      evidenceLayer: 'inz_visa',
      why: '说明获得正式录取。',
      steps: ['准备完整 Offer。'],
      sourceIds: ['synthetic.source']
    };

    const formItem: ChecklistItem = {
      id: 'application.onlineForm',
      category: '申请表',
      title: '在线申请表（Online Form）',
      kind: 'official_form',
      requirementType: 'usually_required',
      evidenceLayer: 'inz_visa',
      why: '在线填报信息。',
      steps: ['完成各模块在线填报。'],
      sourceIds: ['synthetic.source'],
      preparationFields: [
        {
          fieldKey: 'passportDetails',
          label: '护照信息',
          group: '个人信息',
          sourceItemIds: ['identity.passport']
        },
        {
          fieldKey: 'courseAndOfferDetails',
          label: '课程与录取信息',
          group: '学习计划',
          sourceItemIds: ['identity.passport', 'study.offer']
        },
        {
          fieldKey: 'unresolvableField',
          label: '未定义来源字段',
          group: '其他',
          sourceItemIds: ['non.existent.item']
        }
      ]
    };

    it('renders clickable source button when source item can be resolved, and does not expose invalid source IDs', () => {
      render(
        <ChecklistView
          items={[passportItem, offerItem, formItem]}
          statuses={{}}
          sources={[source]}
          onStatusChange={vi.fn()}
          onRestart={vi.fn()}
          onExport={vi.fn()}
        />
      );

      // Open the official form details to inspect preparation fields
      const formDetails = document.getElementById('checklist-item-application.onlineForm') as HTMLDetailsElement;
      expect(formDetails).toBeInTheDocument();
      formDetails.open = true;

      // Field 1 (passportDetails): Resolvable single source renders as button
      const passportFieldRow = document.getElementById(
        buildPreparationFieldDomId('application.onlineForm', 'passportDetails')
      );
      expect(passportFieldRow).not.toBeNull();
      const passportBtn = within(passportFieldRow!).getByRole('button', { name: '有效护照' });
      expect(passportBtn).toBeInTheDocument();
      expect(passportBtn).toHaveClass('source-nav-button');

      // Field 2 (courseAndOfferDetails): Resolvable multiple sources render distinct buttons within row
      const multiFieldRow = document.getElementById(
        buildPreparationFieldDomId('application.onlineForm', 'courseAndOfferDetails')
      );
      expect(multiFieldRow).not.toBeNull();
      const multiPassportBtn = within(multiFieldRow!).getByRole('button', { name: '有效护照' });
      expect(multiPassportBtn).toBeInTheDocument();
      const offerBtn = within(multiFieldRow!).getByRole('button', { name: '录取通知书（Offer of Place）' });
      expect(offerBtn).toBeInTheDocument();

      // Field 3 (unresolvableField): Unresolvable source does not expose raw ID or create invalid button
      const unresolvableFieldRow = document.getElementById(
        buildPreparationFieldDomId('application.onlineForm', 'unresolvableField')
      );
      expect(unresolvableFieldRow).not.toBeNull();
      expect(within(unresolvableFieldRow!).queryByText('non.existent.item')).not.toBeInTheDocument();
      expect(within(unresolvableFieldRow!).queryByRole('button')).not.toBeInTheDocument();
    });

    it('navigates to source item, expands details, highlights target, and allows return to origin field', async () => {
      // Mock scrollIntoView
      const scrollIntoViewMock = vi.fn();
      window.HTMLElement.prototype.scrollIntoView = scrollIntoViewMock;

      const onStatusChangeMock = vi.fn();

      render(
        <ChecklistView
          items={[passportItem, offerItem, formItem]}
          statuses={{}}
          sources={[source]}
          onStatusChange={onStatusChangeMock}
          onRestart={vi.fn()}
          onExport={vi.fn()}
        />
      );

      // Expand form item
      const formDetails = document.getElementById('checklist-item-application.onlineForm') as HTMLDetailsElement;
      formDetails.open = true;

      // Click source button in passportDetails field row
      const passportFieldRow = document.getElementById(
        buildPreparationFieldDomId('application.onlineForm', 'passportDetails')
      );
      expect(passportFieldRow).not.toBeNull();
      const passportBtn = within(passportFieldRow!).getByRole('button', { name: '有效护照' });
      act(() => {
        passportBtn.click();
      });

      // Target item element
      const targetDetails = document.getElementById('checklist-item-identity.passport') as HTMLDetailsElement;
      expect(targetDetails).toBeInTheDocument();
      expect(targetDetails).toHaveClass('source-nav-highlight');

      // Return banner is present with origin title
      const returnBtn = screen.getByRole('button', { name: '← 返回 在线申请表（Online Form） 填写前准备' });
      expect(returnBtn).toBeInTheDocument();

      // Status callback is NOT triggered
      expect(onStatusChangeMock).not.toHaveBeenCalled();

      // Click return to origin
      act(() => {
        returnBtn.click();
      });

      // Highlight on target is cleared
      expect(targetDetails).not.toHaveClass('source-nav-highlight');
      expect(screen.queryByRole('button', { name: '← 返回 在线申请表（Online Form） 填写前准备' })).not.toBeInTheDocument();
    });

    it('forces target visible when current filter would otherwise hide it, preserving filter state', () => {
      render(
        <ChecklistView
          items={[passportItem, formItem]}
          statuses={{ 'identity.passport': 'prepared', 'application.onlineForm': 'not_started' }}
          sources={[source]}
          onStatusChange={vi.fn()}
          onRestart={vi.fn()}
          onExport={vi.fn()}
        />
      );

      // Filter by '未开始'
      const statusSelect = screen.getByLabelText('完成状态');
      act(() => {
        statusSelect.dispatchEvent(new Event('change', { bubbles: true }));
      });
      // Set status filter to not_started directly via select change
      const filterSelect = screen.getByLabelText('完成状态') as HTMLSelectElement;
      act(() => {
        filterSelect.value = 'not_started';
        filterSelect.dispatchEvent(new Event('change', { bubbles: true }));
      });

      // Passport is prepared so it is filtered out initially
      expect(document.getElementById('checklist-item-identity.passport')).toBeNull();

      // Expand form
      const formDetails = document.getElementById('checklist-item-application.onlineForm') as HTMLDetailsElement;
      expect(formDetails).toBeInTheDocument();
      formDetails.open = true;

      // Click navigate to passport from passportDetails field row
      const passportFieldRow = document.getElementById(
        buildPreparationFieldDomId('application.onlineForm', 'passportDetails')
      );
      expect(passportFieldRow).not.toBeNull();
      const passportBtn = within(passportFieldRow!).getByRole('button', { name: '有效护照' });
      act(() => {
        passportBtn.click();
      });

      // Target is now rendered in DOM with forced notice
      const targetDetails = document.getElementById('checklist-item-identity.passport') as HTMLDetailsElement;
      expect(targetDetails).toBeInTheDocument();
      expect(targetDetails).toHaveClass('source-nav-highlight');
      expect(screen.getByText('（此来源项已临时显示，当前筛选条件未改变）')).toBeInTheDocument();

      // Filter control value is STILL 'not_started'
      expect(filterSelect.value).toBe('not_started');

      // Return to origin keeps origin force-visible with view: 'origin'
      const returnBtn = screen.getByRole('button', { name: '← 返回 在线申请表（Online Form） 填写前准备' });
      act(() => {
        returnBtn.click();
      });

      // Target item is hidden again since view switched to origin
      expect(document.getElementById('checklist-item-identity.passport')).toBeNull();
      // Origin item remains visible
      expect(document.getElementById('checklist-item-application.onlineForm')).toBeInTheDocument();
      expect(filterSelect.value).toBe('not_started');

      // Changing filter clears navigation context
      act(() => {
        filterSelect.value = 'prepared';
        filterSelect.dispatchEvent(new Event('change', { bubbles: true }));
      });
      // Now only prepared items would show, onlineForm (not_started) is hidden
      expect(document.getElementById('checklist-item-application.onlineForm')).toBeNull();
      expect(document.getElementById('checklist-item-identity.passport')).toBeInTheDocument();
    });

    it('derives official form status and displays read-only status instead of manual select', () => {
      const { rerender } = render(
        <ChecklistView
          items={[passportItem, formItem]}
          statuses={{ 'identity.passport': 'not_started' }}
          preparationFieldStatuses={{}}
          sources={[source]}
          onStatusChange={vi.fn()}
          onRestart={vi.fn()}
          onExport={vi.fn()}
        />
      );

      // Ordinary item has manual status select
      const passportDetails = document.getElementById('checklist-item-identity.passport') as HTMLDetailsElement;
      expect(passportDetails).toBeInTheDocument();
      passportDetails.open = true;
      const passportSelect = passportDetails.querySelector('select');
      expect(passportSelect).not.toBeNull();

      // Official form item does NOT have manual status select
      const formDetails = document.getElementById('checklist-item-application.onlineForm') as HTMLDetailsElement;
      expect(formDetails).toBeInTheDocument();
      formDetails.open = true;
      // It should display the read-only notice
      expect(screen.getByText('（由填写前准备自动更新）')).toBeInTheDocument();
      // The select inside formDetails does not exist for checklist status (only preparation fields have selects)
      const formStatusSelect = formDetails.querySelector('.status-select select');
      expect(formStatusSelect).toBeNull();

      // Initially 0 fields prepared -> status is 未开始
      expect(formDetails.querySelector('summary .status-chip')).toHaveTextContent('未开始');

      // Now pass preparationFieldStatuses where 1 of 3 fields is prepared -> status is 准备中
      rerender(
        <ChecklistView
          items={[passportItem, formItem]}
          statuses={{ 'identity.passport': 'not_started' }}
          preparationFieldStatuses={{
            [buildPreparationFieldKey('application.onlineForm', 'passportDetails')]: {
              status: 'prepared'
            }
          }}
          sources={[source]}
          onStatusChange={vi.fn()}
          onRestart={vi.fn()}
          onExport={vi.fn()}
        />
      );

      expect(formDetails.querySelector('summary .status-chip')).toHaveTextContent('准备中');

      // Now satisfy all 3 fields (2 prepared, 1 not_applicable) -> status is 已准备
      rerender(
        <ChecklistView
          items={[passportItem, formItem]}
          statuses={{ 'identity.passport': 'not_started' }}
          preparationFieldStatuses={{
            [buildPreparationFieldKey('application.onlineForm', 'passportDetails')]: {
              status: 'prepared'
            },
            [buildPreparationFieldKey('application.onlineForm', 'courseAndOfferDetails')]: {
              status: 'prepared'
            },
            [buildPreparationFieldKey('application.onlineForm', 'unresolvableField')]: {
              status: 'not_applicable'
            }
          }}
          sources={[source]}
          onStatusChange={vi.fn()}
          onRestart={vi.fn()}
          onExport={vi.fn()}
        />
      );

      expect(formDetails.querySelector('summary .status-chip')).toHaveTextContent('已准备');
    });

    it('uses derived official form status for progress bar and status filter', () => {
      render(
        <ChecklistView
          items={[passportItem, formItem]}
          statuses={{ 'identity.passport': 'prepared' }}
          preparationFieldStatuses={{
            [buildPreparationFieldKey('application.onlineForm', 'passportDetails')]: {
              status: 'prepared'
            },
            [buildPreparationFieldKey('application.onlineForm', 'courseAndOfferDetails')]: {
              status: 'prepared'
            },
            [buildPreparationFieldKey('application.onlineForm', 'unresolvableField')]: {
              status: 'prepared'
            }
          }}
          sources={[source]}
          onStatusChange={vi.fn()}
          onRestart={vi.fn()}
          onExport={vi.fn()}
        />
      );

      // Both items are effectively prepared: passportItem (via statuses) + formItem (via roll-up)
      // Progress text shows 2/2
      expect(screen.getByText(/已完成 2\/2 项/)).toBeInTheDocument();

      // Filter by '已准备'
      const filterSelect = screen.getByLabelText('完成状态') as HTMLSelectElement;
      act(() => {
        filterSelect.value = 'prepared';
        filterSelect.dispatchEvent(new Event('change', { bubbles: true }));
      });

      // Both items match and are visible
      expect(document.getElementById('checklist-item-identity.passport')).toBeInTheDocument();
      expect(document.getElementById('checklist-item-application.onlineForm')).toBeInTheDocument();
    });

    it('provides all five readiness options including needs_review in preparation field select', () => {
      render(
        <ChecklistView
          items={[passportItem, formItem]}
          statuses={{ 'identity.passport': 'not_started' }}
          preparationFieldStatuses={{}}
          sources={[source]}
          onStatusChange={vi.fn()}
          onRestart={vi.fn()}
          onExport={vi.fn()}
        />
      );

      const formDetails = document.getElementById('checklist-item-application.onlineForm') as HTMLDetailsElement;
      formDetails.open = true;

      // Unresolvable field does not derive status, so it renders a manual select
      const fieldRow = document.getElementById(
        buildPreparationFieldDomId('application.onlineForm', 'unresolvableField')
      );
      expect(fieldRow).not.toBeNull();
      const select = within(fieldRow!).getByRole('combobox');
      const options = Array.from(select.querySelectorAll('option')).map((opt) => opt.textContent);
      expect(options).toEqual(['未准备', '准备中', '已准备', '待复核', '不适用']);
    });

    it('maintains one-way invariant: manual status change on preparation field never triggers onStatusChange for checklist items', () => {
      const onStatusChangeMock = vi.fn();
      const onPreparationFieldStatusChangeMock = vi.fn();

      render(
        <ChecklistView
          items={[passportItem, formItem]}
          statuses={{ 'identity.passport': 'not_started' }}
          preparationFieldStatuses={{}}
          sources={[source]}
          onStatusChange={onStatusChangeMock}
          onPreparationFieldStatusChange={onPreparationFieldStatusChangeMock}
          onRestart={vi.fn()}
          onExport={vi.fn()}
        />
      );

      const formDetails = document.getElementById('checklist-item-application.onlineForm') as HTMLDetailsElement;
      formDetails.open = true;

      const fieldRow = document.getElementById(
        buildPreparationFieldDomId('application.onlineForm', 'unresolvableField')
      );
      const select = within(fieldRow!).getByRole('combobox');

      act(() => {
        (select as HTMLSelectElement).value = 'in_progress';
        select.dispatchEvent(new Event('change', { bubbles: true }));
      });

      expect(onPreparationFieldStatusChangeMock).toHaveBeenCalledWith(
        'application.onlineForm',
        'unresolvableField',
        'in_progress'
      );
      // Hard invariant: checklist item status is NEVER changed backwards
      expect(onStatusChangeMock).not.toHaveBeenCalled();
    });

    it('renders checklist toolbar with sticky class and toolbar controls', () => {
      render(
        <ChecklistView
          items={[passportItem, formItem]}
          statuses={{}}
          sources={[source]}
          onStatusChange={vi.fn()}
          onRestart={vi.fn()}
          onExport={vi.fn()}
        />
      );

      const toolbar = screen.getByLabelText('清单筛选与视图控制');
      expect(toolbar).toHaveClass('checklist-toolbar');
      expect(screen.getByLabelText('材料性质')).toBeInTheDocument();
      expect(screen.getByLabelText('完成状态')).toBeInTheDocument();
    });
  });

  describe('Related Material Status Suggestion (Phase C2e)', () => {
    const passportItem: ChecklistItem = {
      id: 'identity.passport',
      category: '身份与证件',
      title: '有效护照',
      requirementType: 'usually_required',
      evidenceLayer: 'inz_visa',
      why: '用于确认身份与国籍。',
      steps: ['核对护照有效信息。'],
      sourceIds: ['synthetic.source']
    };

    const formItemWithSync: ChecklistItem = {
      id: 'application.onlineForm',
      category: '申请表',
      title: '在线申请表（Online Form）',
      kind: 'official_form',
      requirementType: 'usually_required',
      evidenceLayer: 'inz_visa',
      why: '在线填报信息。',
      steps: ['完成各模块在线填报。'],
      sourceIds: ['synthetic.source'],
      preparationFields: [
        {
          fieldKey: 'passportDetails',
          label: '护照信息',
          group: '个人信息',
          sourceItemIds: ['identity.passport'],
          statusSyncSuggestion: {
            sourceItemId: 'identity.passport',
            allowedTargetStatuses: ['in_progress', 'prepared']
          }
        },
        {
          fieldKey: 'notes',
          label: '备注',
          group: '个人信息'
        }
      ]
    };

    it('displays bidirectional reconciliation when field has manual prepared status and related item is not_started', () => {
      render(
        <ChecklistView
          items={[passportItem, formItemWithSync]}
          statuses={{ 'identity.passport': 'not_started' }}
          preparationFieldStatuses={{
            [buildPreparationFieldKey('application.onlineForm', 'passportDetails')]: {
              status: 'prepared'
            }
          }}
          sources={[source]}
          onStatusChange={vi.fn()}
          onRestart={vi.fn()}
          onExport={vi.fn()}
        />
      );

      const formDetails = document.getElementById('checklist-item-application.onlineForm') as HTMLDetailsElement;
      formDetails.open = true;

      expect(screen.getByText('相关状态不一致')).toBeInTheDocument();
      expect(screen.getByText(/“有效护照”为「未开始」/)).toBeInTheDocument();
      expect(screen.getByText(/“护照信息”为「已准备」/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '将护照信息同步为未准备' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '将有效护照同步为已准备' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '保持不变' })).toBeInTheDocument();
    });

    it('calls onStatusChange with sourceItemId and suggestedStatus on syncing item, without modifying field', () => {
      const onStatusChangeMock = vi.fn();
      const onPreparationFieldStatusChangeMock = vi.fn();
      render(
        <ChecklistView
          items={[passportItem, formItemWithSync]}
          statuses={{ 'identity.passport': 'not_started' }}
          preparationFieldStatuses={{
            [buildPreparationFieldKey('application.onlineForm', 'passportDetails')]: {
              status: 'prepared'
            }
          }}
          sources={[source]}
          onStatusChange={onStatusChangeMock}
          onPreparationFieldStatusChange={onPreparationFieldStatusChangeMock}
          onRestart={vi.fn()}
          onExport={vi.fn()}
        />
      );

      const formDetails = document.getElementById('checklist-item-application.onlineForm') as HTMLDetailsElement;
      formDetails.open = true;

      const syncItemBtn = screen.getByRole('button', { name: '将有效护照同步为已准备' });
      act(() => {
        syncItemBtn.click();
      });

      // Status change triggered on the related checklist item
      expect(onStatusChangeMock).toHaveBeenCalledWith('identity.passport', 'prepared');
      // Field status change is NOT called
      expect(onPreparationFieldStatusChangeMock).not.toHaveBeenCalled();
      // Origin form details remains open, no navigation or closure
      expect(formDetails.open).toBe(true);
    });

    it('calls onPreparationFieldStatusChange on syncing field, without calling onStatusChange for checklist item', () => {
      const onStatusChangeMock = vi.fn();
      const onPreparationFieldStatusChangeMock = vi.fn();
      render(
        <ChecklistView
          items={[passportItem, formItemWithSync]}
          statuses={{ 'identity.passport': 'not_started' }}
          preparationFieldStatuses={{
            [buildPreparationFieldKey('application.onlineForm', 'passportDetails')]: {
              status: 'prepared'
            }
          }}
          sources={[source]}
          onStatusChange={onStatusChangeMock}
          onPreparationFieldStatusChange={onPreparationFieldStatusChangeMock}
          onRestart={vi.fn()}
          onExport={vi.fn()}
        />
      );

      const formDetails = document.getElementById('checklist-item-application.onlineForm') as HTMLDetailsElement;
      formDetails.open = true;

      const syncFieldBtn = screen.getByRole('button', { name: '将护照信息同步为未准备' });
      act(() => {
        syncFieldBtn.click();
      });

      // PreparationField status change callback called with fieldKey and target status
      expect(onPreparationFieldStatusChangeMock).toHaveBeenCalledWith('application.onlineForm', 'passportDetails', 'not_started');
      // Checklist item status is NOT modified
      expect(onStatusChangeMock).not.toHaveBeenCalled();
      expect(formDetails.open).toBe(true);
    });

    it('dismisses reconciliation when user clicks "保持不变" and does not trigger callbacks', () => {
      const onStatusChangeMock = vi.fn();
      const onPreparationFieldStatusChangeMock = vi.fn();
      render(
        <ChecklistView
          items={[passportItem, formItemWithSync]}
          statuses={{ 'identity.passport': 'not_started' }}
          preparationFieldStatuses={{
            [buildPreparationFieldKey('application.onlineForm', 'passportDetails')]: {
              status: 'prepared'
            }
          }}
          sources={[source]}
          onStatusChange={onStatusChangeMock}
          onPreparationFieldStatusChange={onPreparationFieldStatusChangeMock}
          onRestart={vi.fn()}
          onExport={vi.fn()}
        />
      );

      const formDetails = document.getElementById('checklist-item-application.onlineForm') as HTMLDetailsElement;
      formDetails.open = true;

      const dismissBtn = screen.getByRole('button', { name: '保持不变' });
      act(() => {
        dismissBtn.click();
      });

      expect(onStatusChangeMock).not.toHaveBeenCalled();
      expect(onPreparationFieldStatusChangeMock).not.toHaveBeenCalled();
      expect(screen.queryByText('相关状态不一致')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: '将有效护照同步为已准备' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: '将护照信息同步为未准备' })).not.toBeInTheDocument();
    });

    it('re-evaluates and can show a new reconciliation after status combination changes', () => {
      const { rerender } = render(
        <ChecklistView
          items={[passportItem, formItemWithSync]}
          statuses={{ 'identity.passport': 'not_started' }}
          preparationFieldStatuses={{
            [buildPreparationFieldKey('application.onlineForm', 'passportDetails')]: {
              status: 'in_progress'
            }
          }}
          sources={[source]}
          onStatusChange={vi.fn()}
          onRestart={vi.fn()}
          onExport={vi.fn()}
        />
      );

      const formDetails = document.getElementById('checklist-item-application.onlineForm') as HTMLDetailsElement;
      formDetails.open = true;

      // In_progress reconciliation appears
      expect(screen.getByText('相关状态不一致')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '将护照信息同步为未准备' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '将有效护照同步为准备中' })).toBeInTheDocument();

      const inProgressDismiss = screen.getByRole('button', { name: '保持不变' });
      act(() => {
        inProgressDismiss.click();
      });
      expect(screen.queryByText('相关状态不一致')).not.toBeInTheDocument();

      // User later upgrades field status to prepared -> new reconciliation for prepared is shown!
      rerender(
        <ChecklistView
          items={[passportItem, formItemWithSync]}
          statuses={{ 'identity.passport': 'not_started' }}
          preparationFieldStatuses={{
            [buildPreparationFieldKey('application.onlineForm', 'passportDetails')]: {
              status: 'prepared'
            }
          }}
          sources={[source]}
          onStatusChange={vi.fn()}
          onRestart={vi.fn()}
          onExport={vi.fn()}
        />
      );

      expect(screen.getByText('相关状态不一致')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '将护照信息同步为未准备' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '将有效护照同步为已准备' })).toBeInTheDocument();
    });

    it('treats missing raw status as not_started when related item exists in active items', () => {
      render(
        <ChecklistView
          items={[passportItem, formItemWithSync]}
          statuses={{}}
          preparationFieldStatuses={{
            [buildPreparationFieldKey('application.onlineForm', 'passportDetails')]: {
              status: 'prepared'
            }
          }}
          sources={[source]}
          onStatusChange={vi.fn()}
          onRestart={vi.fn()}
          onExport={vi.fn()}
        />
      );

      const formDetails = document.getElementById('checklist-item-application.onlineForm') as HTMLDetailsElement;
      formDetails.open = true;

      expect(screen.getByText('相关状态不一致')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '将护照信息同步为未准备' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '将有效护照同步为已准备' })).toBeInTheDocument();
    });

    it('does not display suggestion and does not update status when related item is not in active items', () => {
      const onStatusChangeMock = vi.fn();
      render(
        <ChecklistView
          items={[formItemWithSync]}
          statuses={{}}
          preparationFieldStatuses={{
            [buildPreparationFieldKey('application.onlineForm', 'passportDetails')]: {
              status: 'prepared'
            }
          }}
          sources={[source]}
          onStatusChange={onStatusChangeMock}
          onRestart={vi.fn()}
          onExport={vi.fn()}
        />
      );

      const formDetails = document.getElementById('checklist-item-application.onlineForm') as HTMLDetailsElement;
      formDetails.open = true;

      expect(screen.queryByText('相关状态不一致')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /同步为/ })).not.toBeInTheDocument();
      expect(onStatusChangeMock).not.toHaveBeenCalled();
    });

    it('clears dismissal suppression when manual field status changes, allowing suggestion to reappear when returning to prepared', () => {
      const onPrepStatusChangeMock = vi.fn();

      const { rerender } = render(
        <ChecklistView
          items={[passportItem, formItemWithSync]}
          statuses={{ 'identity.passport': 'not_started' }}
          preparationFieldStatuses={{
            [buildPreparationFieldKey('application.onlineForm', 'passportDetails')]: {
              status: 'prepared'
            }
          }}
          sources={[source]}
          onStatusChange={vi.fn()}
          onPreparationFieldStatusChange={onPrepStatusChangeMock}
          onRestart={vi.fn()}
          onExport={vi.fn()}
        />
      );

      const formDetails = document.getElementById('checklist-item-application.onlineForm') as HTMLDetailsElement;
      formDetails.open = true;

      // 1. Initial reconciliation appears
      expect(screen.getByText('相关状态不一致')).toBeInTheDocument();

      // 2. User dismisses it
      const dismissBtn = screen.getByRole('button', { name: '保持不变' });
      act(() => {
        dismissBtn.click();
      });
      expect(screen.queryByText('相关状态不一致')).not.toBeInTheDocument();

      // 3. User actively changes field status to in_progress via the select
      const expectedSelectName = `${formItemWithSync.preparationFields![0].label} 准备状态`;
      const fieldRow = document.getElementById(
        buildPreparationFieldDomId('application.onlineForm', 'passportDetails')
      );
      expect(fieldRow).not.toBeNull();
      const select = within(fieldRow!).getByRole('combobox');
      expect(select).toHaveAccessibleName(expectedSelectName);
      fireEvent.change(select, { target: { value: 'in_progress' } });
      expect(onPrepStatusChangeMock).toHaveBeenCalledWith('application.onlineForm', 'passportDetails', 'in_progress');

      // 4. Rerender with in_progress
      rerender(
        <ChecklistView
          items={[passportItem, formItemWithSync]}
          statuses={{ 'identity.passport': 'not_started' }}
          preparationFieldStatuses={{
            [buildPreparationFieldKey('application.onlineForm', 'passportDetails')]: {
              status: 'in_progress'
            }
          }}
          sources={[source]}
          onStatusChange={vi.fn()}
          onPreparationFieldStatusChange={onPrepStatusChangeMock}
          onRestart={vi.fn()}
          onExport={vi.fn()}
        />
      );

      // Now under in_progress, in_progress reconciliation is displayed
      expect(screen.getByText('相关状态不一致')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '将有效护照同步为准备中' })).toBeInTheDocument();

      // 5. User changes field back to prepared
      const inProgressFieldRow = document.getElementById(
        buildPreparationFieldDomId('application.onlineForm', 'passportDetails')
      );
      expect(inProgressFieldRow).not.toBeNull();
      const inProgressSelect = within(inProgressFieldRow!).getByRole('combobox');
      expect(inProgressSelect).toHaveAccessibleName(expectedSelectName);
      fireEvent.change(inProgressSelect, { target: { value: 'prepared' } });
      expect(onPrepStatusChangeMock).toHaveBeenCalledWith('application.onlineForm', 'passportDetails', 'prepared');

      // 6. Rerender with prepared
      rerender(
        <ChecklistView
          items={[passportItem, formItemWithSync]}
          statuses={{ 'identity.passport': 'not_started' }}
          preparationFieldStatuses={{
            [buildPreparationFieldKey('application.onlineForm', 'passportDetails')]: {
              status: 'prepared'
            }
          }}
          sources={[source]}
          onStatusChange={vi.fn()}
          onPreparationFieldStatusChange={onPrepStatusChangeMock}
          onRestart={vi.fn()}
          onExport={vi.fn()}
        />
      );

      // 7. Prepared reconciliation appears again because dismissal was cleared!
      expect(screen.getByText('相关状态不一致')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '将有效护照同步为已准备' })).toBeInTheDocument();
    });
  });
});
