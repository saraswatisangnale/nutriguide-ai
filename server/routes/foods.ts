import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config.ts';
import { getDb } from '../db/database.ts';
import { requireAuth, type AuthedRequest } from '../middleware/auth.ts';
import { safeJsonArray } from '../services/userContext.ts';

const router = Router();
router.use(requireAuth);

const foodSearchCache = new Map<string, { expiresAt: number; foods: Record<string, unknown>[] }>();
const FOOD_SEARCH_CACHE_TTL_MS = 3 * 60_000;

// Search curated Indian food database (+ optional USDA FoodData Central if configured)
router.get('/search', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const limit = Math.min(40, Math.max(5, Number(req.query.limit || 25)));
    const includeUsda = req.query.includeUsda === 'true';
    const cacheKey = `${q.toLocaleLowerCase()}:${limit}`;
    if (!includeUsda) {
      const cached = foodSearchCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        res.setHeader('Cache-Control', 'private, max-age=60');
        res.json({ foods: cached.foods });
        return;
      }
      if (cached) foodSearchCache.delete(cacheKey);
    }

    const db = getDb();

    let rows;
    if (q) {
      const pattern = `%${q}%`;
      rows = db
        .prepare(`
          SELECT * FROM food_items
          WHERE name LIKE ? OR category LIKE ? OR cuisine LIKE ?
          ORDER BY name ASC
          LIMIT ?
        `)
        .all(pattern, pattern, pattern, limit);
    } else {
      rows = db.prepare('SELECT * FROM food_items ORDER BY name ASC LIMIT ?').all(limit);
    }

    const localResults = (rows as Array<Record<string, unknown>>).map((r) => ({
      id: String(r.id),
      name: String(r.name),
      category: String(r.category),
      cuisine: String(r.cuisine),
      servingLabel: String(r.serving_label),
      servingGrams: Number(r.serving_grams),
      calories: Number(r.calories),
      protein: Number(r.protein),
      carbs: Number(r.carbs),
      fat: Number(r.fat),
      fiber: Number(r.fiber),
      sugar: Number(r.sugar),
      sodium: Number(r.sodium),
      estimatedCostInr: Number(r.estimated_cost_inr),
      dietaryTags: safeJsonArray(r.dietary_tags_json as string),
      allergens: safeJsonArray(r.allergens_json as string),
      source: String(r.source),
      isVerified: Boolean(r.is_verified),
    }));

    // Optional USDA lookup when key is configured and user searches specifically
    let externalResults: typeof localResults = [];
    if (q && q.length >= 3 && config.usdaApiKey && includeUsda) {
      try {
        const usdaRes = await fetch(
          `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(config.usdaApiKey)}&query=${encodeURIComponent(q)}&pageSize=6`
        );
        if (usdaRes.ok) {
          const data = (await usdaRes.json()) as {
            foods?: Array<{
              fdcId: number;
              description: string;
              foodCategory?: string;
              foodNutrients?: Array<{ nutrientName: string; value: number }>;
            }>;
          };
          externalResults = (data.foods || []).map((f) => {
            const getN = (name: string) =>
              Number(f.foodNutrients?.find((n) => n.nutrientName.toLowerCase().includes(name))?.value || 0);
            return {
              id: `usda-${f.fdcId}`,
              name: f.description,
              category: f.foodCategory || 'USDA Food',
              cuisine: 'Global',
              servingLabel: '100g',
              servingGrams: 100,
              calories: Math.round(getN('energy')),
              protein: Math.round(getN('protein') * 10) / 10,
              carbs: Math.round(getN('carbohydrate') * 10) / 10,
              fat: Math.round(getN('total lipid') * 10) / 10,
              fiber: Math.round(getN('fiber') * 10) / 10,
              sugar: Math.round(getN('sugars') * 10) / 10,
              sodium: Math.round(getN('sodium')),
              estimatedCostInr: 0,
              dietaryTags: [],
              allergens: [],
              source: 'USDA FoodData Central',
              isVerified: true,
            };
          });
        }
      } catch {
        // Silently skip external lookup if unreachable
      }
    }

    const foods = [...localResults, ...externalResults];
    if (!includeUsda) {
      if (foodSearchCache.size >= 100) {
        const oldestKey = foodSearchCache.keys().next().value;
        if (oldestKey) foodSearchCache.delete(oldestKey);
      }
      foodSearchCache.set(cacheKey, { expiresAt: Date.now() + FOOD_SEARCH_CACHE_TTL_MS, foods });
      res.setHeader('Cache-Control', 'private, max-age=60');
    }
    res.json({ foods });
  } catch (err) {
    next(err);
  }
});

// Live Open Food Facts API barcode lookup (strictly validates barcode digits)
router.get('/barcode/:code', async (req, res) => {
  const code = String(req.params.code || '').replace(/[^0-9]/g, '');
  if (code.length < 6 || code.length > 18) {
    res.status(400).json({ error: 'Please enter a valid numeric barcode (6–18 digits).' });
    return;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const apiRes = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json`, {
      signal: controller.signal,
      headers: { 'User-Agent': 'NutriGuideAI/1.0 (student wellness project)' },
    });
    clearTimeout(timer);

    if (!apiRes.ok) {
      res.status(404).json({ error: 'Product not found for this barcode. You can add it manually in your food diary.' });
      return;
    }

    const payload = (await apiRes.json()) as {
      status?: number;
      product?: {
        product_name?: string;
        brands?: string;
        image_front_url?: string;
        image_url?: string;
        ingredients_text?: string;
        allergens_tags?: string[];
        serving_size?: string;
        nutriments?: Record<string, number | undefined>;
      };
    };

    if (payload.status !== 1 || !payload.product) {
      res.status(404).json({
        error: 'This barcode was not found in Open Food Facts. You can log the food manually instead.',
      });
      return;
    }

    const p = payload.product;
    const n = p.nutriments || {};
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 10) / 10 : null);

    res.json({
      found: true,
      product: {
        barcode: code,
        name: p.product_name || 'Unnamed Product',
        brand: p.brands || null,
        imageUrl: p.image_front_url || p.image_url || null,
        ingredients: p.ingredients_text || null,
        servingSize: p.serving_size || '100g',
        allergens: (p.allergens_tags || []).map((t) => t.replace(/^[a-z]{2}:/, '').replace(/-/g, ' ')),
        per100g: {
          calories: num(n['energy-kcal_100g'] ?? n['energy-kcal']),
          protein: num(n['proteins_100g']),
          carbs: num(n['carbohydrates_100g']),
          fat: num(n['fat_100g']),
          fiber: num(n['fiber_100g']),
          sugar: num(n['sugars_100g']),
          sodiumMg: num(n['sodium_100g'] != null ? n['sodium_100g'] * 1000 : null),
        },
        source: 'Open Food Facts',
      },
    });
  } catch {
    res.status(502).json({
      error: 'Could not reach Open Food Facts right now. Check your connection or add the product manually.',
    });
  }
});

// Food Logs CRUD
const foodLogSchema = z.object({
  logDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  mealType: z.enum(['breakfast', 'lunch', 'dinner', 'snacks']),
  foodName: z.string().trim().min(1).max(160),
  servingLabel: z.string().trim().max(80).default('1 serving'),
  quantity: z.number().positive().max(50).default(1),
  calories: z.number().nonnegative().max(10000),
  protein: z.number().nonnegative().max(500).default(0),
  carbs: z.number().nonnegative().max(1000).default(0),
  fat: z.number().nonnegative().max(500).default(0),
  fiber: z.number().nonnegative().max(200).default(0),
  estimatedCostInr: z.number().nonnegative().max(50000).default(0),
  dataSource: z.string().max(80).default('Manual Entry'),
  isFavorite: z.boolean().optional(),
  notes: z.string().max(300).optional(),
});

router.get('/logs', (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const date = String(req.query.date || new Date().toISOString().slice(0, 10));
  const db = getDb();
  const rows = db
    .prepare(`
      SELECT id, log_date as logDate, meal_type as mealType, food_name as foodName,
        serving_label as servingLabel, quantity, calories, protein, carbs, fat, fiber,
        estimated_cost_inr as estimatedCostInr, data_source as dataSource,
        is_favorite as isFavorite, notes, created_at as createdAt
      FROM food_logs
      WHERE user_id = ? AND log_date = ?
      ORDER BY created_at ASC
    `)
    .all(userId, date);

  const favorites = db
    .prepare(`
      SELECT food_name as foodName, serving_label as servingLabel,
        MAX(calories) as calories, MAX(protein) as protein, MAX(carbs) as carbs,
        MAX(fat) as fat, MAX(fiber) as fiber, MAX(estimated_cost_inr) as estimatedCostInr,
        MAX(data_source) as dataSource
      FROM food_logs
      WHERE user_id = ? AND is_favorite = 1
      GROUP BY food_name
      LIMIT 12
    `)
    .all(userId);

  res.json({ logs: rows, favorites });
});

router.post('/logs', (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const body = foodLogSchema.parse(req.body);
    const id = crypto.randomUUID();
    const db = getDb();

    db.prepare(`
      INSERT INTO food_logs (
        id, user_id, log_date, meal_type, food_name, serving_label, quantity,
        calories, protein, carbs, fat, fiber, estimated_cost_inr, data_source, is_favorite, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, userId, body.logDate, body.mealType, body.foodName, body.servingLabel, body.quantity,
      Math.round(body.calories * 10) / 10,
      Math.round(body.protein * 10) / 10,
      Math.round(body.carbs * 10) / 10,
      Math.round(body.fat * 10) / 10,
      Math.round(body.fiber * 10) / 10,
      Math.round(body.estimatedCostInr * 10) / 10,
      body.dataSource,
      body.isFavorite ? 1 : 0,
      body.notes || ''
    );

    const created = db
      .prepare(`
        SELECT id, log_date as logDate, meal_type as mealType, food_name as foodName,
          serving_label as servingLabel, quantity, calories, protein, carbs, fat, fiber,
          estimated_cost_inr as estimatedCostInr, data_source as dataSource,
          is_favorite as isFavorite, notes
        FROM food_logs WHERE id = ? AND user_id = ?
      `)
      .get(id, userId);

    res.status(201).json({ log: created });
  } catch (err) {
    next(err);
  }
});

router.post('/logs/copy-previous', (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const targetDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(req.body?.targetDate);
    const dt = new Date(targetDate + 'T00:00:00Z');
    dt.setUTCDate(dt.getUTCDate() - 1);
    const prevDate = dt.toISOString().slice(0, 10);

    const db = getDb();
    const prevRows = db
      .prepare('SELECT * FROM food_logs WHERE user_id = ? AND log_date = ?')
      .all(userId, prevDate) as Array<Record<string, unknown>>;

    if (prevRows.length === 0) {
      res.status(404).json({ error: `No logged meals found on ${prevDate} to copy.` });
      return;
    }

    const insert = db.prepare(`
      INSERT INTO food_logs (
        id, user_id, log_date, meal_type, food_name, serving_label, quantity,
        calories, protein, carbs, fat, fiber, estimated_cost_inr, data_source, is_favorite, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const r of prevRows) {
      insert.run(
        crypto.randomUUID(),
        userId,
        targetDate,
        String(r.meal_type),
        String(r.food_name),
        String(r.serving_label),
        Number(r.quantity),
        Number(r.calories),
        Number(r.protein),
        Number(r.carbs),
        Number(r.fat),
        Number(r.fiber),
        Number(r.estimated_cost_inr),
        String(r.data_source),
        Number(r.is_favorite),
        String(r.notes || '')
      );
    }

    res.json({ copiedCount: prevRows.length, fromDate: prevDate });
  } catch (err) {
    next(err);
  }
});

router.put('/logs/:id', (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const id = req.params.id;
    const body = foodLogSchema.partial().parse(req.body);
    const db = getDb();

    const existing = db.prepare('SELECT * FROM food_logs WHERE id = ? AND user_id = ?').get(id, userId) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Food log entry not found.' });
      return;
    }

    db.prepare(`
      UPDATE food_logs SET
        meal_type = ?, food_name = ?, serving_label = ?, quantity = ?,
        calories = ?, protein = ?, carbs = ?, fat = ?, fiber = ?,
        estimated_cost_inr = ?, is_favorite = ?, notes = ?, updated_at = datetime('now')
      WHERE id = ? AND user_id = ?
    `).run(
      String(body.mealType ?? existing.meal_type),
      String(body.foodName ?? existing.food_name),
      String(body.servingLabel ?? existing.serving_label),
      Number(body.quantity ?? existing.quantity),
      Number(body.calories ?? existing.calories),
      Number(body.protein ?? existing.protein),
      Number(body.carbs ?? existing.carbs),
      Number(body.fat ?? existing.fat),
      Number(body.fiber ?? existing.fiber),
      Number(body.estimatedCostInr ?? existing.estimated_cost_inr),
      body.isFavorite !== undefined ? (body.isFavorite ? 1 : 0) : Number(existing.is_favorite),
      String(body.notes ?? existing.notes ?? ''),
      id,
      userId
    );

    const updated = db
      .prepare(`
        SELECT id, log_date as logDate, meal_type as mealType, food_name as foodName,
          serving_label as servingLabel, quantity, calories, protein, carbs, fat, fiber,
          estimated_cost_inr as estimatedCostInr, data_source as dataSource,
          is_favorite as isFavorite, notes
        FROM food_logs WHERE id = ? AND user_id = ?
      `)
      .get(id, userId);
    res.json({ log: updated });
  } catch (err) {
    next(err);
  }
});

router.delete('/logs/:id', (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const db = getDb();
  const info = db.prepare('DELETE FROM food_logs WHERE id = ? AND user_id = ?').run(req.params.id, userId);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Food log entry not found.' });
    return;
  }
  res.json({ ok: true });
});

export default router;
