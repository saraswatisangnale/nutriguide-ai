import { GoogleGenAI } from '@google/genai';
import { config } from '../../config.ts';
import { AI_REQUEST_TIMEOUT_MS, type AIChatMessage, type AIProviderInterface } from './ai.types.ts';
import { extractJsonFromText } from './response.validator.ts';

export class GeminiProvider implements AIProviderInterface {
  id = 'gemini' as const;
  model: string;
  private client: GoogleGenAI | null = null;

  constructor(modelOverride?: string) {
    this.model = modelOverride || config.geminiModel || 'gemini-helium';
  }

  private getClient(): GoogleGenAI {
    const apiKey = process.env.GEMINI_API_KEY?.trim() || config.geminiApiKey;
    if (!apiKey) {
      throw publicGeminiError('Google Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.', 503);
    }
    if (!this.client) {
      this.client = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
    }
    return this.client;
  }

  isConfigured(): boolean {
    return Boolean(process.env.GEMINI_API_KEY?.trim() || config.geminiApiKey);
  }

  async testConnection(): Promise<{ ok: boolean; latencyMs: number; message: string }> {
    const started = Date.now();
    try {
      const ai = this.getClient();
      const interaction = await ai.interactions.create({
        model: this.model,
        input: 'Respond with OK.',
        generation_config: { thinking_level: 'low' },
        store: false,
      }, { timeout_ms: AI_REQUEST_TIMEOUT_MS });
      const text = interaction.output_text?.trim() || '';
      return {
        ok: true,
        latencyMs: Date.now() - started,
        message: text ? `Connected to Gemini (${this.model})` : `Connected to Gemini (${this.model})`,
      };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        message: formatGeminiError(err),
      };
    }
  }

  async generateText(params: {
    systemInstruction: string;
    prompt: string;
    history?: AIChatMessage[];
    signal?: AbortSignal;
  }): Promise<string> {
    const ai = this.getClient();
    const inputBlocks =
      params.history && params.history.length > 0
        ? [
            ...params.history.map((m) => ({
              type: (m.role === 'user' ? 'user_input' : 'model_output') as 'user_input' | 'model_output',
              content: [{ type: 'text' as const, text: m.content }],
            })),
            { type: 'user_input' as const, content: [{ type: 'text' as const, text: params.prompt }] },
          ]
        : params.prompt;

    try {
      const interaction = await ai.interactions.create({
        model: this.model,
        input: inputBlocks,
        system_instruction: params.systemInstruction,
        store: false,
      }, { timeout_ms: AI_REQUEST_TIMEOUT_MS, signal: params.signal });
      const text = interaction.output_text?.trim() || '';
      if (!text) throw publicGeminiError('Gemini returned an empty response. Please try again.', 502);
      return text;
    } catch (err) {
      throw mapGeminiError(err);
    }
  }

  async streamChat(params: {
    systemInstruction: string;
    messages: AIChatMessage[];
    onDelta: (text: string) => void;
    signal?: AbortSignal;
  }): Promise<string> {
    const ai = this.getClient();
    const inputBlocks =
      params.messages.length === 1
        ? params.messages[0].content
        : params.messages.map((m) => ({
            type: (m.role === 'user' ? 'user_input' : 'model_output') as 'user_input' | 'model_output',
            content: [{ type: 'text' as const, text: m.content }],
          }));

    let fullText = '';
    try {
      const stream = await ai.interactions.create({
        model: this.model,
        input: inputBlocks,
        system_instruction: params.systemInstruction,
        stream: true,
        store: false,
      }, {
        timeout_ms: AI_REQUEST_TIMEOUT_MS,
        signal: params.signal,
      });

      for await (const event of stream) {
        if (params.signal?.aborted) break;
        if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
          fullText += event.delta.text;
          params.onDelta(event.delta.text);
        }
      }
      if (params.signal?.aborted) return fullText;
      if (!fullText.trim()) throw publicGeminiError('Gemini returned an empty response. Please try again.', 502);
      return fullText;
    } catch (err) {
      if (params.signal?.aborted) return fullText;
      throw mapGeminiError(err);
    }
  }

  async generateJson<T>(params: {
    systemInstruction: string;
    prompt: string;
    jsonSchema: Record<string, unknown>;
    signal?: AbortSignal;
  }): Promise<T> {
    const ai = this.getClient();
    try {
      const interaction = await ai.interactions.create({
        model: this.model,
        input: params.prompt,
        system_instruction: params.systemInstruction,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: params.jsonSchema,
        },
      }, { timeout_ms: AI_REQUEST_TIMEOUT_MS, signal: params.signal });
      const raw = interaction.output_text?.trim() || '';
      if (!raw) throw publicGeminiError('Gemini returned an empty structured response. Please try again.', 502);
      return JSON.parse(extractJsonFromText(raw)) as T;
    } catch (err) {
      throw mapGeminiError(err);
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
    const ai = this.getClient();
    try {
      const interaction = await ai.interactions.create({
        model: this.model,
        system_instruction: params.systemInstruction,
        store: false,
        input: [
          {
            type: 'image',
            mime_type: params.mimeType as 'image/jpeg' | 'image/png' | 'image/webp' | 'image/heic' | 'image/heif',
            data: params.base64Data,
          },
          {
            type: 'text',
            text: params.prompt,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: params.jsonSchema,
        },
      }, { timeout_ms: AI_REQUEST_TIMEOUT_MS, signal: params.signal });
      const raw = interaction.output_text?.trim() || '';
      if (!raw) throw publicGeminiError('Gemini returned an empty structured response. Please try again.', 502);
      return JSON.parse(extractJsonFromText(raw));
    } catch (err) {
      throw mapGeminiError(err);
    }
  }
}

function getHttpStatus(err: unknown): number {
  const anyErr = err as { status?: number; code?: number };
  if (typeof anyErr?.status === 'number' && anyErr.status >= 400 && anyErr.status < 600) {
    return anyErr.status;
  }
  const msg = String((err as Error)?.message || '');
  if (/timeout|timed out|deadline/i.test(msg)) return 504;
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) return 429;
  if (/401|UNAUTHENTICATED/i.test(msg)) return 401;
  if (/403|PERMISSION_DENIED/i.test(msg)) return 403;
  if (/400|API_KEY_INVALID/i.test(msg)) return 400;
  if (/404|NOT_FOUND/i.test(msg)) return 404;
  return 502;
}

function formatGeminiError(err: unknown): string {
  const msg = String((err as Error)?.message || err || '');
  if (/timeout|timed out|deadline|abort/i.test(msg)) {
    return 'Gemini did not respond before the 90-second request limit. Please try again.';
  }
  if (/API_KEY_INVALID|invalid.*api.*key/i.test(msg)) {
    return 'Gemini API key appears invalid. Please verify GEMINI_API_KEY in Settings > Secrets.';
  }
  if (/UNAUTHENTICATED|401|PERMISSION_DENIED|403/i.test(msg)) {
    return 'Gemini API access was denied. Please check your key permissions in Settings > Secrets.';
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(msg)) {
    return 'Gemini API rate limit or quota was reached. Please wait a moment or check your API plan.';
  }
  if (/NOT_FOUND|404/i.test(msg)) {
    return 'The configured Gemini model could not be found. Check GEMINI_MODEL on the server.';
  }
  if (/JSON/i.test(msg)) {
    return 'The AI returned an incomplete structured response. Please try again.';
  }
  if (/fetch failed|network|ECONN|ENOTFOUND|socket/i.test(msg)) {
    return 'Could not reach the Gemini API. Check the server network connection and try again.';
  }
  return 'Could not complete the Gemini AI request. Please try again shortly.';
}

function publicGeminiError(message: string, status: number): Error {
  const err = new Error(message) as Error & { status: number; safeToExpose: boolean };
  err.status = status;
  err.safeToExpose = true;
  return err;
}

function mapGeminiError(err: unknown): Error {
  if ((err as { safeToExpose?: boolean })?.safeToExpose && err instanceof Error) return err;
  return publicGeminiError(formatGeminiError(err), getHttpStatus(err));
}
