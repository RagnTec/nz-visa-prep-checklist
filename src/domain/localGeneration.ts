/**
 * Local Model Adapter Contract and Transport (Phase C4D-1).
 *
 * Provides a local-first, loopback-restricted adapter that executes a canonical
 * GenerationRequest against a user-configured OpenAI-compatible Chat Completions endpoint.
 *
 * Non-goals / Prohibitions:
 * - No credentials or API keys (Local model loopback does not require authentication).
 * - No brand-specific path guessing (Ollama, LM Studio, etc.).
 * - No leaking of metadata, raw answers, or sensitive fact maps to the network body.
 * - No automatic retry or streaming.
 */

import type { GenerationRequest } from './generationTypes';

/**
 * User-provided configuration for connecting to a local model HTTP endpoint.
 */
export interface LocalModelConfig {
  /**
   * Full loopback endpoint URL for OpenAI-compatible chat completions.
   * e.g. "http://127.0.0.1:11434/v1/chat/completions" or "http://localhost:1234/v1/chat/completions"
   */
  readonly endpoint: string;
  /**
   * The model identifier recognized by the local runtime.
   * e.g. "llama3:8b", "mistral-7b-instruct"
   */
  readonly model: string;
}

/**
 * Categorized error reasons for local model generation failure.
 */
export type LocalGenerationErrorCategory =
  | 'invalid_config'
  | 'connection_failed'
  | 'http_error'
  | 'invalid_response'
  | 'aborted';

/**
 * Structured, safe error for local generation failures.
 * Guarantees that sensitive prompt content is never embedded into the error message.
 */
export class LocalGenerationError extends Error {
  readonly category: LocalGenerationErrorCategory;
  readonly status?: number;

  constructor(category: LocalGenerationErrorCategory, message: string, status?: number) {
    super(message);
    this.name = 'LocalGenerationError';
    this.category = category;
    this.status = status;
  }
}

/**
 * Normalized execution result from local model generation.
 */
export interface LocalGenerationResult {
  readonly text: string;
  readonly model?: string;
}

/**
 * OpenAI-compatible message structure.
 */
export interface LocalChatMessage {
  readonly role: 'system' | 'user';
  readonly content: string;
}

/**
 * OpenAI-compatible chat completion payload.
 */
export interface LocalChatCompletionRequestBody {
  readonly model: string;
  readonly messages: readonly LocalChatMessage[];
}

/**
 * Validates that an endpoint URL is well-formed, uses http/https, and points strictly to a loopback host.
 * Accepts:
 * - "localhost"
 * - "127.0.0.1"
 * - "[::1]" or "::1"
 *
 * Rejects:
 * - Non-http(s) schemes (e.g. "file:", "javascript:", "ftp:")
 * - Remote hostnames, domains, and non-loopback LAN IPs
 */
export function validateLocalModelEndpoint(rawUrl: string): { valid: boolean; error?: string } {
  if (!rawUrl || typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { valid: false, error: 'Endpoint URL 不能为空' };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, error: 'Endpoint URL 格式不合法' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, error: `不支持的协议 "${parsed.protocol}"，仅允许 http: 或 https:` };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Endpoint 不支持包含用户名或密码凭据 (credentials)' };
  }

  const hostname = parsed.hostname.toLowerCase();
  const isLoopback =
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '[::1]' ||
    hostname === '::1';

  if (!isLoopback) {
    return {
      valid: false,
      error: `仅支持本机 Loopback 地址（localhost / 127.0.0.1 / [::1]），拒绝远程或局域网地址 "${hostname}"`
    };
  }

  return { valid: true };
}

/**
 * Pure builder function transforming a canonical GenerationRequest into an OpenAI-compatible request body.
 *
 * Privacy Invariants:
 * - Only transfers `model` and `messages`.
 * - System message is created only if `prompt.systemInstruction` is non-empty.
 * - Under NO circumstances includes `includedFacts`, `sensitivity`, `answers`, or `project`.
 */
export function buildLocalChatCompletionRequest(
  config: LocalModelConfig,
  request: GenerationRequest
): LocalChatCompletionRequestBody {
  if (!config.model || typeof config.model !== 'string' || !config.model.trim()) {
    throw new LocalGenerationError('invalid_config', '模型名称 (model) 不能为空');
  }

  const messages: LocalChatMessage[] = [];

  const systemInstruction = request.prompt.systemInstruction?.trim();
  if (systemInstruction) {
    messages.push({
      role: 'system',
      content: systemInstruction
    });
  }

  const userPrompt = request.prompt.userPrompt;
  messages.push({
    role: 'user',
    content: userPrompt
  });

  return {
    model: config.model.trim(),
    messages
  };
}

/**
 * Transport execution parameters.
 */
export interface GenerateWithLocalModelOptions {
  readonly config: LocalModelConfig;
  readonly request: GenerationRequest;
  readonly signal?: AbortSignal;
}

/**
 * Executes a GenerationRequest against a local OpenAI-compatible Chat Completions endpoint.
 *
 * Invariants:
 * - Loopback endpoint validation is strictly enforced before issuing fetch.
 * - Uses standard fetch without credentials or third-party wrappers.
 * - Does not perform automatic retries.
 * - Does not log or leak prompt contents into error messages.
 */
export async function generateWithLocalModel(
  options: GenerateWithLocalModelOptions
): Promise<LocalGenerationResult> {
  const { config, request, signal } = options;

  if (signal?.aborted) {
    throw new LocalGenerationError('aborted', '生成已被取消');
  }

  // 1. Validate endpoint
  const endpointValidation = validateLocalModelEndpoint(config.endpoint);
  if (!endpointValidation.valid) {
    throw new LocalGenerationError('invalid_config', endpointValidation.error ?? '无效的本地 Endpoint');
  }

  // 2. Build request body
  const body = buildLocalChatCompletionRequest(config, request);

  // 3. Perform network dispatch
  let response: Response;
  try {
    response = await fetch(config.endpoint.trim(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body),
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      signal
    });
  } catch (err) {
    if (signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
      throw new LocalGenerationError('aborted', '生成已被取消');
    }
    const message = err instanceof Error ? err.message : '连接本地模型服务失败';
    throw new LocalGenerationError('connection_failed', `无法连接到本地模型服务: ${message}`);
  }

  // 4. Handle HTTP errors
  if (!response.ok) {
    throw new LocalGenerationError(
      'http_error',
      `本地模型服务响应错误 (HTTP ${response.status} ${response.statusText})`,
      response.status
    );
  }

  // 5. Parse response JSON
  let json: unknown;
  try {
    json = await response.json();
  } catch {
    throw new LocalGenerationError('invalid_response', '本地模型服务返回了非法的 JSON 响应');
  }

  // 6. Validate OpenAI-compatible response structure
  if (!json || typeof json !== 'object') {
    throw new LocalGenerationError('invalid_response', '本地模型服务响应格式错误 (非对象结构)');
  }

  const record = json as Record<string, unknown>;
  const choices = record.choices;

  if (!Array.isArray(choices) || choices.length === 0) {
    throw new LocalGenerationError('invalid_response', '本地模型服务未返回有效的生成候选 (choices 为空)');
  }

  const firstChoice = choices[0];
  if (!firstChoice || typeof firstChoice !== 'object') {
    throw new LocalGenerationError('invalid_response', '本地模型服务返回了非法的生成候选项');
  }

  const message = (firstChoice as Record<string, unknown>).message;
  if (!message || typeof message !== 'object') {
    throw new LocalGenerationError('invalid_response', '本地模型服务的生成候选缺少 message 属性');
  }

  const content = (message as Record<string, unknown>).content;
  if (typeof content !== 'string' || !content.trim()) {
    throw new LocalGenerationError('invalid_response', '本地模型服务返回了空的文本内容');
  }

  const returnedModel =
    typeof record.model === 'string' && record.model.trim()
      ? record.model.trim()
      : config.model.trim();

  return {
    text: content.trim(),
    model: returnedModel
  };
}
