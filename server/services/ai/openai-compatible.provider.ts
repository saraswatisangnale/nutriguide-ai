import { AI_REQUEST_TIMEOUT_MS, type AIChatMessage, type AIProviderId, type AIProviderInterface } from './ai.types.ts';
import { extractJsonFromText } from './response.validator.ts';

interface ProviderOptions {
  id: AIProviderId;
  model: string;
  apiKey: string;
  baseUrl: string;
  displayName: string;
  visionSupported: boolean;
}

interface ChatCompletionResponse {
  choices?: Array<{
    message?: { content?: string | null };
    delta?: { content?: string | null };
  }>;
}

export class OpenAICompatibleProvider implements AIProviderInterface {
  readonly id: AIProviderId;
  readonly model: string;
  readonly visionSupported: boolean;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly displayName: string;
  private readonly timeoutMs: number;

  constructor(options: ProviderOptions) {
    this.id = options.id;
    this.model = options.model;
    this.apiKey = options.apiKey;
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.displayName = options.displayName;
    this.visionSupported = options.visionSupported;
    this.timeoutMs = options.id === 'groq' ? 30_000 : AI_REQUEST_TIMEOUT_MS;
  }

  private getApiKey(): string {
    if (!this.apiKey) {
      throw publicError(`${this.displayName} API key is not configured on the server.`, 503);
    }
    return this.apiKey;
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  private async request(
    payload: Record<string, unknown>,
    signal?: AbortSignal
  ): Promise<Response> {
    const timeoutSignal = AbortSignal.timeout(this.timeoutMs);
    const requestSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
    const apiKey = this.getApiKey();
    try {
      return await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(payload),
        signal: requestSignal,
      });
    } catch (err) {
      if (signal?.aborted) throw err;
      if (timeoutSignal.aborted) {
        throw publicError(`${this.displayName} did not respond within ${this.timeoutMs / 1000} seconds. Please try again.`, 504);
      }
      throw publicError(`Could not reach ${this.displayName}. Check the server network connection and try again.`, 502);
    }
  }

  private async parseResponse(response: Response): Promise<ChatCompletionResponse> {
    if (!response.ok) throw statusError(this.displayName, this.model, response.status);
    try {
      return await response.json() as ChatCompletionResponse;
    } catch {
      throw publicError(`${this.displayName} returned an invalid response. Please try again.`, 502);
    }
  }

  async testConnection(): Promise<{ ok: boolean; latencyMs: number; message: string }> {
    const started = Date.now();
    try {
      const response = await this.request({
        model: this.model,
        messages: [{ role: 'user', content: 'Respond with OK.' }],
        max_completion_tokens: 16,
      });
      if (!response.ok) throw statusError(this.displayName, this.model, response.status);
      return {
        ok: true,
        latencyMs: Date.now() - started,
        message: `Connected to ${this.displayName} (${this.model})`,
      };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        message: err instanceof Error ? err.message : `Could not connect to ${this.displayName}.`,
      };
    }
  }

  async generateText(params: {
    systemInstruction: string;
    prompt: string;
    history?: AIChatMessage[];
    signal?: AbortSignal;
  }): Promise<string> {
    const messages = [
      { role: 'system', content: params.systemInstruction },
      ...(params.history || []).map((message) => ({
        role: message.role === 'assistant' ? 'assistant' : 'user',
        content: message.content,
      })),
      { role: 'user', content: params.prompt },
    ];
    const response = await this.request({
      model: this.model,
      messages,
      max_completion_tokens: 2048,
    }, params.signal);
    const data = await this.parseResponse(response);
    const text = data.choices?.[0]?.message?.content?.trim() || '';
    if (!text) throw publicError(`${this.displayName} returned an empty response. Please try again.`, 502);
    return text;
  }

  async streamChat(params: {
    systemInstruction: string;
    messages: AIChatMessage[];
    onDelta: (text: string) => void;
    signal?: AbortSignal;
  }): Promise<string> {
    const response = await this.request({
      model: this.model,
      stream: true,
      max_completion_tokens: 2048,
      messages: [
        { role: 'system', content: params.systemInstruction },
        ...params.messages.map((message) => ({
          role: message.role === 'assistant' ? 'assistant' : 'user',
          content: message.content,
        })),
      ],
    }, params.signal);
    if (!response.ok || !response.body) {
      throw statusError(this.displayName, this.model, response.status);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullText = '';
    let streamError: Error | null = null;
    const consumeLine = (rawLine: string) => {
      const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
      if (!line.startsWith('data:')) return;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') return;
      try {
        const event = JSON.parse(payload) as ChatCompletionResponse & { error?: { message?: string } };
        if (event.error?.message) {
          streamError = publicError(`${this.displayName} could not complete the request. Please try again.`, 502);
          return;
        }
        const delta = event.choices?.[0]?.delta?.content;
        if (typeof delta === 'string' && delta) {
          fullText += delta;
          params.onDelta(delta);
        }
      } catch {
        streamError = publicError(`${this.displayName} returned an invalid stream response. Please try again.`, 502);
      }
    };

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const line of lines) consumeLine(line);
        if (streamError) throw streamError;
      }
      buffer += decoder.decode();
      if (buffer) consumeLine(buffer);
      if (streamError) throw streamError;
    } catch (err) {
      if (params.signal?.aborted) return fullText;
      if (err instanceof Error && (err as { safeToExpose?: boolean }).safeToExpose) throw err;
      throw publicError(`The ${this.displayName} response stream was interrupted. Please try again.`, 502);
    } finally {
      if (params.signal?.aborted) await reader.cancel().catch(() => undefined);
      reader.releaseLock();
    }

    if (!fullText.trim() && !params.signal?.aborted) {
      throw publicError(`${this.displayName} returned an empty response. Please try again.`, 502);
    }
    return fullText;
  }

  async generateJson<T>(params: {
    systemInstruction: string;
    prompt: string;
    jsonSchema: Record<string, unknown>;
    signal?: AbortSignal;
  }): Promise<T> {
    const response = await this.request({
      model: this.model,
      max_completion_tokens: 4096,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `${params.systemInstruction}\nReturn only a JSON object matching this schema:\n${JSON.stringify(params.jsonSchema)}`,
        },
        { role: 'user', content: params.prompt },
      ],
    }, params.signal);
    const data = await this.parseResponse(response);
    const raw = data.choices?.[0]?.message?.content?.trim() || '';
    if (!raw) throw publicError(`${this.displayName} returned an empty structured response. Please try again.`, 502);
    try {
      return JSON.parse(extractJsonFromText(raw)) as T;
    } catch {
      throw publicError(`${this.displayName} returned invalid structured data. Please try again.`, 502);
    }
  }

  async analyzeFoodImage(params: {
    systemInstruction: string;
    prompt: string;
    mimeType: string;
    base64Data: string;
    jsonSchema: Record<string, unknown>;
    signal?: AbortSignal;
  }): Promise<unknown> {
    if (!this.visionSupported) {
      throw publicError(`${this.displayName} model ${this.model} does not support food image analysis.`, 400);
    }
    const response = await this.request({
      model: this.model,
      max_completion_tokens: 2048,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `${params.systemInstruction}\nReturn only a JSON object matching this schema:\n${JSON.stringify(params.jsonSchema)}`,
        },
        {
          role: 'user',
          content: [
            { type: 'text', text: params.prompt },
            { type: 'image_url', image_url: { url: `data:${params.mimeType};base64,${params.base64Data}` } },
          ],
        },
      ],
    }, params.signal);
    const data = await this.parseResponse(response);
    const raw = data.choices?.[0]?.message?.content?.trim() || '';
    if (!raw) throw publicError(`${this.displayName} returned an empty image analysis. Please try again.`, 502);
    try {
      return JSON.parse(extractJsonFromText(raw));
    } catch {
      throw publicError(`${this.displayName} returned invalid image analysis data. Please try again.`, 502);
    }
  }
}

function publicError(message: string, status: number): Error {
  const err = new Error(message) as Error & { status: number; safeToExpose: boolean };
  err.status = status;
  err.safeToExpose = true;
  return err;
}

function statusError(displayName: string, model: string, status: number): Error {
  if (status === 401 || status === 403) {
    return publicError(`${displayName} rejected the API key. Verify the server-side API key.`, status);
  }
  if (status === 429) return publicError(`${displayName} rate limit or quota reached. Please try again shortly.`, 429);
  if (status === 404) return publicError(`Configured ${displayName} model "${model}" is unavailable. Check its model ID.`, 404);
  if (status === 400) return publicError(`${displayName} rejected this request. Check the configured model and request format.`, 400);
  return publicError(`${displayName} could not complete the request (HTTP ${status}). Please try again.`, status >= 500 ? 502 : status);
}
