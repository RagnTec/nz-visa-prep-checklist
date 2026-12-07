import { useMemo, useState, useRef, useEffect } from 'react';
import type { RoutePack } from '../domain/route';
import type {
  GenerationTaskDefinition,
  PromptTemplateDefinition
} from '../domain/generationTypes';
import { buildGenerationContext } from '../domain/generationContext';
import { buildCanonicalPrompt, createGenerationRequest } from '../domain/promptBuilder';
import {
  generateWithLocalModel,
  validateLocalModelEndpoint,
  LocalGenerationError,
  type LocalModelConfig
} from '../domain/localGeneration';
import { projectNzStudentAnswersForGeneration } from '../content/nz/student-fee-paying';
import { useI18n } from '../i18n/LocaleContext';

const DEFAULT_LOCAL_GENERATION_TIMEOUT_MS = 120000;

interface Props {
  task: GenerationTaskDefinition;
  template: PromptTemplateDefinition;
  route: RoutePack;
  answers?: Record<string, unknown> | null;
  isOpen: boolean;
  onToggleOpen: () => void;
  timeoutMs?: number;
}

type LocalGenerationStatus = 'idle' | 'generating' | 'success' | 'error' | 'aborted';

interface LocalGenerationErrorDisplay {
  category: string;
  guideMessage: string;
  detail?: string;
}

export function PromptPreparationSection({
  task,
  template,
  route,
  answers,
  isOpen,
  onToggleOpen,
  timeoutMs = DEFAULT_LOCAL_GENERATION_TIMEOUT_MS
}: Props) {
  const { locale, t } = useI18n();
  // Local transient state for generation inputs (does not persist to storage)
  const [runtimeInputs, setRuntimeInputs] = useState<Record<string, string>>({});
  const [copyFeedback, setCopyFeedback] = useState<'idle' | 'copied' | 'error'>('idle');
  const timerRef = useRef<number | null>(null);

  // Local Model transient states (pure in-memory, never persisted)
  const [isLocalModelOpen, setIsLocalModelOpen] = useState(false);
  const [localEndpoint, setLocalEndpoint] = useState('');
  const [localModelName, setLocalModelName] = useState('');
  const [generationStatus, setGenerationStatus] = useState<LocalGenerationStatus>('idle');
  const [generatedDraftText, setGeneratedDraftText] = useState<string | null>(null);
  const [generatedFromPromptText, setGeneratedFromPromptText] = useState<string | null>(null);
  const [localErrorDisplay, setLocalErrorDisplay] = useState<LocalGenerationErrorDisplay | null>(null);
  const [draftCopyFeedback, setDraftCopyFeedback] = useState<'idle' | 'copied' | 'error'>('idle');
  const draftTimerRef = useRef<number | null>(null);

  // Single-controller lifecycle & request-sequence isolation
  const abortControllerRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);
  const timeoutTimerRef = useRef<number | null>(null);
  const timedOutRef = useRef(false);

  const clearRequestTimeout = () => {
    if (timeoutTimerRef.current !== null) {
      window.clearTimeout(timeoutTimerRef.current);
      timeoutTimerRef.current = null;
    }
  };

  // Cleanup timers and in-flight request when component unmounts
  useEffect(() => {
    return () => {
      requestSeqRef.current += 1;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      if (draftTimerRef.current !== null) {
        window.clearTimeout(draftTimerRef.current);
      }
      clearRequestTimeout();
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
    };
  }, []);

  // When outer panel is closed or route/task switches, cancel any running local generation
  useEffect(() => {
    if (!isOpen) {
      requestSeqRef.current += 1;
      clearRequestTimeout();
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
        setGenerationStatus('idle');
      }
    }
  }, [isOpen]);

  useEffect(() => {
    requestSeqRef.current += 1;
    clearRequestTimeout();
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setGenerationStatus('idle');
    setLocalErrorDisplay(null);
  }, [route.id, task.taskKey]);

  // 1. Build Generation Context from real answers, route, and runtime inputs
  const context = useMemo(() => {
    const projectedAnswers =
      route.id === 'nz-student-fee-paying'
        ? projectNzStudentAnswersForGeneration(answers ?? undefined)
        : (answers ?? undefined);

    return buildGenerationContext({
      task,
      route,
      answers: projectedAnswers,
      runtimeInputs
    });
  }, [task, route, answers, runtimeInputs]);

  // 2. Build Canonical Prompt
  const promptResult = useMemo(() => {
    return buildCanonicalPrompt(task, context, template);
  }, [task, context, template]);

  // 3. Synthesize full prompt text for inspection, copying, and stale tracking
  const fullPromptText = useMemo(() => {
    const parts: string[] = [];
    if (promptResult.systemInstruction) {
      parts.push(`【角色与要求】\n${promptResult.systemInstruction}`);
    }
    parts.push(`【推荐 Prompt】\n${promptResult.userPrompt}`);
    return parts.join('\n\n');
  }, [promptResult]);

  // Determine whether current generated draft is stale relative to current prompt
  const isDraftStale = Boolean(
    generatedDraftText &&
    generatedFromPromptText &&
    generatedFromPromptText !== fullPromptText
  );

  // 4. Handle copy prompt
  const handleCopyPrompt = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(fullPromptText);
        setCopyFeedback('copied');
        if (timerRef.current !== null) {
          window.clearTimeout(timerRef.current);
        }
        timerRef.current = window.setTimeout(() => {
          setCopyFeedback('idle');
        }, 3000);
      } else {
        throw new Error('Clipboard API unavailable');
      }
    } catch {
      setCopyFeedback('error');
    }
  };

  // 5. Handle copy generated draft
  const handleCopyDraft = async () => {
    if (!generatedDraftText) return;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(generatedDraftText);
        setDraftCopyFeedback('copied');
        if (draftTimerRef.current !== null) {
          window.clearTimeout(draftTimerRef.current);
        }
        draftTimerRef.current = window.setTimeout(() => {
          setDraftCopyFeedback('idle');
        }, 3000);
      } else {
        throw new Error('Clipboard API unavailable');
      }
    } catch {
      setDraftCopyFeedback('error');
    }
  };

  // 6. Toggle Local Model section with in-flight abort protection
  const handleToggleLocalModel = () => {
    if (isLocalModelOpen) {
      // Closing section aborts active request and invalidates sequence
      requestSeqRef.current += 1;
      clearRequestTimeout();
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      setIsLocalModelOpen(false);
      setGenerationStatus('idle');
      setLocalErrorDisplay(null);
    } else {
      setIsLocalModelOpen(true);
    }
  };

  // 7. Cancel in-flight generation
  const handleCancelGeneration = () => {
    requestSeqRef.current += 1;
    timedOutRef.current = false;
    clearRequestTimeout();
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setGenerationStatus('aborted');
    setLocalErrorDisplay(null);
  };

  // 8. Execute Local Model Generation
  const handleGenerateLocalDraft = async () => {
    // Prevent duplicate concurrent submission
    if (generationStatus === 'generating') {
      return;
    }

    // A. Guard: Missing required facts block execution
    if (promptResult.hasMissingRequiredFacts) {
      setLocalErrorDisplay({
        category: 'blocked',
        guideMessage:
          locale === 'en'
            ? 'Complete the required fields above before generating a draft with a local model.'
            : '请先补齐必填信息，再使用本地模型生成草稿。'
      });
      return;
    }

    // B. Guard: Endpoint validation
    const endpointValidation = validateLocalModelEndpoint(localEndpoint);
    if (!endpointValidation.valid) {
      setLocalErrorDisplay({
        category: 'invalid_config',
        guideMessage:
          locale === 'en'
            ? 'Invalid endpoint configuration. Check the URL.'
            : 'Endpoint 配置无效，请检查地址',
        detail:
          endpointValidation.error ??
          (locale === 'en' ? 'Only loopback addresses are allowed.' : '仅支持本机 loopback 地址')
      });
      return;
    }

    // C. Guard: Model name validation
    if (!localModelName || !localModelName.trim()) {
      setLocalErrorDisplay({
        category: 'invalid_config',
        guideMessage:
          locale === 'en'
            ? 'Enter the model name exposed by your local service.'
            : '请输入本地服务中的模型名称'
      });
      return;
    }

    // Capture request-start snapshots synchronously
    const requestPromptSnapshot = fullPromptText;
    const requestCanonicalPrompt = promptResult;
    const requestContext = context;
    const mySeq = ++requestSeqRef.current;
    timedOutRef.current = false;

    // Reset transient errors
    setLocalErrorDisplay(null);
    setGenerationStatus('generating');

    // Create fresh AbortController and single timeout timer
    const controller = new AbortController();
    abortControllerRef.current = controller;
    clearRequestTimeout();
    timeoutTimerRef.current = window.setTimeout(() => {
      if (requestSeqRef.current === mySeq) {
        timedOutRef.current = true;
        requestSeqRef.current += 1;
        controller.abort();
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setGenerationStatus('error');
        setLocalErrorDisplay({
          category: 'timeout',
          guideMessage:
            locale === 'en'
              ? 'Local model request timed out. Check whether your local service is responsive and retry.'
              : '本地模型请求超时，请检查本地服务响应状态后重试。'
        });
      }
    }, timeoutMs);

    const config: LocalModelConfig = {
      endpoint: localEndpoint.trim(),
      model: localModelName.trim()
    };

    try {
      const canonicalRequest = createGenerationRequest(task, requestCanonicalPrompt, requestContext);
      const result = await generateWithLocalModel({
        config,
        request: canonicalRequest,
        signal: controller.signal
      });

      if (requestSeqRef.current !== mySeq) {
        return;
      }

      // Successful completion replaces draft and sets generatedFromPromptText to request snapshot
      setGeneratedDraftText(result.text);
      setGeneratedFromPromptText(requestPromptSnapshot);
      setGenerationStatus('success');
      setLocalErrorDisplay(null);
    } catch (err: unknown) {
      if (requestSeqRef.current !== mySeq) {
        return;
      }
      if (timedOutRef.current) {
        setGenerationStatus('error');
        setLocalErrorDisplay({
          category: 'timeout',
          guideMessage:
            locale === 'en'
              ? 'Local model request timed out. Check whether your local service is responsive and retry.'
              : '本地模型请求超时，请检查本地服务响应状态后重试。'
        });
      } else if (controller.signal.aborted || (err instanceof LocalGenerationError && err.category === 'aborted')) {
        setGenerationStatus('aborted');
        setLocalErrorDisplay(null);
      } else if (err instanceof LocalGenerationError) {
        setGenerationStatus('error');
        setLocalErrorDisplay(mapLocalGenerationError(err));
      } else {
        setGenerationStatus('error');
        setLocalErrorDisplay({
          category: 'unknown',
          guideMessage:
            locale === 'en'
              ? 'Unexpected error during local generation. Check your local service status.'
              : '生成遇到未预期问题，请检查本地服务状态'
        });
      }
    } finally {
      if (requestSeqRef.current === mySeq) {
        clearRequestTimeout();
      }
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }
  };

  // Helper mapping error categories to accessible user guides
  const mapLocalGenerationError = (err: LocalGenerationError): LocalGenerationErrorDisplay => {
    switch (err.category) {
      case 'invalid_config':
        return {
          category: 'invalid_config',
          guideMessage:
            locale === 'en' ? 'Check Endpoint and model name settings.' : '请检查 Endpoint 与模型名称设置',
          detail: err.message
        };
      case 'connection_failed':
        return {
          category: 'connection_failed',
          guideMessage:
            locale === 'en'
              ? 'Could not connect to the local service. Confirm it is running, the host/port is right, and CORS is allowed.'
              : '无法连接到本地服务。请确认服务已启动、地址端口正确，并检查服务是否允许跨源访问 (CORS) 或受到浏览器访问限制。',
          detail: err.message
        };
      case 'http_error':
        return {
          category: 'http_error',
          guideMessage:
            locale === 'en'
              ? 'Local service returned an HTTP error. Check whether the model name is loaded.'
              : '本地服务返回了错误状态。请检查模型名称是否在服务中已安装/加载。',
          detail: err.message
        };
      case 'invalid_response':
        return {
          category: 'invalid_response',
          guideMessage:
            locale === 'en'
              ? 'Incompatible response format. Ensure the endpoint returns a standard OpenAI-compatible Chat Completions JSON payload.'
              : '本地服务返回格式不兼容。请确认该地址提供标准的 OpenAI-compatible Chat Completions 接口响应。',
          detail: err.message
        };
      case 'aborted':
        return {
          category: 'aborted',
          guideMessage: t('promptAbortedNotice')
        };
      default:
        return {
          category: 'error',
          guideMessage:
            locale === 'en'
              ? 'Local model generation encountered an error. Check your local service status.'
              : '本地模型生成遇到问题，请检查本地服务状态',
          detail: err.message
        };
    }
  };

  // Generation input requirements
  const generationInputRequirements = useMemo(() => {
    return task.factRequirements.filter((r) => r.source.type === 'generation_input');
  }, [task]);

  return (
    <div className="prompt-preparation-section no-print">
      <div className="prompt-preparation-bar">
        <button
          type="button"
          className="prompt-preparation-toggle-btn secondary small-btn"
          onClick={onToggleOpen}
          aria-expanded={isOpen}
          aria-controls={`prompt-prep-panel-${task.taskKey}`}
        >
          {isOpen ? t('promptToggleClose') : t('promptToggleOpen')}
        </button>
        <span className="prompt-preparation-hint">
          {t('promptHint')}
        </span>
      </div>

      {isOpen ? (
        <div
          id={`prompt-prep-panel-${task.taskKey}`}
          className="prompt-preparation-panel"
        >
          <div className="prompt-prep-header">
            <h4>{task.title}</h4>
            <p className="prompt-prep-intro">
              {t('promptIntro')}
            </p>
          </div>

          {/* Section A: Known Facts */}
          <div className="prompt-prep-subgroup">
            <h5>{t('promptKnownFactsTitle')}</h5>
            {context.knownFacts.length === 0 ? (
              <p className="prompt-prep-muted">{t('promptKnownFactsEmpty')}</p>
            ) : (
              <ul className="prompt-prep-known-facts-list">
                {context.knownFacts.map((fact) => (
                  <li key={fact.factKey}>
                    <span className="fact-label">{fact.label}{locale === 'en' ? ': ' : '：'}</span>
                    <span className="fact-value">{fact.formattedValue}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Section B: Generation-Specific Inputs */}
          {generationInputRequirements.length > 0 ? (
            <div className="prompt-prep-subgroup">
              <h5>{t('promptInputsTitle')}</h5>
              <div className="prompt-prep-inputs-grid">
                {generationInputRequirements.map((req) => {
                  const inputKey = req.source.type === 'generation_input' ? req.source.inputKey : req.factKey;
                  const value = runtimeInputs[inputKey] ?? '';
                  const isMultiline =
                    req.factKey === 'priorExperienceSummary' ||
                    req.factKey === 'targetCapabilityOrGoal';
                  const inputId = `prompt-input-${task.taskKey}-${inputKey}`;
                  const placeholderText =
                    locale === 'en' ? `Enter ${req.label}...` : `请输入${req.label}...`;

                  return (
                    <div key={req.factKey} className="prompt-input-field">
                      <label htmlFor={inputId}>
                        <span className="input-label-text">{req.label}</span>
                        {req.required ? (
                          <span className="input-required-mark" aria-hidden="true">*</span>
                        ) : null}
                      </label>
                      {req.recoveryHint ? (
                        <p className="input-hint">{req.recoveryHint}</p>
                      ) : null}
                      {isMultiline ? (
                        <textarea
                          id={inputId}
                          value={value}
                          onChange={(e) =>
                            setRuntimeInputs((prev) => ({
                              ...prev,
                              [inputKey]: e.target.value
                            }))
                          }
                          rows={3}
                          className="prompt-textarea"
                          placeholder={placeholderText}
                        />
                      ) : (
                        <input
                          id={inputId}
                          type="text"
                          value={value}
                          onChange={(e) =>
                            setRuntimeInputs((prev) => ({
                              ...prev,
                              [inputKey]: e.target.value
                            }))
                          }
                          className="prompt-text-input"
                          placeholder={placeholderText}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Section C: Readiness Banner & Warnings */}
          <div className="prompt-prep-readiness-banner" role="status" aria-live="polite">
            {promptResult.hasMissingRequiredFacts ? (
              <span className="readiness-tag incomplete">
                {locale === 'en'
                  ? `${promptResult.missingRequiredFactKeys.length} required details still missing`
                  : `还有 ${promptResult.missingRequiredFactKeys.length} 项关键信息待补充`}
              </span>
            ) : (
              <span className="readiness-tag complete">
                {t('promptReady')}
              </span>
            )}
          </div>

          {promptResult.warnings.length > 0 ? (
            <div className="prompt-prep-warnings warning" role="status">
              <strong>{t('promptWarningsTitle')}</strong>
              <ul>
                {promptResult.warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {/* Section D: Prompt Preview */}
          <div className="prompt-prep-subgroup">
            <div className="preview-label-row">
              <label htmlFor={`prompt-preview-${task.taskKey}`} className="preview-label">
                {t('promptPreviewLabel')}
              </label>
              <span className="preview-note">{t('promptPreviewNote')}</span>
            </div>
            <textarea
              id={`prompt-preview-${task.taskKey}`}
              readOnly
              value={fullPromptText}
              className="prompt-preview-textarea"
              rows={9}
              aria-label={t('promptPreviewAriaLabel')}
            />
          </div>

          {/* Section E: Primary Actions */}
          <div className="prompt-prep-actions">
            <button
              type="button"
              className="checklist-action-btn secondary prompt-copy-button"
              onClick={handleCopyPrompt}
            >
              {copyFeedback === 'copied' ? t('promptCopiedBtn') : t('promptCopyBtn')}
            </button>

            <button
              type="button"
              className="checklist-action-btn secondary local-model-toggle-btn"
              onClick={handleToggleLocalModel}
              aria-expanded={isLocalModelOpen}
              aria-controls={`local-model-section-${task.taskKey}`}
            >
              {isLocalModelOpen ? t('promptLocalModelCloseBtn') : t('promptLocalModelOpenBtn')}
            </button>

            {copyFeedback === 'copied' ? (
              <span className="copy-feedback-msg success" role="status">
                {t('promptCopySuccess')}
              </span>
            ) : null}
            {copyFeedback === 'error' ? (
              <span className="copy-feedback-msg error" role="alert">
                {t('promptCopyError')}
              </span>
            ) : null}
          </div>

          {/* Section F: Progressive Local Model Execution Section */}
          {isLocalModelOpen ? (
            <div
              id={`local-model-section-${task.taskKey}`}
              className="local-model-section"
            >
              <div className="local-model-header">
                <h5>{t('promptLocalModelTitle')}</h5>
                <p className="local-model-note">
                  {t('promptLocalModelPrivacyNote')}
                </p>
              </div>

              {/* Local Model Inputs */}
              <div className="local-model-inputs-grid">
                <div className="local-input-field">
                  <label htmlFor={`local-endpoint-input-${task.taskKey}`}>
                    {t('promptEndpointLabel')}
                  </label>
                  <input
                    id={`local-endpoint-input-${task.taskKey}`}
                    type="url"
                    value={localEndpoint}
                    disabled={generationStatus === 'generating'}
                    onChange={(e) => {
                      setLocalEndpoint(e.target.value);
                      if (localErrorDisplay) setLocalErrorDisplay(null);
                    }}
                    placeholder="http://127.0.0.1:<port>/v1/chat/completions"
                    className="local-endpoint-input"
                  />
                  <p className="input-hint">{t('promptEndpointHint')}</p>
                </div>

                <div className="local-input-field">
                  <label htmlFor={`local-model-input-${task.taskKey}`}>
                    {t('promptModelLabel')}
                  </label>
                  <input
                    id={`local-model-input-${task.taskKey}`}
                    type="text"
                    value={localModelName}
                    disabled={generationStatus === 'generating'}
                    onChange={(e) => {
                      setLocalModelName(e.target.value);
                      if (localErrorDisplay) setLocalErrorDisplay(null);
                    }}
                    placeholder={t('promptModelPlaceholder')}
                    className="local-model-input"
                  />
                </div>
              </div>

              {/* Execution Actions */}
              <div className="local-model-actions">
                <button
                  type="button"
                  className="checklist-action-btn primary local-generate-btn"
                  onClick={handleGenerateLocalDraft}
                  disabled={generationStatus === 'generating'}
                >
                  {generationStatus === 'generating'
                    ? t('promptGeneratingBtn')
                    : isDraftStale
                    ? t('promptRegenerateBtn')
                    : t('promptGenerateBtn')}
                </button>

                {generationStatus === 'generating' ? (
                  <button
                    type="button"
                    className="checklist-action-btn secondary local-cancel-btn"
                    onClick={handleCancelGeneration}
                  >
                    {t('promptCancelBtn')}
                  </button>
                ) : null}

                {generationStatus === 'aborted' ? (
                  <span className="local-status-notice neutral" role="status">
                    {t('promptAbortedNotice')}
                  </span>
                ) : null}
              </div>

              {/* Error / Guide Message */}
              {localErrorDisplay ? (
                <div className="local-error-alert" role="alert">
                  <p className="error-guide">{localErrorDisplay.guideMessage}</p>
                  {localErrorDisplay.detail ? (
                    <p className="error-detail">{localErrorDisplay.detail}</p>
                  ) : null}
                </div>
              ) : null}

              {/* Draft Output Area (editable, transient) */}
              {generatedDraftText !== null ? (
                <div className="local-draft-container">
                  <div className="draft-header-row">
                    <label
                      htmlFor={`local-draft-preview-${task.taskKey}`}
                      className="draft-label"
                    >
                      {t('promptDraftLabel')}
                    </label>
                    <span className="draft-disclaimer">
                      {t('promptDraftDisclaimer')}
                    </span>
                  </div>

                  {/* Stale Draft Alert */}
                  {isDraftStale ? (
                    <div className="local-stale-alert" role="status">
                      <span>{t('promptDraftStaleNotice')}</span>
                    </div>
                  ) : null}

                  <textarea
                    id={`local-draft-preview-${task.taskKey}`}
                    value={generatedDraftText}
                    onChange={(e) => setGeneratedDraftText(e.target.value)}
                    className="local-draft-textarea"
                    rows={8}
                    aria-label={t('promptDraftAriaLabel')}
                  />

                  <div className="draft-actions-row">
                    <button
                      type="button"
                      className="checklist-action-btn secondary draft-copy-btn"
                      onClick={handleCopyDraft}
                    >
                      {draftCopyFeedback === 'copied' ? t('promptCopiedDraftBtn') : t('promptCopyDraftBtn')}
                    </button>
                    {draftCopyFeedback === 'copied' ? (
                      <span className="copy-feedback-msg success" role="status">
                        {t('promptCopyDraftSuccess')}
                      </span>
                    ) : null}
                    {draftCopyFeedback === 'error' ? (
                      <span className="copy-feedback-msg error" role="alert">
                        {t('promptCopyDraftError')}
                      </span>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
