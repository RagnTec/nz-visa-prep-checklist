import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  validateLocalModelEndpoint,
  buildLocalChatCompletionRequest,
  generateWithLocalModel,
  LocalGenerationError,
  type LocalModelConfig
} from '../src/domain/localGeneration';
import type { GenerationRequest } from '../src/domain/generationTypes';

describe('C4D-1: Local Model Adapter Contract & Transport', () => {
  const dummyRequest: GenerationRequest = {
    taskKey: 'nz.student.studyContinuity',
    prompt: {
      taskKey: 'nz.student.studyContinuity',
      templateKey: 'nz.student.studyContinuity.default',
      systemInstruction: '你是一名新西兰学生签证材料准备助理。请客观总结事实。',
      userPrompt: '请整理本次学习的延续性说明草稿。',
      hasMissingRequiredFacts: false,
      missingRequiredFactKeys: [],
      warnings: []
    },
    metadata: {
      routeId: 'nz-student-fee-paying',
      includedFacts: [
        { factKey: 'chosenProgram', sensitivity: 'normal' },
        { factKey: 'applicantName', sensitivity: 'personal' }
      ]
    }
  };

  const validConfig: LocalModelConfig = {
    endpoint: 'http://127.0.0.1:11434/v1/chat/completions',
    model: 'qwen2.5:7b'
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('1. Endpoint validation (Loopback restriction)', () => {
    it('A. localhost endpoint is accepted', () => {
      const res = validateLocalModelEndpoint('http://localhost:11434/v1/chat/completions');
      expect(res.valid).toBe(true);
      expect(res.error).toBeUndefined();
    });

    it('B. 127.0.0.1 is accepted', () => {
      const res = validateLocalModelEndpoint('http://127.0.0.1:1234/v1/chat/completions');
      expect(res.valid).toBe(true);
      expect(res.error).toBeUndefined();
    });

    it('C. IPv6 loopback [::1] is accepted', () => {
      const res = validateLocalModelEndpoint('http://[::1]:8080/v1/chat/completions');
      expect(res.valid).toBe(true);
      expect(res.error).toBeUndefined();
    });

    it('D. https loopback is accepted', () => {
      const res = validateLocalModelEndpoint('https://localhost:8443/v1/chat/completions');
      expect(res.valid).toBe(true);
      expect(res.error).toBeUndefined();
    });

    it('E. public domain is rejected', () => {
      const res = validateLocalModelEndpoint('https://api.openai.com/v1/chat/completions');
      expect(res.valid).toBe(false);
      expect(res.error).toContain('仅支持本机 Loopback 地址');
    });

    it('F. LAN IP is rejected', () => {
      const res = validateLocalModelEndpoint('http://192.168.1.100:11434/v1/chat/completions');
      expect(res.valid).toBe(false);
      expect(res.error).toContain('仅支持本机 Loopback 地址');
    });

    it('G. invalid scheme is rejected', () => {
      const res = validateLocalModelEndpoint('file:///localhost/v1/chat/completions');
      expect(res.valid).toBe(false);
      expect(res.error).toContain('不支持的协议');
    });

    it('H. invalid URL format is rejected', () => {
      const res = validateLocalModelEndpoint('not-a-valid-url');
      expect(res.valid).toBe(false);
      expect(res.error).toContain('URL 格式不合法');
    });

    it('W. loopback endpoint with username/password is rejected', () => {
      const withUser = validateLocalModelEndpoint('http://user@localhost:1234/v1/chat/completions');
      expect(withUser.valid).toBe(false);
      expect(withUser.error).toContain('不支持包含用户名或密码凭据');

      const withUserPass = validateLocalModelEndpoint('http://user:password@127.0.0.1:1234/v1/chat/completions');
      expect(withUserPass.valid).toBe(false);
      expect(withUserPass.error).toContain('不支持包含用户名或密码凭据');
    });
  });

  describe('2. Request builder & Privacy boundary', () => {
    it('I. request body contains expected model and messages', () => {
      const body = buildLocalChatCompletionRequest(validConfig, dummyRequest);
      expect(body.model).toBe('qwen2.5:7b');
      expect(body.messages).toHaveLength(2);
      expect(body.messages[0]).toEqual({
        role: 'system',
        content: '你是一名新西兰学生签证材料准备助理。请客观总结事实。'
      });
      expect(body.messages[1]).toEqual({
        role: 'user',
        content: '请整理本次学习的延续性说明草稿。'
      });
    });

    it('J. does not create empty system message when systemInstruction is absent or empty', () => {
      const reqWithoutSystem: GenerationRequest = {
        ...dummyRequest,
        prompt: {
          ...dummyRequest.prompt,
          systemInstruction: undefined
        }
      };

      const body = buildLocalChatCompletionRequest(validConfig, reqWithoutSystem);
      expect(body.messages).toHaveLength(1);
      expect(body.messages[0]).toEqual({
        role: 'user',
        content: '请整理本次学习的延续性说明草稿。'
      });
    });

    it('K. systemInstruction appears before userPrompt in order', () => {
      const body = buildLocalChatCompletionRequest(validConfig, dummyRequest);
      expect(body.messages[0].role).toBe('system');
      expect(body.messages[1].role).toBe('user');
    });

    it('L. request body never leaks metadata, sensitive facts, answers or credentials', () => {
      const body = buildLocalChatCompletionRequest(validConfig, dummyRequest);
      const rawKeys = Object.keys(body);
      expect(rawKeys).toEqual(['model', 'messages']);

      const serialized = JSON.stringify(body);
      expect(serialized).not.toContain('includedFacts');
      expect(serialized).not.toContain('sensitivity');
      expect(serialized).not.toContain('nz-student-fee-paying');
      expect(serialized).not.toContain('routeId');
      expect(serialized).not.toContain('apiKey');
      expect(serialized).not.toContain('token');
      expect(serialized).not.toContain('password');
    });

    it('U. empty model is rejected as invalid_config', () => {
      const invalidModelConfig = { ...validConfig, model: '' };
      expect(() => buildLocalChatCompletionRequest(invalidModelConfig, dummyRequest)).toThrow(
        LocalGenerationError
      );
      try {
        buildLocalChatCompletionRequest(invalidModelConfig, dummyRequest);
      } catch (err) {
        expect((err as LocalGenerationError).category).toBe('invalid_config');
        expect((err as LocalGenerationError).message).toContain('模型名称 (model) 不能为空');
      }
    });

    it('V. whitespace-only model is rejected as invalid_config', () => {
      const invalidModelConfig = { ...validConfig, model: '    ' };
      expect(() => buildLocalChatCompletionRequest(invalidModelConfig, dummyRequest)).toThrow(
        LocalGenerationError
      );
      try {
        buildLocalChatCompletionRequest(invalidModelConfig, dummyRequest);
      } catch (err) {
        expect((err as LocalGenerationError).category).toBe('invalid_config');
        expect((err as LocalGenerationError).message).toContain('模型名称 (model) 不能为空');
      }
    });
  });

  describe('3. Execution & Response parsing', () => {
    it('M. parses successful compatible response to normalized text', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
        json: async () => ({
          id: 'chatcmpl-123',
          object: 'chat.completion',
          created: 1700000000,
          model: 'qwen2.5:7b',
          choices: [
            {
              index: 0,
              message: {
                role: 'assistant',
                content: '本次就读课程为 Master of IT，是对过往经历的自然延续。'
              },
              finish_reason: 'stop'
            }
          ]
        })
      });
      vi.stubGlobal('fetch', mockFetch);

      const result = await generateWithLocalModel({
        config: validConfig,
        request: dummyRequest
      });

      expect(result.text).toBe('本次就读课程为 Master of IT，是对过往经历的自然延续。');
      expect(result.model).toBe('qwen2.5:7b');

      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockFetch).toHaveBeenCalledWith(
        'http://127.0.0.1:11434/v1/chat/completions',
        expect.objectContaining({
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          redirect: 'error'
        })
      );
    });

    it('X. fetch RequestInit explicitly enforces redirect: "error" to prevent loopback bypass', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { role: 'assistant', content: 'test output' } }]
        })
      });
      vi.stubGlobal('fetch', mockFetch);

      await generateWithLocalModel({
        config: validConfig,
        request: dummyRequest
      });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          redirect: 'error'
        })
      );
    });

    it('N. non-2xx status returns http_error', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: false,
          status: 500,
          statusText: 'Internal Server Error'
        })
      );

      await expect(
        generateWithLocalModel({ config: validConfig, request: dummyRequest })
      ).rejects.toMatchObject({
        category: 'http_error',
        status: 500,
        message: expect.stringContaining('HTTP 500')
      });
    });

    it('O. invalid JSON returns invalid_response', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: async () => {
            throw new Error('Unexpected token < in JSON');
          }
        })
      );

      await expect(
        generateWithLocalModel({ config: validConfig, request: dummyRequest })
      ).rejects.toMatchObject({
        category: 'invalid_response',
        message: expect.stringContaining('非法的 JSON 响应')
      });
    });

    it('P. missing choices returns invalid_response', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: async () => ({
            id: 'chatcmpl-123',
            choices: []
          })
        })
      );

      await expect(
        generateWithLocalModel({ config: validConfig, request: dummyRequest })
      ).rejects.toMatchObject({
        category: 'invalid_response',
        message: expect.stringContaining('choices 为空')
      });
    });

    it('Q. empty content returns invalid_response', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: async () => ({
            choices: [
              {
                message: {
                  role: 'assistant',
                  content: '   \n  '
                }
              }
            ]
          })
        })
      );

      await expect(
        generateWithLocalModel({ config: validConfig, request: dummyRequest })
      ).rejects.toMatchObject({
        category: 'invalid_response',
        message: expect.stringContaining('返回了空的文本内容')
      });
    });

    it('R. fetch network rejection returns connection_failed', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockRejectedValue(new Error('Failed to fetch (ECONNREFUSED)'))
      );

      await expect(
        generateWithLocalModel({ config: validConfig, request: dummyRequest })
      ).rejects.toMatchObject({
        category: 'connection_failed',
        message: expect.stringContaining('无法连接到本地模型服务')
      });
    });

    it('S. AbortSignal abort returns aborted error', async () => {
      const controller = new AbortController();
      controller.abort();

      await expect(
        generateWithLocalModel({
          config: validConfig,
          request: dummyRequest,
          signal: controller.signal
        })
      ).rejects.toMatchObject({
        category: 'aborted',
        message: expect.stringContaining('已被取消')
      });
    });

    it('T. error message never contains sensitive prompt text', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockRejectedValue(new Error('Network offline'))
      );

      try {
        await generateWithLocalModel({
          config: validConfig,
          request: dummyRequest
        });
      } catch (err: unknown) {
        expect(err).toBeInstanceOf(LocalGenerationError);
        const errMessage = (err as Error).message;
        expect(errMessage).not.toContain(dummyRequest.prompt.userPrompt);
        expect(errMessage).not.toContain(dummyRequest.prompt.systemInstruction ?? '');
      }
    });
  });
});
