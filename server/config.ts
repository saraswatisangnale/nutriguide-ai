import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

const requestedAIProvider = process.env.AI_PROVIDER?.trim().toLowerCase();
const aiProvider = requestedAIProvider === 'groq' || requestedAIProvider === 'grok' || requestedAIProvider === 'gemini'
  ? requestedAIProvider
  : 'gemini';

// Ephemeral in-memory secret fallback when JWT_SECRET is not provided in env
const EPHEMERAL_JWT_SECRET = crypto.randomBytes(32).toString('hex');

export const config = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  databaseUrl: process.env.DATABASE_URL || './data/nutriguide.db',
  jwtSecret: process.env.JWT_SECRET?.trim() || EPHEMERAL_JWT_SECRET,
  jwtExpiresIn: '7d',
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || '',
  geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-helium',
  xaiApiKey: process.env.XAI_API_KEY?.trim() || '',
  grokModel: process.env.GROK_MODEL?.trim() || 'grok-3-mini',
  xaiBaseUrl: (process.env.XAI_BASE_URL?.trim() || 'https://api.x.ai/v1').replace(/\/+$/, ''),
  groqApiKey: process.env.GROQ_API_KEY?.trim() || '',
  groqModel: process.env.GROQ_MODEL?.trim() || 'openai/gpt-oss-20b',
  groqBaseUrl: 'https://api.groq.com/openai/v1',
  aiProvider,
  aiFallbackEnabled: process.env.AI_FALLBACK_ENABLED === 'true',
  usdaApiKey: process.env.USDA_API_KEY?.trim() || '',
  frontendUrl: process.env.FRONTEND_URL?.trim() || 'http://localhost:3000',
};
