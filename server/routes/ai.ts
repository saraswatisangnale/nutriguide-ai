import crypto from 'crypto';
import { Router, type Response } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database.ts';
import { rateLimit, requireAuth, type AuthedRequest } from '../middleware/auth.ts';
import { aiService } from '../services/ai/ai.service.ts';
import { AI_REQUEST_TIMEOUT_MS, type AIChatMessage, type AIProviderId } from '../services/ai/ai.types.ts';
import { buildProfileContextBlock, NUTRIGUIDE_SYSTEM_PROMPT } from '../services/ai/nutrition.prompts.ts';
import {
  FoodScanAnalysisSchema,
  GeneratedMealPlanSchema,
  GeneratedRecipeSchema,
  validateDietarySafety,
} from '../services/ai/response.validator.ts';
import { buildAIProfileContext, getUserSettings } from '../services/userContext.ts';

const router = Router();
router.use(requireAuth);

function providerLabel(provider: AIProviderId): string {
  if (provider === 'groq') return 'Groq';
  return provider === 'grok' ? 'xAI Grok' : 'Google Gemini';
}

function requestSignal(res: Response): AbortSignal {
  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });
  return controller.signal;
}

// AI Provider Status
router.get('/status', (req: AuthedRequest, res) => {
  const settings = getUserSettings(req.user!.id);
  res.json(aiService.getStatus(settings.aiProvider, settings.aiFallbackEnabled));
});

// Test AI connection explicitly
router.post('/test', rateLimit(60_000, 10), async (req: AuthedRequest, res) => {
  const settings = getUserSettings(req.user!.id);
  const provider = (['groq', 'grok', 'gemini'].includes(req.body?.provider) ? req.body.provider : settings.aiProvider) as AIProviderId;
  const result = await aiService.testProvider(provider);
  res.json({ provider, ...result });
});

// --- Chat Sessions CRUD ---
router.get('/sessions', (req: AuthedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(`
      SELECT id, title, provider, created_at as createdAt, updated_at as updatedAt
      FROM chat_sessions WHERE user_id = ? ORDER BY updated_at DESC
    `)
    .all(req.user!.id);
  res.json({ sessions: rows });
});

router.post('/sessions', (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const settings = getUserSettings(userId);
  const id = crypto.randomUUID();
  const title = String(req.body?.title || 'New Conversation').slice(0, 80);
  const db = getDb();
  db.prepare('INSERT INTO chat_sessions (id, user_id, title, provider) VALUES (?, ?, ?, ?)').run(
    id, userId, title, settings.aiProvider
  );
  res.status(201).json({ session: { id, title, provider: settings.aiProvider, messages: [] } });
});

router.get('/sessions/:id/messages', (req: AuthedRequest, res) => {
  const db = getDb();
  const session = db
    .prepare('SELECT id, title, provider FROM chat_sessions WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.user!.id);
  if (!session) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  const messages = db
    .prepare(`
      SELECT id, role, content, provider, created_at as createdAt
      FROM chat_messages WHERE session_id = ? AND user_id = ?
      ORDER BY created_at ASC
    `)
    .all(req.params.id, req.user!.id);
  res.json({ session, messages });
});

router.patch('/sessions/:id', (req: AuthedRequest, res) => {
  const title = String(req.body?.title || '').trim().slice(0, 80);
  if (!title) {
    res.status(400).json({ error: 'Title cannot be empty.' });
    return;
  }
  const db = getDb();
  const info = db
    .prepare("UPDATE chat_sessions SET title = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?")
    .run(title, req.params.id, req.user!.id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  res.json({ ok: true });
});

router.delete('/sessions/:id', (req: AuthedRequest, res) => {
  const db = getDb();
  db.prepare('DELETE FROM chat_sessions WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
  res.json({ ok: true });
});

// --- Streaming Chat (SSE) ---
router.post('/chat', rateLimit(60_000, 25), async (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const schema = z.object({
    sessionId: z.string().min(1),
    message: z.string().trim().min(1).max(4000),
    includeProfile: z.boolean().default(true),
  });

  let body;
  try {
    body = schema.parse(req.body);
  } catch {
    res.status(400).json({ error: 'Please enter a valid message.' });
    return;
  }

  const db = getDb();
  const session = db
    .prepare('SELECT id, title FROM chat_sessions WHERE id = ? AND user_id = ?')
    .get(body.sessionId, userId) as { id: string; title: string } | undefined;

  if (!session) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }

  const settings = getUserSettings(userId);
  const status = aiService.getStatus(settings.aiProvider, settings.aiFallbackEnabled);
  const preferred = status.activeProvider;

  // Persist user message immediately
  const userMsgId = crypto.randomUUID();
  db.prepare('INSERT INTO chat_messages (id, session_id, user_id, role, content) VALUES (?, ?, ?, ?, ?)').run(
    userMsgId, session.id, userId, 'user', body.message
  );

  // Auto-title first message
  if (session.title === 'New Conversation') {
    const cleanTitle = body.message.replace(/\s+/g, ' ').slice(0, 46);
    db.prepare("UPDATE chat_sessions SET title = ?, updated_at = datetime('now') WHERE id = ?").run(
      cleanTitle, session.id
    );
  } else {
    db.prepare("UPDATE chat_sessions SET updated_at = datetime('now') WHERE id = ?").run(session.id);
  }

  const priorRows = db
    .prepare('SELECT role, content FROM chat_messages WHERE session_id = ? AND user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 12')
    .all(session.id, userId) as Array<{ role: 'user' | 'assistant'; content: string }>;

  const recentRows = priorRows.reverse();
  let historyChars = 0;
  const history: AIChatMessage[] = [];
  for (let i = recentRows.length - 1; i >= 0; i--) {
    const row = recentRows[i];
    if (historyChars + row.content.length > 12_000) break;
    history.unshift({ role: row.role, content: row.content });
    historyChars += row.content.length;
  }

  const profileCtx = body.includeProfile ? buildAIProfileContext(userId) : null;
  const systemInstruction = `${NUTRIGUIDE_SYSTEM_PROMPT}\n\nUser Profile Context:\n${buildProfileContextBlock(profileCtx)}\n\nFormat responses cleanly in Markdown using concise headings, bullet points, or compact tables where helpful.`;

  // Set up SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const abortController = new AbortController();
  const requestStartedAt = Date.now();
  let firstTokenAt: number | null = null;
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    abortController.abort();
  }, AI_REQUEST_TIMEOUT_MS);
  res.on('close', () => {
    if (!res.writableEnded) abortController.abort();
  });

  const writeEvent = (event: string, data: unknown) => {
    if (!res.destroyed && !res.writableEnded) {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    }
  };

  try {
    writeEvent('status', { message: `Connecting to ${providerLabel(preferred)}...` });
    const result = await aiService.streamChat({
      preferred,
      allowFallback: settings.aiFallbackEnabled && settings.aiDataConsent,
      systemInstruction,
      messages: history,
      signal: abortController.signal,
      onProviderSwitch: (nextProvider) => {
        writeEvent('notice', { message: `Using ${providerLabel(nextProvider)} after temporary provider unavailability.` });
      },
      onDelta: (delta) => {
        firstTokenAt ??= Date.now();
        writeEvent('delta', { text: delta });
      },
    });

    if (timedOut) {
      writeEvent('error', { error: 'AI response timed out. Please try again.' });
      return;
    }
    if (abortController.signal.aborted) return;
    if (!result.text.trim()) {
      writeEvent('error', { error: 'The AI provider returned an empty response. Please try again.' });
      return;
    }

    const assistantMsgId = crypto.randomUUID();
    db.prepare('INSERT INTO chat_messages (id, session_id, user_id, role, content, provider) VALUES (?, ?, ?, ?, ?, ?)').run(
      assistantMsgId, session.id, userId, 'assistant', result.text, result.providerUsed
    );

    writeEvent('done', {
      messageId: assistantMsgId,
      provider: result.providerUsed,
      fallbackOccurred: result.fallbackOccurred,
      performance: {
        timeToFirstTokenMs: firstTokenAt === null ? null : firstTokenAt - requestStartedAt,
        totalResponseTimeMs: Date.now() - requestStartedAt,
      },
    });
  } catch (err) {
    if (timedOut) {
      writeEvent('error', { error: 'AI response timed out. Please try again.' });
    } else if (!abortController.signal.aborted) {
      const msg = err instanceof Error ? err.message : 'Unable to generate a response right now.';
      writeEvent('error', { error: msg });
    }
  } finally {
    clearTimeout(timeout);
    if (!res.destroyed && !res.writableEnded) res.end();
  }
});

// --- AI Personalized Diet Plan Generator ---
router.post('/generate-meal-plan', rateLimit(60_000, 8), async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const schema = z.object({
      planType: z.enum(['1-day', '7-day', 'budget', 'high-protein', 'vegetarian', 'indian-balanced', 'custom']).default('1-day'),
      dailyBudgetInr: z.number().min(40).max(5000).optional(),
      customNotes: z.string().max(400).optional(),
      dietOverride: z.string().max(80).optional(),
    });
    const body = schema.parse(req.body);

    const profileCtx = buildAIProfileContext(userId);
    const settings = getUserSettings(userId);
    const effectiveBudget = body.dailyBudgetInr ?? profileCtx.dailyBudgetInr ?? 200;
    const daysCount = body.planType === '7-day' ? 7 : 1;

    const jsonSchema = {
      type: 'object',
      properties: {
        title: { type: 'string' },
        dietarySummary: { type: 'string' },
        budgetFeasibilityNote: { type: 'string' },
        totalEstimatedCostInr: { type: 'number' },
        meals: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              dayNumber: { type: 'integer' },
              mealCategory: { type: 'string', enum: ['breakfast', 'mid_morning', 'lunch', 'evening_snack', 'dinner'] },
              mealName: { type: 'string' },
              foodItems: { type: 'array', items: { type: 'string' } },
              portionSize: { type: 'string' },
              calories: { type: 'number' },
              protein: { type: 'number' },
              carbs: { type: 'number' },
              fat: { type: 'number' },
              fiber: { type: 'number' },
              estimatedCostInr: { type: 'number' },
              instructions: { type: 'string' },
              alternatives: { type: 'array', items: { type: 'string' } },
            },
            required: ['dayNumber', 'mealCategory', 'mealName', 'foodItems', 'portionSize', 'calories', 'protein', 'carbs', 'fat', 'fiber', 'estimatedCostInr', 'instructions', 'alternatives'],
          },
        },
      },
      required: ['title', 'dietarySummary', 'totalEstimatedCostInr', 'meals'],
    };

    const prompt = `Generate a practical, culturally authentic ${daysCount}-day meal plan (${body.planType.replace(/-/g, ' ')}) tailored to this user profile:
${buildProfileContextBlock(profileCtx)}

Daily food budget target: ₹${effectiveBudget} INR per day.
${body.dietOverride ? `Diet focus: ${body.dietOverride}` : ''}
${body.customNotes ? `Additional preferences: ${body.customNotes}` : ''}

Include 5 meal slots per day (breakfast, mid_morning, lunch, evening_snack, dinner).
Estimate realistic Indian grocery/home-cooked meal costs in INR.
If ₹${effectiveBudget}/day cannot reasonably meet the nutrition targets, honestly explain the limitation inside "budgetFeasibilityNote" instead of fabricating unrealistically low prices.
Strictly exclude all declared allergies and honor dietary preferences.`;

    const generationStartedAt = Date.now();
    const { data, providerUsed, fallbackOccurred } = await aiService.generateJson<unknown>({
      preferred: settings.aiProvider,
      allowFallback: settings.aiFallbackEnabled && settings.aiDataConsent,
      systemInstruction: NUTRIGUIDE_SYSTEM_PROMPT,
      prompt,
      jsonSchema,
      signal: requestSignal(res),
    });

    const parsed = GeneratedMealPlanSchema.parse(data);

    // Validate generated meals against dietary preferences & allergies
    const conflicts: string[] = [];
    for (const m of parsed.meals) {
      const checkText = `${m.mealName} ${m.foodItems.join(' ')}`;
      const check = validateDietarySafety(checkText, profileCtx.dietaryPreferences, profileCtx.allergies);
      if (!check.safe) {
        conflicts.push(`${m.mealName}: ${check.conflicts.join(' ')}`);
      }
    }

    // Persist plan in SQLite
    const db = getDb();
    const planId = crypto.randomUUID();
    db.prepare(`
      INSERT INTO meal_plans (
        id, user_id, title, plan_type, target_calories, daily_budget_inr,
        total_estimated_cost_inr, dietary_summary, notes, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run(
      planId,
      userId,
      parsed.title,
      body.planType,
      profileCtx.targetCalories || 2000,
      effectiveBudget,
      parsed.totalEstimatedCostInr,
      parsed.dietarySummary,
      parsed.budgetFeasibilityNote || ''
    );

    const insItem = db.prepare(`
      INSERT INTO meal_plan_items (
        id, meal_plan_id, user_id, day_number, meal_category, meal_name,
        food_items_json, portion_size, calories, protein, carbs, fat, fiber,
        estimated_cost_inr, instructions, alternatives_json, is_consumed
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    `);

    const savedItems = parsed.meals.map((m) => {
      const itemId = crypto.randomUUID();
      insItem.run(
        itemId, planId, userId, m.dayNumber, m.mealCategory, m.mealName,
        JSON.stringify(m.foodItems), m.portionSize, Math.round(m.calories),
        Math.round(m.protein * 10) / 10, Math.round(m.carbs * 10) / 10,
        Math.round(m.fat * 10) / 10, Math.round(m.fiber * 10) / 10,
        Math.round(m.estimatedCostInr), m.instructions, JSON.stringify(m.alternatives)
      );
      return { id: itemId, ...m, isConsumed: false };
    });

    res.status(201).json({
      mealPlan: {
        id: planId,
        title: parsed.title,
        planType: body.planType,
        targetCalories: profileCtx.targetCalories || 2000,
        dailyBudgetInr: effectiveBudget,
        totalEstimatedCostInr: parsed.totalEstimatedCostInr,
        dietarySummary: parsed.dietarySummary,
        notes: parsed.budgetFeasibilityNote || '',
        isActive: true,
        items: savedItems,
      },
      safetyWarnings: conflicts,
      providerUsed,
      fallbackOccurred,
      performance: { totalResponseTimeMs: Date.now() - generationStartedAt },
    });
  } catch (err) {
    next(err);
  }
});

// --- Regenerate Single Meal ---
router.post('/regenerate-meal', rateLimit(60_000, 12), async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const schema = z.object({
      mealItemId: z.string().min(1),
      preferenceNote: z.string().max(240).optional(),
    });
    const { mealItemId, preferenceNote } = schema.parse(req.body);
    const db = getDb();
    const existing = db
      .prepare('SELECT * FROM meal_plan_items WHERE id = ? AND user_id = ?')
      .get(mealItemId, userId) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Meal item not found.' });
      return;
    }

    const profileCtx = buildAIProfileContext(userId);
    const settings = getUserSettings(userId);
    const prompt = `Suggest ONE replacement meal for "${existing.meal_category}" (different from "${existing.meal_name}") matching roughly ${existing.calories} kcal and ₹${existing.estimated_cost_inr} cost.
User profile:
${buildProfileContextBlock(profileCtx)}
${preferenceNote ? `User request: ${preferenceNote}` : ''}`;

    const schemaJson = {
      type: 'object',
      properties: {
        mealName: { type: 'string' },
        foodItems: { type: 'array', items: { type: 'string' } },
        portionSize: { type: 'string' },
        calories: { type: 'number' },
        protein: { type: 'number' },
        carbs: { type: 'number' },
        fat: { type: 'number' },
        fiber: { type: 'number' },
        estimatedCostInr: { type: 'number' },
        instructions: { type: 'string' },
        alternatives: { type: 'array', items: { type: 'string' } },
      },
      required: ['mealName', 'foodItems', 'portionSize', 'calories', 'protein', 'carbs', 'fat', 'fiber', 'estimatedCostInr', 'instructions', 'alternatives'],
    };

    const { data, providerUsed } = await aiService.generateJson<Record<string, unknown>>({
      preferred: settings.aiProvider,
      allowFallback: settings.aiFallbackEnabled && settings.aiDataConsent,
      systemInstruction: NUTRIGUIDE_SYSTEM_PROMPT,
      prompt,
      jsonSchema: schemaJson,
      signal: requestSignal(res),
    });

    db.prepare(`
      UPDATE meal_plan_items SET
        meal_name = ?, food_items_json = ?, portion_size = ?, calories = ?,
        protein = ?, carbs = ?, fat = ?, fiber = ?, estimated_cost_inr = ?,
        instructions = ?, alternatives_json = ?, is_consumed = 0
      WHERE id = ? AND user_id = ?
    `).run(
      String(data.mealName || existing.meal_name),
      JSON.stringify(data.foodItems || []),
      String(data.portionSize || ''),
      Math.round(Number(data.calories || 0)),
      Math.round(Number(data.protein || 0) * 10) / 10,
      Math.round(Number(data.carbs || 0) * 10) / 10,
      Math.round(Number(data.fat || 0) * 10) / 10,
      Math.round(Number(data.fiber || 0) * 10) / 10,
      Math.round(Number(data.estimatedCostInr || 0)),
      String(data.instructions || ''),
      JSON.stringify(data.alternatives || []),
      mealItemId,
      userId
    );

    res.json({ updated: { id: mealItemId, ...data, mealCategory: existing.meal_category, dayNumber: existing.day_number, isConsumed: false }, providerUsed });
  } catch (err) {
    next(err);
  }
});

// --- AI Food Image Recognition ---
router.post('/analyze-food', rateLimit(60_000, 12), async (req: AuthedRequest, res, next) => {
  try {
    const schema = z.object({
      imageDataUrl: z.string().min(50).max(8_000_000),
      note: z.string().max(300).optional(),
    });
    const { imageDataUrl, note } = schema.parse(req.body);

    const match = imageDataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp|heic|heif));base64,(.+)$/i);
    if (!match) {
      res.status(400).json({ error: 'Unsupported image format. Please upload a JPEG, PNG, or WebP photograph.' });
      return;
    }

    const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
    const base64Data = match[2];

    const settings = getUserSettings(req.user!.id);
    const jsonSchema = {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              possibleIngredients: { type: 'array', items: { type: 'string' } },
              estimatedPortion: { type: 'string' },
              calories: { type: 'number' },
              protein: { type: 'number' },
              carbs: { type: 'number' },
              fat: { type: 'number' },
              fiber: { type: 'number' },
              confidence: { type: 'string', enum: ['low', 'medium', 'high'] },
            },
            required: ['name', 'possibleIngredients', 'estimatedPortion', 'calories', 'protein', 'carbs', 'fat', 'fiber', 'confidence'],
          },
        },
        observations: { type: 'array', items: { type: 'string' } },
        suggestedAlternatives: { type: 'array', items: { type: 'string' } },
        limitations: { type: 'array', items: { type: 'string' } },
      },
      required: ['items', 'observations', 'suggestedAlternatives', 'limitations'],
    };

    const prompt = `Analyze this food photograph carefully. Identify visible food items, estimate typical portion sizes and approximate macronutrients (calories, protein, carbs, fat, fiber).
Explicitly include honest estimation limitations (for example, hidden oils, spices, sugar, or allergens cannot be verified visually).
${note ? `User hint: ${note}` : ''}`;

    const generationStartedAt = Date.now();
    const { data, providerUsed, fallbackOccurred } = await aiService.analyzeFoodImage({
      preferred: 'gemini',
      allowFallback: settings.aiFallbackEnabled && settings.aiDataConsent,
      systemInstruction: NUTRIGUIDE_SYSTEM_PROMPT,
      prompt,
      mimeType,
      base64Data,
      jsonSchema,
      signal: requestSignal(res),
    });

    const parsed = FoodScanAnalysisSchema.parse(data);
    res.json({
      analysis: parsed,
      providerUsed,
      fallbackOccurred,
      performance: { totalResponseTimeMs: Date.now() - generationStartedAt },
    });
  } catch (err) {
    next(err);
  }
});

// --- AI Recipe Generator ---
router.post('/generate-recipe', rateLimit(60_000, 12), async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const schema = z.object({
      ingredients: z.string().trim().min(2).max(500),
      cuisine: z.string().max(80).default('Indian'),
      dietaryPreference: z.string().max(120).optional(),
      maxTimeMins: z.number().int().min(5).max(180).default(30),
      budgetInr: z.number().min(20).max(2000).default(100),
      servings: z.number().int().min(1).max(12).default(2),
      nutritionFocus: z.string().max(120).optional(),
    });
    const body = schema.parse(req.body);
    const profileCtx = buildAIProfileContext(userId);
    const settings = getUserSettings(userId);

    const jsonSchema = {
      type: 'object',
      properties: {
        name: { type: 'string' },
        description: { type: 'string' },
        cuisine: { type: 'string' },
        servings: { type: 'integer' },
        prepTimeMins: { type: 'integer' },
        cookTimeMins: { type: 'integer' },
        ingredients: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              quantity: { type: 'string' },
              category: { type: 'string' },
              estimatedPriceInr: { type: 'number' },
            },
            required: ['name', 'quantity', 'category'],
          },
        },
        instructions: { type: 'array', items: { type: 'string' } },
        substitutions: { type: 'array', items: { type: 'string' } },
        caloriesPerServing: { type: 'number' },
        proteinG: { type: 'number' },
        carbsG: { type: 'number' },
        fatG: { type: 'number' },
        fiberG: { type: 'number' },
        estimatedCostInr: { type: 'number' },
      },
      required: ['name', 'description', 'cuisine', 'servings', 'prepTimeMins', 'cookTimeMins', 'ingredients', 'instructions', 'substitutions', 'caloriesPerServing', 'proteinG', 'carbsG', 'fatG', 'fiberG', 'estimatedCostInr'],
    };

    const prompt = `Create a practical, delicious, affordable ${body.cuisine} recipe using these available ingredients: ${body.ingredients}.
Target servings: ${body.servings}
Max total cooking time: ${body.maxTimeMins} minutes
Estimated budget for the full dish: ₹${body.budgetInr} INR
${body.dietaryPreference ? `Dietary style: ${body.dietaryPreference}` : ''}
${body.nutritionFocus ? `Nutrition focus: ${body.nutritionFocus}` : ''}
User profile constraints:
${buildProfileContextBlock(profileCtx)}
Do NOT include expired or unsafe ingredients.`;

    const generationStartedAt = Date.now();
    const { data, providerUsed } = await aiService.generateJson<unknown>({
      preferred: settings.aiProvider,
      allowFallback: settings.aiFallbackEnabled && settings.aiDataConsent,
      systemInstruction: NUTRIGUIDE_SYSTEM_PROMPT,
      prompt,
      jsonSchema,
      signal: requestSignal(res),
    });

    const parsed = GeneratedRecipeSchema.parse(data);
    const id = crypto.randomUUID();
    const db = getDb();
    db.prepare(`
      INSERT INTO recipes (
        id, user_id, name, description, cuisine, servings, prep_time_mins, cook_time_mins,
        ingredients_json, instructions_json, substitutions_json, calories_per_serving,
        protein_g, carbs_g, fat_g, fiber_g, estimated_cost_inr, is_saved, source
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `).run(
      id, userId, parsed.name, parsed.description, parsed.cuisine, parsed.servings,
      parsed.prepTimeMins, parsed.cookTimeMins,
      JSON.stringify(parsed.ingredients), JSON.stringify(parsed.instructions), JSON.stringify(parsed.substitutions),
      Math.round(parsed.caloriesPerServing), Math.round(parsed.proteinG * 10) / 10,
      Math.round(parsed.carbsG * 10) / 10, Math.round(parsed.fatG * 10) / 10,
      Math.round(parsed.fiberG * 10) / 10, Math.round(parsed.estimatedCostInr),
      `AI Estimate (${providerLabel(providerUsed)})`
    );

    res.status(201).json({
      recipe: { id, ...parsed, isSaved: false, source: `AI Estimate (${providerLabel(providerUsed)})` },
      providerUsed,
      performance: { totalResponseTimeMs: Date.now() - generationStartedAt },
    });
  } catch (err) {
    next(err);
  }
});

// --- AI Food Comparison Explanation ---
router.post('/compare-explain', rateLimit(60_000, 15), async (req: AuthedRequest, res, next) => {
  try {
    const schema = z.object({
      foods: z.array(
        z.object({
          name: z.string(),
          calories: z.number(),
          protein: z.number(),
          carbs: z.number(),
          fat: z.number(),
          fiber: z.number(),
          estimatedCostInr: z.number(),
        })
      ).min(2).max(4),
      basis: z.string().default('per 100g'),
    });
    const { foods, basis } = schema.parse(req.body);
    const settings = getUserSettings(req.user!.id);
    const profileCtx = buildAIProfileContext(req.user!.id);

    const prompt = `Compare these foods (${basis}) objectively, highlighting practical nutritional trade-offs, cost-effectiveness in India (₹), and when each fits well. Do NOT label any food as universally "good" or "bad":
${JSON.stringify(foods, null, 2)}

User context:
${buildProfileContextBlock(profileCtx)}`;

    const { text, providerUsed } = await aiService.generateText({
      preferred: settings.aiProvider,
      allowFallback: settings.aiFallbackEnabled && settings.aiDataConsent,
      systemInstruction: NUTRIGUIDE_SYSTEM_PROMPT,
      prompt,
      signal: requestSignal(res),
    });
    res.json({ explanation: text, providerUsed });
  } catch (err) {
    next(err);
  }
});

// --- AI Nutrition Insights ---
router.post('/generate-insights', rateLimit(60_000, 10), async (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const db = getDb();
    const recent = db
      .prepare(`
        SELECT log_date as date, ROUND(SUM(calories)) as calories,
          ROUND(SUM(protein), 1) as protein, ROUND(SUM(carbs), 1) as carbs,
          ROUND(SUM(fat), 1) as fat, ROUND(SUM(fiber), 1) as fiber,
          ROUND(SUM(estimated_cost_inr)) as costInr
        FROM food_logs WHERE user_id = ?
        GROUP BY log_date ORDER BY log_date DESC LIMIT 14
      `)
      .all(userId) as Array<Record<string, unknown>>;

    if (recent.length < 2) {
      res.status(400).json({
        error: 'Please log meals on at least 2 days before requesting AI nutrition insights so recommendations are based on real data.',
      });
      return;
    }

    const profileCtx = buildAIProfileContext(userId);
    const settings = getUserSettings(userId);
    const prompt = `Analyze this user's actual recorded daily nutrition logs (do NOT fabricate numbers or trends not present here):
${JSON.stringify(recent, null, 2)}

User profile & targets:
${buildProfileContextBlock(profileCtx)}

Provide a concise, encouraging, practical summary in Markdown with:
1. Key observed patterns (protein, fiber, energy, budget)
2. 3 specific realistic Indian food adjustments
3. Clear note on what additional tracking would help`;

    const { text, providerUsed } = await aiService.generateText({
      preferred: settings.aiProvider,
      allowFallback: settings.aiFallbackEnabled && settings.aiDataConsent,
      systemInstruction: NUTRIGUIDE_SYSTEM_PROMPT,
      prompt,
      signal: requestSignal(res),
    });

    db.prepare(`
      INSERT INTO nutrition_insights (id, user_id, scope, title, body, category)
      VALUES (?, ?, 'weekly', 'AI Nutrition Summary', ?, 'summary')
    `).run(crypto.randomUUID(), userId, text);

    res.json({ summary: text, providerUsed });
  } catch (err) {
    next(err);
  }
});

export default router;
