import { useState } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ChecklistView } from '../src/components/ChecklistView';
import type { ChecklistItem, OfficialSource, PreparationFieldStatus } from '../src/domain/types';
import { buildPreparationFieldKey } from '../src/domain/preparationFieldState';
import {
  nzStudentFeePayingRoutePack,
  nzStudentStudyContinuityTask,
  nzStudentStudyContinuityTemplate
} from '../src/content/nz/student-fee-paying';

const studyConnectionItem: ChecklistItem = {
  id: 'background.studyConnection',
  category: '教育与学习计划',
  title: '整理本次课程选择与过往经历的联系',
  requirementType: 'genuine_intentions_support',
  evidenceLayer: 'product_guidance',
  why: '帮助你按事实整理为什么现在选择本次课程。',
  steps: ['记录本次课程、教育机构和主要学习内容'],
  sourceIds: ['inz.genuine-intentions-study']
};

const passportItem: ChecklistItem = {
  id: 'identity.passport',
  category: '身份与照片',
  title: '护照个人信息页',
  requirementType: 'usually_required',
  evidenceLayer: 'inz_visa',
  why: '用于确认你的身份。',
  steps: ['准备完整页面'],
  sourceIds: ['inz.fee-paying-student']
};

const dummySource: OfficialSource = {
  id: 'inz.genuine-intentions-study',
  title: 'Genuine Intentions to Study',
  publisher: 'INZ',
  url: 'https://example.com/inz-study',
  checkedAt: '2026-09-01'
};

describe('C4C-2: Prompt Preparation & Export MVP', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('A. only items with matching GenerationTask render the "整理草稿" button', () => {
    render(
      <ChecklistView
        items={[studyConnectionItem, passportItem]}
        statuses={{}}
        sources={[dummySource]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    // studyConnectionItem should display the trigger button
    expect(screen.getByRole('button', { name: '整理草稿' })).toBeInTheDocument();

    // Verify there is only 1 such button across the items
    const buttons = screen.getAllByRole('button', { name: '整理草稿' });
    expect(buttons).toHaveLength(1);
  });

  it('B. opening draft preparation displays known facts', () => {
    const answers = {
      background: {
        studyRelation: 'continuation'
      }
    };

    render(
      <ChecklistView
        items={[studyConnectionItem]}
        statuses={{}}
        sources={[dummySource]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        answers={answers}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    const toggleBtn = screen.getByRole('button', { name: '整理草稿' });
    fireEvent.click(toggleBtn);

    expect(screen.getByRole('heading', { name: '已识别信息' })).toBeInTheDocument();
    expect(screen.getByText('基本延续')).toBeInTheDocument();
  });

  it('C. renders missing required generation_input fields', () => {
    render(
      <ChecklistView
        items={[studyConnectionItem]}
        statuses={{}}
        sources={[dummySource]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: '整理草稿' }));

    expect(screen.getByLabelText(/拟就读课程/)).toBeInTheDocument();
    expect(screen.getByLabelText(/教育机构/)).toBeInTheDocument();
    expect(screen.getByLabelText(/过往相关经历简述/)).toBeInTheDocument();
    expect(screen.getByLabelText(/学习目标与运用方向/)).toBeInTheDocument();
    expect(screen.getByText(/还有 \d+ 项关键信息待补充/)).toBeInTheDocument();
  });

  it('D. filling runtime input updates known facts and reduces missing requirements', () => {
    render(
      <ChecklistView
        items={[studyConnectionItem]}
        statuses={{}}
        sources={[dummySource]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: '整理草稿' }));

    const programInput = screen.getByLabelText(/拟就读课程/);
    fireEvent.change(programInput, { target: { value: 'Master of Information Technology' } });

    // Known facts should now list the course name
    expect(screen.getByText('Master of Information Technology')).toBeInTheDocument();
  });

  it('E. when all required facts are satisfied, prompt does not contain NEEDS USER INPUT and banner indicates complete', () => {
    const answers = {
      background: {
        studyRelation: 'continuation'
      }
    };

    render(
      <ChecklistView
        items={[studyConnectionItem]}
        statuses={{}}
        sources={[dummySource]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        answers={answers}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: '整理草稿' }));

    fireEvent.change(screen.getByLabelText(/拟就读课程/), {
      target: { value: 'Master of Information Technology' }
    });
    fireEvent.change(screen.getByLabelText(/教育机构/), {
      target: { value: 'University of Auckland' }
    });
    fireEvent.change(screen.getByLabelText(/过往相关经历简述/), {
      target: { value: '本科软件工程专业毕业，有2年全栈开发经验' }
    });
    fireEvent.change(screen.getByLabelText(/学习目标与运用方向/), {
      target: { value: '进阶掌握分布式云计算与AI系统工程' }
    });

    expect(screen.getByText('所需信息已准备')).toBeInTheDocument();

    const textarea = screen.getByLabelText('Prompt 完整预览内容') as HTMLTextAreaElement;
    expect(textarea.value).not.toContain('[NEEDS USER INPUT:');
    expect(textarea.value).toContain('Master of Information Technology');
    expect(textarea.value).toContain('University of Auckland');
    expect(textarea.value).toContain('基本延续');
  });

  it('F. retains [NEEDS USER INPUT: ...] placeholder when required facts are missing', () => {
    render(
      <ChecklistView
        items={[studyConnectionItem]}
        statuses={{}}
        sources={[dummySource]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: '整理草稿' }));

    const textarea = screen.getByLabelText('Prompt 完整预览内容') as HTMLTextAreaElement;
    expect(textarea.value).toContain('[NEEDS USER INPUT: 拟就读课程]');
    expect(textarea.value).toContain('[NEEDS USER INPUT: 教育机构]');
  });

  it('G. missing optional facts do not block preparation readiness', () => {
    const answers = {
      background: {
        studyRelation: 'continuation'
        // applicantType and educationRecordContexts are omitted (optional)
      }
    };

    render(
      <ChecklistView
        items={[studyConnectionItem]}
        statuses={{}}
        sources={[dummySource]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        answers={answers}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: '整理草稿' }));

    fireEvent.change(screen.getByLabelText(/拟就读课程/), { target: { value: 'Course A' } });
    fireEvent.change(screen.getByLabelText(/教育机构/), { target: { value: 'Uni B' } });
    fireEvent.change(screen.getByLabelText(/过往相关经历简述/), { target: { value: 'Exp C' } });
    fireEvent.change(screen.getByLabelText(/学习目标与运用方向/), { target: { value: 'Goal D' } });

    // Status is complete even without optional facts
    expect(screen.getByText('所需信息已准备')).toBeInTheDocument();
  });

  it('H. Copy Prompt provides complete canonical prompt', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: {
        writeText: writeTextMock
      }
    });

    render(
      <ChecklistView
        items={[studyConnectionItem]}
        statuses={{}}
        sources={[dummySource]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: '整理草稿' }));

    const copyBtn = screen.getByRole('button', { name: '复制 Prompt' });
    fireEvent.click(copyBtn);

    expect(writeTextMock).toHaveBeenCalledTimes(1);
    const copiedText = writeTextMock.mock.calls[0][0];
    expect(copiedText).toContain('【角色与要求】');
    expect(copiedText).toContain('【推荐 Prompt】');
  });

  it('I. displays "已复制" feedback on clipboard success', async () => {
    vi.stubGlobal('navigator', {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(undefined)
      }
    });

    render(
      <ChecklistView
        items={[studyConnectionItem]}
        statuses={{}}
        sources={[dummySource]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: '整理草稿' }));
    fireEvent.click(screen.getByRole('button', { name: '复制 Prompt' }));

    expect(await screen.findByText(/已成功复制到剪贴板/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '已复制' })).toBeInTheDocument();
  });

  it('J. displays fallback guidance when clipboard fails, leaving prompt readable', async () => {
    vi.stubGlobal('navigator', {
      clipboard: {
        writeText: vi.fn().mockRejectedValue(new Error('Permission denied'))
      }
    });

    render(
      <ChecklistView
        items={[studyConnectionItem]}
        statuses={{}}
        sources={[dummySource]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: '整理草稿' }));
    fireEvent.click(screen.getByRole('button', { name: '复制 Prompt' }));

    expect(
      await screen.findByText('复制失败，请在上方预览框中手动选中文本复制')
    ).toBeInTheDocument();
    // Preview textarea remains fully accessible
    expect(screen.getByLabelText('Prompt 完整预览内容')).toBeInTheDocument();
  });

  it('K. preserves active item visibility when status changes from not_started to in_progress under not_started filter', () => {
    const handleStatusChange = vi.fn();
    const { rerender } = render(
      <ChecklistView
        items={[studyConnectionItem]}
        statuses={{ 'background.studyConnection': 'not_started' }}
        sources={[dummySource]}
        onStatusChange={handleStatusChange}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    // Switch filter to not_started
    const statusSelect = screen.getByLabelText('完成状态');
    fireEvent.change(statusSelect, { target: { value: 'not_started' } });

    // Open draft preparation (becomes active task)
    fireEvent.click(screen.getByRole('button', { name: '整理草稿' }));

    // Change status to in_progress
    const itemStatusSelect = screen.getByLabelText('当前状态');
    fireEvent.change(itemStatusSelect, { target: { value: 'in_progress' } });

    // Re-render with new status in_progress
    rerender(
      <ChecklistView
        items={[studyConnectionItem]}
        statuses={{ 'background.studyConnection': 'in_progress' }}
        sources={[dummySource]}
        onStatusChange={handleStatusChange}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    // Crucially: The active item is still visible even though filter is not_started!
    expect(
      screen.getByText('整理本次课程选择与过往经历的联系', { selector: '.item-title' })
    ).toBeInTheDocument();
  });

  it('L. clears active visibility override when user explicitly changes filter', () => {
    const { rerender } = render(
      <ChecklistView
        items={[studyConnectionItem]}
        statuses={{ 'background.studyConnection': 'in_progress' }}
        sources={[dummySource]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    // Open draft preparation
    fireEvent.click(screen.getByRole('button', { name: '整理草稿' }));

    // Now user explicitly switches filter to prepared
    const statusSelect = screen.getByLabelText('完成状态');
    fireEvent.change(statusSelect, { target: { value: 'prepared' } });

    // Item should now disappear according to the new filter
    expect(screen.getByText('没有匹配当前筛选条件的材料项。')).toBeInTheDocument();
  });

  it('M. does not improperly retain non-active items that do not match the filter', () => {
    render(
      <ChecklistView
        items={[studyConnectionItem, passportItem]}
        statuses={{
          'background.studyConnection': 'not_started',
          'identity.passport': 'in_progress'
        }}
        sources={[dummySource]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    // Switch filter to not_started
    const statusSelect = screen.getByLabelText('完成状态');
    fireEvent.change(statusSelect, { target: { value: 'not_started' } });

    // passportItem (which is in_progress and not active) should not be visible
    expect(screen.queryByText('护照个人信息页')).not.toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: '材料准备项列表' })).getByText('整理本次课程选择与过往经历的联系')).toBeInTheDocument();
  });

  it('N. preserves sourceNavContext forced visibility without regression', () => {
    const officialFormItem: ChecklistItem = {
      id: 'application.onlineForm',
      category: '在线申请与表格',
      title: 'INZ 在线学生签证申请表',
      kind: 'official_form',
      requirementType: 'usually_required',
      evidenceLayer: 'inz_visa',
      why: '主申请表',
      steps: ['填写各项信息'],
      sourceIds: ['inz.genuine-intentions-study'],
      preparationFields: [
        {
          fieldKey: 'study_connection',
          label: '经历关联',
          sourceItemIds: ['background.studyConnection']
        }
      ]
    };

    render(
      <ChecklistView
        items={[studyConnectionItem, officialFormItem]}
        statuses={{
          'background.studyConnection': 'in_progress',
          'application.onlineForm': 'not_started'
        }}
        sources={[dummySource]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    // Set filter to not_started
    const statusSelect = screen.getByLabelText('完成状态');
    fireEvent.change(statusSelect, { target: { value: 'not_started' } });

    // Official form is visible (not_started)
    expect(within(screen.getByRole('region', { name: '材料准备项列表' })).getByText('INZ 在线学生签证申请表')).toBeInTheDocument();

    // Source item is in_progress, so it is initially not visible under not_started filter
    expect(screen.queryByText('整理本次课程选择与过往经历的联系', { selector: '.item-title' })).not.toBeInTheDocument();

    // Expand official form details to access preparation fields
    const formDetails = within(screen.getByRole('region', { name: '材料准备项列表' })).getByText('INZ 在线学生签证申请表').closest('details');
    expect(formDetails).toBeInTheDocument();
    if (formDetails) formDetails.open = true;

    // Click source navigation button for background.studyConnection
    const viewSourceBtn = screen.getByRole('button', { name: '整理本次课程选择与过往经历的联系' });
    fireEvent.click(viewSourceBtn);

    // Forced source item is now visible despite being in_progress
    expect(screen.getByText('当前查阅的材料来源')).toBeInTheDocument();
    expect(screen.getByText(/此来源项已临时显示/)).toBeInTheDocument();
    expect(screen.getByText('整理本次课程选择与过往经历的联系', { selector: '.item-title' })).toBeInTheDocument();
  });

  it('O. preserves Official Form visibility when inner preparation field is edited under not_started filter', async () => {
    const officialFormItem: ChecklistItem = {
      id: 'application.onlineForm',
      category: '在线申请与表格',
      title: 'INZ 在线学生签证申请表',
      kind: 'official_form',
      requirementType: 'usually_required',
      evidenceLayer: 'inz_visa',
      why: '主申请表',
      steps: ['填写各项信息'],
      sourceIds: ['inz.genuine-intentions-study'],
      preparationFields: [
        {
          fieldKey: 'passport_details',
          label: '护照详细信息'
        }
      ]
    };

    function TestHarness() {
      const [prepStatuses, setPrepStatuses] = useState<Record<string, PreparationFieldStatus>>({});
      return (
        <ChecklistView
          items={[officialFormItem]}
          statuses={{}}
          sources={[dummySource]}
          onStatusChange={vi.fn()}
          onRestart={vi.fn()}
          onExport={vi.fn()}
          routePack={nzStudentFeePayingRoutePack}
          preparationFieldStatuses={prepStatuses}
          onPreparationFieldStatusChange={(formItemId, fieldKey, status) => {
            const key = buildPreparationFieldKey(formItemId, fieldKey);
            setPrepStatuses((prev) => ({
              ...prev,
              [key]: {
                ...prev[key],
                status
              }
            }));
          }}
        />
      );
    }

    render(<TestHarness />);

    // 1. Filter by not_started
    const statusSelect = screen.getByLabelText('完成状态');
    fireEvent.change(statusSelect, { target: { value: 'not_started' } });

    const actionableRegion = screen.getByRole('region', { name: '材料准备项列表' });

    // Official form is visible in the actionable checklist (effective status is not_started)
    expect(within(actionableRegion).getByText('INZ 在线学生签证申请表')).toBeInTheDocument();

    // 2. Open details for the official form
    const details = within(actionableRegion).getByText('INZ 在线学生签证申请表').closest('details');
    expect(details).toBeInTheDocument();
    if (details) details.open = true;

    // 3. Edit inner PreparationField: change to in_progress
    const prepFieldSelect = screen.getByLabelText('护照详细信息 准备状态');
    fireEvent.change(prepFieldSelect, { target: { value: 'in_progress' } });

    // 4. Wait for and assert that parent effective status has actually transitioned to "准备中"
    await waitFor(() => {
      const formCard = within(actionableRegion).getByText('INZ 在线学生签证申请表').closest('details');
      expect(formCard).toBeInTheDocument();
      // Status chip inside summary should now display "准备中"
      const statusChip = formCard?.querySelector('.status-chip');
      expect(statusChip).toHaveTextContent('准备中');
    });

    // 5. Official form item MUST REMAIN VISIBLE due to activeTaskItemId override even under not_started filter
    expect(within(actionableRegion).getByText('INZ 在线学生签证申请表')).toBeInTheDocument();

    // 6. When user closes the details, activeTaskItemId is released, so the item disappears under not_started filter
    if (details) {
      details.open = false;
      fireEvent(details, new Event('toggle', { bubbles: true }));
    }

    // 7. Verify Official Form card is removed from DOM under not_started filter and no unrelated next-action jump remains
    await waitFor(() => {
      expect(within(actionableRegion).queryByText('INZ 在线学生签证申请表')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: '定位到该项' })).not.toBeInTheDocument();
    });
    expect(within(actionableRegion).getByText('没有匹配当前筛选条件的材料项。')).toBeInTheDocument();
  });

  it('P. releases active draft and task context when user closes the outer ChecklistItem details', () => {
    const handleStatusChange = vi.fn();
    const { rerender } = render(
      <ChecklistView
        items={[studyConnectionItem]}
        statuses={{ 'background.studyConnection': 'not_started' }}
        sources={[dummySource]}
        onStatusChange={handleStatusChange}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    // Filter by not_started
    const statusSelect = screen.getByLabelText('完成状态');
    fireEvent.change(statusSelect, { target: { value: 'not_started' } });

    // Open outer details
    const details = screen.getByText('整理本次课程选择与过往经历的联系', { selector: '.item-title' }).closest('details');
    expect(details).toBeInTheDocument();
    if (details) details.open = true;

    // Open draft preparation (sets activeTaskItemId and activeDraftItemId)
    fireEvent.click(screen.getByRole('button', { name: '整理草稿' }));

    // Change status to in_progress
    const itemStatusSelect = screen.getByLabelText('当前状态');
    fireEvent.change(itemStatusSelect, { target: { value: 'in_progress' } });

    rerender(
      <ChecklistView
        items={[studyConnectionItem]}
        statuses={{ 'background.studyConnection': 'in_progress' }}
        sources={[dummySource]}
        onStatusChange={handleStatusChange}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    // Active item stays visible
    expect(screen.getByText('整理本次课程选择与过往经历的联系', { selector: '.item-title' })).toBeInTheDocument();

    // Close the outer details
    if (details) {
      details.open = false;
      fireEvent(details, new Event('toggle', { bubbles: true }));
    }

    // Active context released -> item disappears under not_started filter
    expect(screen.getByText('没有匹配当前筛选条件的材料项。')).toBeInTheDocument();
  });
});
