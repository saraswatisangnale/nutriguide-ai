import { config } from '../../config.ts';
import { OpenAICompatibleProvider } from './openai-compatible.provider.ts';

export class GrokProvider extends OpenAICompatibleProvider {
  constructor(modelOverride?: string) {
    const model = modelOverride || config.grokModel;
    super({
      id: 'grok',
      model,
      apiKey: process.env.XAI_API_KEY?.trim() || config.xaiApiKey,
      baseUrl: config.xaiBaseUrl,
      displayName: 'xAI Grok',
      visionSupported: /vision|grok-2|grok-4/i.test(model),
    });
  }
}
