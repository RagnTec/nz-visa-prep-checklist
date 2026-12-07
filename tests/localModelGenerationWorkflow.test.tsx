import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ChecklistView } from '../src/components/ChecklistView';
import type { ChecklistItem, OfficialSource } from '../src/domain/types';
import {
  nzStudentFeePayingRoutePack,
  nzStudentStudyContinuityTask,
  nzStudentStudyContinuityTemplate
} from '../src/content/nz/student-fee-paying';
import * as localGenModule from '../src/domain/localGeneration';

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

const dummySource: OfficialSource = {
  id: 'inz.genuine-intentions-study',
  title: 'Genuine Intentions to Study',
  publisher: 'INZ',
  url: 'https://example.com/inz-study',
  checkedAt: '2026-09-01'
};

describe('C4D-2: Local Model Execution UI Workflow', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const completeAnswers = {
    background: {
      studyRelation: 'continuation',
      currentStage: 'working',
      highestQualification: 'bachelor',
      workHistory: 'continuous'
    }
  };

  const openPreparationSection = () => {
    const draftBtn = screen.getByRole('button', { name: '整理草稿' });
    fireEvent.click(draftBtn);
  };

  const fillRequiredRuntimeInputs = () => {
    // Fill in required runtime input fields for study continuity task
    const courseInput = screen.getByLabelText(/拟就读课程/i);
    fireEvent.change(courseInput, { target: { value: 'Master of Information Technology' } });

    const institutionInput = screen.getByLabelText(/教育机构/i);
    fireEvent.change(institutionInput, { target: { value: 'University of Auckland' } });

    const pastExpInput = screen.getByLabelText(/过往相关经历简述/i);
    fireEvent.change(pastExpInput, { target: { value: '软件工程师 3 年从业经验' } });

    const connectionInput = screen.getByLabelText(/学习目标与运用方向/i);
    fireEvent.change(connectionInput, { target: { value: '深化分布式系统与云架构知识，拓展职业方向' } });
  };

  it('A. by default, local model execution panel is collapsed, and "复制 Prompt" button works normally', () => {
    render(
      <ChecklistView
        items={[studyConnectionItem]}
        statuses={{}}
        sources={[dummySource]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        answers={completeAnswers}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    openPreparationSection();

    // Verify Copy Prompt button is present
    expect(screen.getByRole('button', { name: '复制 Prompt' })).toBeInTheDocument();

    // Verify trigger button is present
    const localToggleBtn = screen.getByRole('button', { name: '使用本地模型（实验性）' });
    expect(localToggleBtn).toBeInTheDocument();
    expect(localToggleBtn).toHaveAttribute('aria-expanded', 'false');

    // Local model panel content should NOT be rendered
    expect(screen.queryByLabelText(/服务地址 \(Endpoint\)/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/模型名称 \(Model\)/i)).not.toBeInTheDocument();
  });

  it('B. clicking "使用本地模型（实验性）" expands the execution panel; clicking again collapses it', () => {
    render(
      <ChecklistView
        items={[studyConnectionItem]}
        statuses={{}}
        sources={[dummySource]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        answers={completeAnswers}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    openPreparationSection();

    const localToggleBtn = screen.getByRole('button', { name: '使用本地模型（实验性）' });
    fireEvent.click(localToggleBtn);

    // Now expanded
    expect(screen.getByRole('button', { name: '收起本地模型' })).toBeInTheDocument();
    expect(screen.getByLabelText(/服务地址 \(Endpoint\)/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/模型名称 \(Model\)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '生成草稿' })).toBeInTheDocument();
    expect(screen.getByText(/仅支持本机 Loopback 地址/i)).toBeInTheDocument();

    // Collapse
    fireEvent.click(screen.getByRole('button', { name: '收起本地模型' }));
    expect(screen.queryByLabelText(/服务地址 \(Endpoint\)/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '使用本地模型（实验性）' })).toBeInTheDocument();
  });

  it('C. blocks local generation if required facts are missing, but permits generation when only optional facts are missing', async () => {
    // Render without required runtime inputs filled
    render(
      <ChecklistView
        items={[studyConnectionItem]}
        statuses={{}}
        sources={[dummySource]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        answers={{
          background: {
            studyRelation: 'continuation'
          }
        }}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    openPreparationSection();
    fireEvent.click(screen.getByRole('button', { name: '使用本地模型（实验性）' }));

    const generateBtn = screen.getByRole('button', { name: '生成草稿' });
    const generateSpy = vi.spyOn(localGenModule, 'generateWithLocalModel');

    fireEvent.click(generateBtn);

    // Generation is blocked with required facts guide message
    expect(screen.getByRole('alert')).toHaveTextContent('请先补齐必填信息，再使用本地模型生成草稿。');
    expect(generateSpy).not.toHaveBeenCalled();

    // Now fill required inputs
    fillRequiredRuntimeInputs();

    // Provide endpoint and model
    const endpointInput = screen.getByLabelText(/服务地址 \(Endpoint\)/i);
    const modelInput = screen.getByLabelText(/模型名称 \(Model\)/i);
    fireEvent.change(endpointInput, { target: { value: 'http://127.0.0.1:11434/v1/chat/completions' } });
    fireEvent.change(modelInput, { target: { value: 'llama3:8b' } });

    generateSpy.mockResolvedValueOnce({
      text: 'Sample generated draft statement',
    });

    fireEvent.click(generateBtn);

    await waitFor(() => {
      expect(generateSpy).toHaveBeenCalledTimes(1);
    });
  });

  it('D. inputs are transient in-memory and do not invoke any storage / persistence', () => {
    const onStatusChange = vi.fn();
    render(
      <ChecklistView
        items={[studyConnectionItem]}
        statuses={{}}
        sources={[dummySource]}
        onStatusChange={onStatusChange}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        answers={completeAnswers}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    openPreparationSection();
    fireEvent.click(screen.getByRole('button', { name: '使用本地模型（实验性）' }));

    const endpointInput = screen.getByLabelText(/服务地址 \(Endpoint\)/i);
    const modelInput = screen.getByLabelText(/模型名称 \(Model\)/i);

    fireEvent.change(endpointInput, { target: { value: 'http://127.0.0.1:8000/v1/chat/completions' } });
    fireEvent.change(modelInput, { target: { value: 'qwen2.5:7b' } });

    expect(endpointInput).toHaveValue('http://127.0.0.1:8000/v1/chat/completions');
    expect(modelInput).toHaveValue('qwen2.5:7b');

    // No parent status change or persistence invoked
    expect(onStatusChange).not.toHaveBeenCalled();
  });

  it('E. rejects invalid endpoint or empty model before dispatching network request', () => {
    render(
      <ChecklistView
        items={[studyConnectionItem]}
        statuses={{}}
        sources={[dummySource]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        answers={completeAnswers}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    openPreparationSection();
    fillRequiredRuntimeInputs();
    fireEvent.click(screen.getByRole('button', { name: '使用本地模型（实验性）' }));

    const generateSpy = vi.spyOn(localGenModule, 'generateWithLocalModel');
    const endpointInput = screen.getByLabelText(/服务地址 \(Endpoint\)/i);
    const modelInput = screen.getByLabelText(/模型名称 \(Model\)/i);
    const generateBtn = screen.getByRole('button', { name: '生成草稿' });

    // 1. Remote endpoint rejected
    fireEvent.change(endpointInput, { target: { value: 'https://api.openai.com/v1/chat/completions' } });
    fireEvent.change(modelInput, { target: { value: 'gpt-4o' } });
    fireEvent.click(generateBtn);

    expect(screen.getByRole('alert')).toHaveTextContent('Endpoint 配置无效，请检查地址');
    expect(generateSpy).not.toHaveBeenCalled();

    // 2. Empty model rejected
    fireEvent.change(endpointInput, { target: { value: 'http://127.0.0.1:11434/v1/chat/completions' } });
    fireEvent.change(modelInput, { target: { value: '   ' } });
    fireEvent.click(generateBtn);

    expect(screen.getByRole('alert')).toHaveTextContent('请输入本地服务中的模型名称');
    expect(generateSpy).not.toHaveBeenCalled();
  });

  it('F. successful generation displays draft preview and "复制草稿" button with disclaimer', async () => {
    const generateSpy = vi.spyOn(localGenModule, 'generateWithLocalModel').mockResolvedValueOnce({
      text: '这是本地模型生成的学习计划陈述草稿。本人计划就读奥克兰大学...',
    });

    render(
      <ChecklistView
        items={[studyConnectionItem]}
        statuses={{}}
        sources={[dummySource]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        answers={completeAnswers}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    openPreparationSection();
    fillRequiredRuntimeInputs();
    fireEvent.click(screen.getByRole('button', { name: '使用本地模型（实验性）' }));

    const endpointInput = screen.getByLabelText(/服务地址 \(Endpoint\)/i);
    const modelInput = screen.getByLabelText(/模型名称 \(Model\)/i);
    fireEvent.change(endpointInput, { target: { value: 'http://127.0.0.1:11434/v1/chat/completions' } });
    fireEvent.change(modelInput, { target: { value: 'llama3:8b' } });

    fireEvent.click(screen.getByRole('button', { name: '生成草稿' }));

    await waitFor(() => {
      expect(screen.getByLabelText('本地模型生成的说明草稿')).toBeInTheDocument();
    });

    // Check draft content and disclaimer
    const draftTextarea = screen.getByLabelText('本地模型生成的说明草稿');
    expect(draftTextarea).toHaveValue('这是本地模型生成的学习计划陈述草稿。本人计划就读奥克兰大学...');
    expect(screen.getByText('生成内容仅供整理与核对，请根据真实情况检查后再使用。')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '复制草稿' })).toBeInTheDocument();

    // Verify canonical request was constructed properly
    expect(generateSpy).toHaveBeenCalledTimes(1);
    const callArg = generateSpy.mock.calls[0][0];
    expect(callArg.config.endpoint).toBe('http://127.0.0.1:11434/v1/chat/completions');
    expect(callArg.config.model).toBe('llama3:8b');
    expect(callArg.request.taskKey).toBe(nzStudentStudyContinuityTask.taskKey);
    expect(callArg.request.prompt.systemInstruction).toBeDefined();
    expect(callArg.request.prompt.userPrompt).toBeDefined();
  });

  it('G. copy draft button writes draft text to clipboard and displays feedback', async () => {
    vi.spyOn(localGenModule, 'generateWithLocalModel').mockResolvedValueOnce({
      text: '草稿内容用于测试复制功能',
    });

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
        answers={completeAnswers}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    openPreparationSection();
    fillRequiredRuntimeInputs();
    fireEvent.click(screen.getByRole('button', { name: '使用本地模型（实验性）' }));

    const endpointInput = screen.getByLabelText(/服务地址 \(Endpoint\)/i);
    const modelInput = screen.getByLabelText(/模型名称 \(Model\)/i);
    fireEvent.change(endpointInput, { target: { value: 'http://127.0.0.1:11434/v1/chat/completions' } });
    fireEvent.change(modelInput, { target: { value: 'llama3:8b' } });

    fireEvent.click(screen.getByRole('button', { name: '生成草稿' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '复制草稿' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: '复制草稿' }));

    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledWith('草稿内容用于测试复制功能');
      expect(screen.getByText('✓ 草稿已成功复制到剪贴板')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '已复制草稿' })).toBeInTheDocument();
    });
  });

  it('H. cancel button aborts in-flight generation and displays neutral notice', async () => {
    let capturedSignal: AbortSignal | undefined;
    vi.spyOn(localGenModule, 'generateWithLocalModel').mockImplementation(async ({ signal }) => {
      capturedSignal = signal;
      return new Promise((_, reject) => {
        signal!.addEventListener('abort', () => {
          reject(new localGenModule.LocalGenerationError('aborted', 'Aborted'));
        });
      });
    });

    render(
      <ChecklistView
        items={[studyConnectionItem]}
        statuses={{}}
        sources={[dummySource]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        answers={completeAnswers}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    openPreparationSection();
    fillRequiredRuntimeInputs();
    fireEvent.click(screen.getByRole('button', { name: '使用本地模型（实验性）' }));

    const endpointInput = screen.getByLabelText(/服务地址 \(Endpoint\)/i);
    const modelInput = screen.getByLabelText(/模型名称 \(Model\)/i);
    fireEvent.change(endpointInput, { target: { value: 'http://127.0.0.1:11434/v1/chat/completions' } });
    fireEvent.change(modelInput, { target: { value: 'llama3:8b' } });

    fireEvent.click(screen.getByRole('button', { name: '生成草稿' }));

    // Buttons during generation
    expect(screen.getByRole('button', { name: '生成中…' })).toBeDisabled();
    const cancelBtn = screen.getByRole('button', { name: '取消生成' });
    expect(cancelBtn).toBeInTheDocument();

    // Click cancel
    fireEvent.click(cancelBtn);

    await waitFor(() => {
      expect(capturedSignal?.aborted).toBe(true);
      expect(screen.getByText('已取消生成')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '生成草稿' })).not.toBeDisabled();
    });
  });

  it('I. displays actionable error messages when local service fails (connection_failed / http_error / invalid_response)', async () => {
    const generateSpy = vi.spyOn(localGenModule, 'generateWithLocalModel');

    render(
      <ChecklistView
        items={[studyConnectionItem]}
        statuses={{}}
        sources={[dummySource]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        answers={completeAnswers}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    openPreparationSection();
    fillRequiredRuntimeInputs();
    fireEvent.click(screen.getByRole('button', { name: '使用本地模型（实验性）' }));

    const endpointInput = screen.getByLabelText(/服务地址 \(Endpoint\)/i);
    const modelInput = screen.getByLabelText(/模型名称 \(Model\)/i);
    fireEvent.change(endpointInput, { target: { value: 'http://127.0.0.1:11434/v1/chat/completions' } });
    fireEvent.change(modelInput, { target: { value: 'llama3:8b' } });

    // 1. Connection failed error
    generateSpy.mockRejectedValueOnce(
      new localGenModule.LocalGenerationError('connection_failed', 'Failed to fetch')
    );
    fireEvent.click(screen.getByRole('button', { name: '生成草稿' }));

    await waitFor(() => {
      expect(screen.getByText(/无法连接到本地服务。请确认服务已启动/i)).toBeInTheDocument();
    });

    // 2. HTTP error (e.g. model not found 404)
    generateSpy.mockRejectedValueOnce(
      new localGenModule.LocalGenerationError('http_error', 'HTTP 404', 404)
    );
    fireEvent.click(screen.getByRole('button', { name: '生成草稿' }));

    await waitFor(() => {
      expect(screen.getByText(/本地服务返回了错误状态。请检查模型名称是否在服务中已安装/i)).toBeInTheDocument();
    });

    // 3. Invalid response format
    generateSpy.mockRejectedValueOnce(
      new localGenModule.LocalGenerationError('invalid_response', 'Malformed JSON')
    );
    fireEvent.click(screen.getByRole('button', { name: '生成草稿' }));

    await waitFor(() => {
      expect(screen.getByText(/本地服务返回格式不兼容。请确认该地址提供标准的 OpenAI-compatible/i)).toBeInTheDocument();
    });
  });

  it('J. detects stale draft when inputs change, shows stale alert and "重新生成", keeps draft if regeneration fails', async () => {
    const generateSpy = vi.spyOn(localGenModule, 'generateWithLocalModel');
    generateSpy.mockResolvedValueOnce({
      text: '第一版草稿：初始经历描述',
    });

    render(
      <ChecklistView
        items={[studyConnectionItem]}
        statuses={{}}
        sources={[dummySource]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        answers={completeAnswers}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    openPreparationSection();
    fillRequiredRuntimeInputs();
    fireEvent.click(screen.getByRole('button', { name: '使用本地模型（实验性）' }));

    const endpointInput = screen.getByLabelText(/服务地址 \(Endpoint\)/i);
    const modelInput = screen.getByLabelText(/模型名称 \(Model\)/i);
    fireEvent.change(endpointInput, { target: { value: 'http://127.0.0.1:11434/v1/chat/completions' } });
    fireEvent.change(modelInput, { target: { value: 'llama3:8b' } });

    fireEvent.click(screen.getByRole('button', { name: '生成草稿' }));

    await waitFor(() => {
      expect(screen.getByLabelText('本地模型生成的说明草稿')).toHaveValue('第一版草稿：初始经历描述');
    });

    // Draft is NOT stale initially
    expect(screen.queryByText(/当前草稿基于修改前的信息/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '生成草稿' })).toBeInTheDocument();

    // Now change one runtime input
    const courseInput = screen.getByLabelText(/拟就读课程/i);
    fireEvent.change(courseInput, { target: { value: 'Master of Data Science' } });

    // Draft becomes stale
    expect(screen.getByText(/当前草稿基于修改前的信息，请点击“重新生成”以使用最新内容。/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '重新生成' })).toBeInTheDocument();
    // Draft textarea remains visible and copyable
    expect(screen.getByLabelText('本地模型生成的说明草稿')).toHaveValue('第一版草稿：初始经历描述');

    // If regeneration fails, the old draft is NOT erased
    generateSpy.mockRejectedValueOnce(
      new localGenModule.LocalGenerationError('connection_failed', 'Connection refused')
    );
    fireEvent.click(screen.getByRole('button', { name: '重新生成' }));

    await waitFor(() => {
      expect(screen.getByText(/无法连接到本地服务/i)).toBeInTheDocument();
      // Old draft still present
      expect(screen.getByLabelText('本地模型生成的说明草稿')).toHaveValue('第一版草稿：初始经历描述');
    });

    // If regeneration succeeds, draft is replaced and stale alert disappears
    generateSpy.mockResolvedValueOnce({
      text: '第二版草稿：关于 Data Science 的最新描述',
    });
    fireEvent.click(screen.getByRole('button', { name: '重新生成' }));

    await waitFor(() => {
      expect(screen.getByLabelText('本地模型生成的说明草稿')).toHaveValue('第二版草稿：关于 Data Science 的最新描述');
      expect(screen.queryByText(/当前草稿基于修改前的信息/i)).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: '生成草稿' })).toBeInTheDocument();
    });
  });

  it('K. closing local model panel or collapsing outer draft section aborts in-flight request', async () => {
    let capturedSignal: AbortSignal | undefined;
    vi.spyOn(localGenModule, 'generateWithLocalModel').mockImplementation(async ({ signal }) => {
      capturedSignal = signal;
      return new Promise((_, reject) => {
        signal!.addEventListener('abort', () => {
          reject(new localGenModule.LocalGenerationError('aborted', 'Aborted'));
        });
      });
    });

    render(
      <ChecklistView
        items={[studyConnectionItem]}
        statuses={{}}
        sources={[dummySource]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        answers={completeAnswers}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    openPreparationSection();
    fillRequiredRuntimeInputs();
    fireEvent.click(screen.getByRole('button', { name: '使用本地模型（实验性）' }));

    const endpointInput = screen.getByLabelText(/服务地址 \(Endpoint\)/i);
    const modelInput = screen.getByLabelText(/模型名称 \(Model\)/i);
    fireEvent.change(endpointInput, { target: { value: 'http://127.0.0.1:11434/v1/chat/completions' } });
    fireEvent.change(modelInput, { target: { value: 'llama3:8b' } });

    fireEvent.click(screen.getByRole('button', { name: '生成草稿' }));
    expect(screen.getByRole('button', { name: '生成中…' })).toBeInTheDocument();

    // Closing the local model panel aborts request
    fireEvent.click(screen.getByRole('button', { name: '收起本地模型' }));
    expect(capturedSignal?.aborted).toBe(true);
  });

  it('L. in-flight prompt edit marks result stale immediately upon resolution without losing draft', async () => {
    let resolveGeneration!: (val: localGenModule.LocalGenerationResult) => void;
    const pendingPromise = new Promise<localGenModule.LocalGenerationResult>((resolve) => {
      resolveGeneration = resolve;
    });

    const generateSpy = vi.spyOn(localGenModule, 'generateWithLocalModel').mockReturnValueOnce(pendingPromise);

    render(
      <ChecklistView
        items={[studyConnectionItem]}
        statuses={{}}
        sources={[dummySource]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        answers={completeAnswers}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    openPreparationSection();
    fillRequiredRuntimeInputs();
    fireEvent.click(screen.getByRole('button', { name: '使用本地模型（实验性）' }));

    const endpointInput = screen.getByLabelText(/服务地址 \(Endpoint\)/i);
    const modelInput = screen.getByLabelText(/模型名称 \(Model\)/i);
    fireEvent.change(endpointInput, { target: { value: 'http://127.0.0.1:11434/v1/chat/completions' } });
    fireEvent.change(modelInput, { target: { value: 'llama3:8b' } });

    // Click generate: request is dispatched and pending
    fireEvent.click(screen.getByRole('button', { name: '生成草稿' }));
    expect(screen.getByRole('button', { name: '生成中…' })).toBeInTheDocument();
    expect(generateSpy).toHaveBeenCalledTimes(1);

    // Verify initial request used snapshot of Prompt A (Master of IT)
    const initialCallArg = generateSpy.mock.calls[0][0];
    expect(initialCallArg.request.prompt.userPrompt).toContain('Master of Information Technology');

    // While request is still in-flight, user edits an input field to create Prompt B
    const courseInput = screen.getByLabelText(/拟就读课程/i);
    fireEvent.change(courseInput, { target: { value: 'Master of Artificial Intelligence' } });

    // Now resolve the in-flight request with Draft A
    resolveGeneration({
      text: '草稿 A：基于 Master of IT 的规划',
    });

    // Verify: Draft A is rendered, but immediately flagged as stale
    await waitFor(() => {
      expect(screen.getByLabelText('本地模型生成的说明草稿')).toHaveValue('草稿 A：基于 Master of IT 的规划');
    });

    expect(screen.getByText(/当前草稿基于修改前的信息，请点击“重新生成”以使用最新内容。/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '重新生成' })).toBeInTheDocument();
  });

  it('M. generating status prevents duplicate submission while request is in-flight', async () => {
    let resolveGeneration!: (val: localGenModule.LocalGenerationResult) => void;
    const pendingPromise = new Promise<localGenModule.LocalGenerationResult>((resolve) => {
      resolveGeneration = resolve;
    });

    const generateSpy = vi.spyOn(localGenModule, 'generateWithLocalModel').mockReturnValueOnce(pendingPromise);

    render(
      <ChecklistView
        items={[studyConnectionItem]}
        statuses={{}}
        sources={[dummySource]}
        onStatusChange={vi.fn()}
        onRestart={vi.fn()}
        onExport={vi.fn()}
        answers={completeAnswers}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    openPreparationSection();
    fillRequiredRuntimeInputs();
    fireEvent.click(screen.getByRole('button', { name: '使用本地模型（实验性）' }));

    const endpointInput = screen.getByLabelText(/服务地址 \(Endpoint\)/i);
    const modelInput = screen.getByLabelText(/模型名称 \(Model\)/i);
    fireEvent.change(endpointInput, { target: { value: 'http://127.0.0.1:11434/v1/chat/completions' } });
    fireEvent.change(modelInput, { target: { value: 'llama3:8b' } });

    const generateBtn = screen.getByRole('button', { name: '生成草稿' });
    fireEvent.click(generateBtn);

    expect(generateSpy).toHaveBeenCalledTimes(1);

    // Button is now disabled and clicking it does NOT call generateWithLocalModel again
    const generatingBtn = screen.getByRole('button', { name: '生成中…' });
    expect(generatingBtn).toBeDisabled();
    fireEvent.click(generatingBtn);

    expect(generateSpy).toHaveBeenCalledTimes(1);

    // Resolve promise to clean up
    resolveGeneration({
      text: '完成生成',
    });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: '生成草稿' })).toBeInTheDocument();
    });
  });

  it('N. local model execution lifecycle maintains strict persistence boundary without triggering storage callbacks', async () => {
    const onStatusChange = vi.fn();
    const onRestart = vi.fn();
    const onExport = vi.fn();

    vi.spyOn(localGenModule, 'generateWithLocalModel').mockResolvedValueOnce({
      text: '草稿文本',
    });

    render(
      <ChecklistView
        items={[studyConnectionItem]}
        statuses={{}}
        sources={[dummySource]}
        onStatusChange={onStatusChange}
        onRestart={onRestart}
        onExport={onExport}
        answers={completeAnswers}
        routePack={nzStudentFeePayingRoutePack}
      />
    );

    openPreparationSection();
    fillRequiredRuntimeInputs();
    fireEvent.click(screen.getByRole('button', { name: '使用本地模型（实验性）' }));

    const endpointInput = screen.getByLabelText(/服务地址 \(Endpoint\)/i);
    const modelInput = screen.getByLabelText(/模型名称 \(Model\)/i);
    fireEvent.change(endpointInput, { target: { value: 'http://127.0.0.1:11434/v1/chat/completions' } });
    fireEvent.change(modelInput, { target: { value: 'llama3:8b' } });

    fireEvent.click(screen.getByRole('button', { name: '生成草稿' }));

    await waitFor(() => {
      expect(screen.getByLabelText('本地模型生成的说明草稿')).toHaveValue('草稿文本');
    });

    // Zero callbacks to any storage/persistence functions
    expect(onStatusChange).not.toHaveBeenCalled();
    expect(onRestart).not.toHaveBeenCalled();
    expect(onExport).not.toHaveBeenCalled();
  });
});
