import { config } from '../../config.ts';
import type { AIChatMessage, AIProviderId, AIProviderInterface, AIStatusResponse } from './ai.types.ts';
import { GeminiProvider } from './gemini.provider.ts';
import { GroqProvider } from './groq.provider.ts';
import { GrokProvider } from './grok.provider.ts';

class AIService {
  private gemini = new GeminiProvider();
  private grok = new GrokProvider();
  private groq = new GroqProvider();

  getProvider(id: AIProviderId): AIProviderInterface {
    if (id === 'groq') return this.groq;
    if (id === 'grok') return this.grok;
    return this.gemini;
  }

  private providerName(id: AIProviderId): string {
    if (id === 'groq') return 'Groq';
    if (id === 'grok') return 'xAI Grok';
    return 'Google Gemini';
  }

  getStatus(preferredProvider?: AIProviderId, fallbackEnabled?: boolean): AIStatusResponse {
    const geminiConfigured = this.gemini.isConfigured();
    const grokConfigured = this.grok.isConfigured();
    const groqConfigured = this.groq.isConfigured();
    let active: AIProviderId = preferredProvider || config.aiProvider;
    if (!this.getProvider(active).isConfigured()) {
      active = [config.aiProvider, 'groq', 'gemini', 'grok'].find((id) =>
        this.getProvider(id as AIProviderId).isConfigured()
      ) as AIProviderId || active;
    }

    return {
      activeProvider: active,
      fallbackEnabled: typeof fallbackEnabled === 'boolean' ? fallbackEnabled : config.aiFallbackEnabled,
      providers: {
        groq: {
          configured: groqConfigured,
          model: this.groq.model,
          visionSupported: false,
        },
        gemini: {
          configured: geminiConfigured,
          model: this.gemini.model,
          visionSupported: true,
        },
        grok: {
          configured: grokConfigured,
          model: this.grok.model,
          visionSupported: this.grok.visionSupported,
        },
      },
    };
  }

  private isEligibleForFallback(err: unknown): boolean {
    const status = (err as { status?: number })?.status;
    return status === 429 || status === 502 || status === 503 || status === 504;
  }

  private resolveOrder(preferred: AIProviderId, allowFallback: boolean): AIProviderInterface[] {
    const primary = this.getProvider(preferred);
    const fallbackOrder: AIProviderId[] = ['groq', 'gemini', 'grok'];
    const list = primary.isConfigured() ? [primary] : [];
    if (allowFallback) {
      for (const id of fallbackOrder) {
        const provider = this.getProvider(id);
        if (id !== preferred && provider.isConfigured()) list.push(provider);
      }
    }
    return list;
  }

  private createUnconfiguredError(preferred: AIProviderId): Error {
    const err = new Error(`The selected AI provider (${this.providerName(preferred)}) is not configured on the server.`) as Error & {
      status: number;
      safeToExpose: boolean;
    };
    err.status = 503;
    err.safeToExpose = true;
    return err;
  }

  async testProvider(id: AIProviderId) {
    return this.getProvider(id).testConnection();
  }

  async generateText(params: {
    preferred: AIProviderId;
    allowFallback: boolean;
    systemInstruction: string;
    prompt: string;
    history?: AIChatMessage[];
    signal?: AbortSignal;
  }): Promise<{ text: string; providerUsed: AIProviderId; fallbackOccurred: boolean }> {
    const providers = this.resolveOrder(params.preferred, params.allowFallback);
    if (providers.length === 0) {
      throw this.createUnconfiguredError(params.preferred);
    }

    let lastError: unknown;
    for (let i = 0; i < providers.length; i++) {
      const p = providers[i];
      try {
        const text = await p.generateText({
          systemInstruction: params.systemInstruction,
          prompt: params.prompt,
          history: params.history,
          signal: params.signal,
        });
        return { text, providerUsed: p.id, fallbackOccurred: i > 0 };
      } catch (err) {
        lastError = err;
        if (i === 0 && providers.length > 1 && this.isEligibleForFallback(err)) {
          continue;
        }
        throw err;
      }
    }
    throw lastError;
  }

  async streamChat(params: {
    preferred: AIProviderId;
    allowFallback: boolean;
    systemInstruction: string;
    messages: AIChatMessage[];
    onDelta: (text: string) => void;
    onProviderSwitch?: (next: AIProviderId) => void;
    signal?: AbortSignal;
  }): Promise<{ text: string; providerUsed: AIProviderId; fallbackOccurred: boolean }> {
    const providers = this.resolveOrder(params.preferred, params.allowFallback);
    if (providers.length === 0) {
      throw this.createUnconfiguredError(params.preferred);
    }

    let lastError: unknown;
    for (let i = 0; i < providers.length; i++) {
      const p = providers[i];
      let emittedAny = false;
      try {
        if (i > 0) params.onProviderSwitch?.(p.id);
        const text = await p.streamChat({
          systemInstruction: params.systemInstruction,
          messages: params.messages,
          signal: params.signal,
          onDelta: (delta) => {
            emittedAny = true;
            params.onDelta(delta);
          },
        });
        return { text, providerUsed: p.id, fallbackOccurred: i > 0 };
      } catch (err) {
        lastError = err;
        if (!emittedAny && i === 0 && providers.length > 1 && this.isEligibleForFallback(err)) {
          continue;
        }
        throw err;
      }
    }
    throw lastError;
  }

  async generateJson<T>(params: {
    preferred: AIProviderId;
    allowFallback: boolean;
    systemInstruction: string;
    prompt: string;
    jsonSchema: Record<string, unknown>;
    signal?: AbortSignal;
  }): Promise<{ data: T; providerUsed: AIProviderId; fallbackOccurred: boolean }> {
    const providers = this.resolveOrder(params.preferred, params.allowFallback);
    if (providers.length === 0) {
      throw this.createUnconfiguredError(params.preferred);
    }

    let lastError: unknown;
    for (let i = 0; i < providers.length; i++) {
      const p = providers[i];
      try {
        const data = await p.generateJson<T>({
          systemInstruction: params.systemInstruction,
          prompt: params.prompt,
          jsonSchema: params.jsonSchema,
          signal: params.signal,
        });
        return { data, providerUsed: p.id, fallbackOccurred: i > 0 };
      } catch (err) {
        lastError = err;
        if (i === 0 && providers.length > 1 && this.isEligibleForFallback(err)) {
          continue;
        }
        throw err;
      }
    }
    throw lastError;
  }

  async analyzeFoodImage(params: {
    preferred: AIProviderId;
    allowFallback: boolean;
    systemInstruction: string;
    prompt: string;
    mimeType: string;
    base64Data: string;
    jsonSchema: Record<string, unknown>;
    signal?: AbortSignal;
  }): Promise<{ data: unknown; providerUsed: AIProviderId; fallbackOccurred: boolean }> {
    const providers = this.resolveOrder(params.preferred, params.allowFallback)
      .filter((provider) => provider.id === 'gemini' || (provider.id === 'grok' && provider.visionSupported === true));
    if (providers.length === 0) {
      const err = new Error('Food image analysis requires a configured vision-capable AI provider.') as Error & {
        status: number;
        safeToExpose: boolean;
      };
      err.status = 503;
      err.safeToExpose = true;
      throw err;
    }

    let lastError: unknown;
    for (let i = 0; i < providers.length; i++) {
      const p = providers[i];
      try {
        const data = await p.analyzeFoodImage({
          systemInstruction: params.systemInstruction,
          prompt: params.prompt,
          mimeType: params.mimeType,
          base64Data: params.base64Data,
          jsonSchema: params.jsonSchema,
          signal: params.signal,
        });
        return { data, providerUsed: p.id, fallbackOccurred: i > 0 };
      } catch (err) {
        lastError = err;
        if (i === 0 && providers.length > 1 && this.isEligibleForFallback(err)) {
          continue;
        }
        throw err;
      }
    }
    throw lastError;
  }
}

export const aiService = new AIService();
