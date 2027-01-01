export type AIProviderId = 'gemini' | 'grok' | 'groq';

export const AI_REQUEST_TIMEOUT_MS = 90_000;

export interface AIUserProfileContext {
  fullName?: string;
  age?: number | null;
  heightCm?: number | null;
  weightKg?: number | null;
  sex?: string;
  activityLevel?: string;
  fitnessGoal?: string;
  dietaryPreferences: string[];
  allergies: string[];
  intolerances: string[];
  foodsToAvoid?: string;
  medicalNotes?: string;
  preferredCuisines: string[];
  mealsPerDay?: number;
  dailyBudgetInr?: number;
  cookingTimeMins?: number;
  targetCalories?: number | null;
  targetProteinG?: number | null;
  targetCarbsG?: number | null;
  targetFatG?: number | null;
  targetFiberG?: number | null;
}

export interface AIChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AIStatusResponse {
  activeProvider: AIProviderId;
  fallbackEnabled: boolean;
  providers: {
    groq: {
      configured: boolean;
      model: string;
      visionSupported: boolean;
    };
    gemini: {
      configured: boolean;
      model: string;
      visionSupported: boolean;
    };
    grok: {
      configured: boolean;
      model: string;
      visionSupported: boolean;
    };
  };
}

export interface AIProviderInterface {
  id: AIProviderId;
  model: string;
  visionSupported?: boolean;
  isConfigured(): boolean;
  testConnection(): Promise<{ ok: boolean; latencyMs: number; message: string }>;
  generateText(params: {
    systemInstruction: string;
    prompt: string;
    history?: AIChatMessage[];
    signal?: AbortSignal;
  }): Promise<string>;
  streamChat(params: {
    systemInstruction: string;
    messages: AIChatMessage[];
    onDelta: (text: string) => void;
    signal?: AbortSignal;
  }): Promise<string>;
  generateJson<T>(params: {
    systemInstruction: string;
    prompt: string;
    jsonSchema: Record<string, unknown>;
    signal?: AbortSignal;
  }): Promise<T>;
  analyzeFoodImage(params: {
    systemInstruction: string;
    prompt: string;
    mimeType: string;
    base64Data: string;
    jsonSchema: Record<string, unknown>;
    signal?: AbortSignal;
  }): Promise<unknown>;
}
