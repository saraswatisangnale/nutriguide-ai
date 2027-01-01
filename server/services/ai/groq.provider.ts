import { config } from '../../config.ts';
import { OpenAICompatibleProvider } from './openai-compatible.provider.ts';

export class GroqProvider extends OpenAICompatibleProvider {
  constructor(modelOverride?: string) {
    super({
      id: 'groq',
      model: modelOverride || config.groqModel,
      apiKey: process.env.GROQ_API_KEY?.trim() || config.groqApiKey,
      baseUrl: config.groqBaseUrl,
      displayName: 'Groq',
      visionSupported: false,
    });
  }
}
