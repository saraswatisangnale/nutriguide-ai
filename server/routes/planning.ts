import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database.ts';
import { requireAuth, type AuthedRequest } from '../middleware/auth.ts';
import { safeJsonArray } from '../services/userContext.ts';

const router = Router();
router.use(requireAuth);

// --- Meal Plans ---
router.get('/meal-plans', (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const db = getDb();
  const plans = db
    .prepare(`
      SELECT id, title, plan_type as planType, target_calories as targetCalories,
        daily_budget_inr as dailyBudgetInr, total_estimated_cost_inr as totalEstimatedCostInr,
        dietary_summary as dietarySummary, notes, is_active as isActive, created_at as createdAt
      FROM meal_plans WHERE user_id = ? ORDER BY created_at DESC
    `)
    .all(userId) as Array<Record<string, unknown>>;

  const itemStmt = db.prepare(`
    SELECT id, meal_plan_id as mealPlanId, day_number as dayNumber, meal_category as mealCategory,
      meal_name as mealName, food_items_json as foodItemsJson, portion_size as portionSize,
      calories, protein, carbs, fat, fiber, estimated_cost_inr as estimatedCostInr,
      instructions, alternatives_json as alternativesJson, is_consumed as isConsumed
    FROM meal_plan_items WHERE meal_plan_id = ? AND user_id = ?
    ORDER BY day_number ASC, CASE meal_category
      WHEN 'breakfast' THEN 1 WHEN 'mid_morning' THEN 2 WHEN 'lunch' THEN 3
      WHEN 'evening_snack' THEN 4 ELSE 5 END
  `);

  const result = plans.map((p) => {
    const items = (itemStmt.all(String(p.id), userId) as Array<Record<string, unknown>>).map((it) => ({
      id: it.id,
      mealPlanId: it.mealPlanId,
      dayNumber: it.dayNumber,
      mealCategory: it.mealCategory,
      mealName: it.mealName,
      foodItems: safeJsonArray(it.foodItemsJson as string),
      portionSize: it.portionSize,
      calories: it.calories,
      protein: it.protein,
      carbs: it.carbs,
      fat: it.fat,
      fiber: it.fiber,
      estimatedCostInr: it.estimatedCostInr,
      instructions: it.instructions,
      alternatives: safeJsonArray(it.alternativesJson as string),
      isConsumed: Boolean(it.isConsumed),
    }));
    return { ...p, isActive: Boolean(p.isActive), items };
  });

  res.json({ mealPlans: result });
});

router.patch('/meal-plan-items/:id', (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const schema = z.object({
      isConsumed: z.boolean().optional(),
      mealName: z.string().min(1).max(160).optional(),
      portionSize: z.string().max(120).optional(),
      calories: z.number().nonnegative().optional(),
      protein: z.number().nonnegative().optional(),
      carbs: z.number().nonnegative().optional(),
      fat: z.number().nonnegative().optional(),
      fiber: z.number().nonnegative().optional(),
      estimatedCostInr: z.number().nonnegative().optional(),
      instructions: z.string().optional(),
      foodItems: z.array(z.string()).optional(),
    });
    const body = schema.parse(req.body);
    const db = getDb();
    const existing = db
      .prepare('SELECT * FROM meal_plan_items WHERE id = ? AND user_id = ?')
      .get(req.params.id, userId) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Meal plan item not found.' });
      return;
    }

    db.prepare(`
      UPDATE meal_plan_items SET
        is_consumed = ?, meal_name = ?, portion_size = ?, calories = ?,
        protein = ?, carbs = ?, fat = ?, fiber = ?, estimated_cost_inr = ?,
        instructions = ?, food_items_json = ?
      WHERE id = ? AND user_id = ?
    `).run(
      body.isConsumed !== undefined ? (body.isConsumed ? 1 : 0) : Number(existing.is_consumed),
      String(body.mealName ?? existing.meal_name),
      String(body.portionSize ?? existing.portion_size),
      Number(body.calories ?? existing.calories),
      Number(body.protein ?? existing.protein),
      Number(body.carbs ?? existing.carbs),
      Number(body.fat ?? existing.fat),
      Number(body.fiber ?? existing.fiber),
      Number(body.estimatedCostInr ?? existing.estimated_cost_inr),
      String(body.instructions ?? existing.instructions),
      body.foodItems ? JSON.stringify(body.foodItems) : String(existing.food_items_json),
      req.params.id,
      userId
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/meal-plans/:id', (req: AuthedRequest, res) => {
  const db = getDb();
  const info = db.prepare('DELETE FROM meal_plans WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Meal plan not found.' });
    return;
  }
  res.json({ ok: true });
});

// --- Recipes ---
router.get('/recipes', (req: AuthedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM recipes WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.user!.id) as Array<Record<string, unknown>>;

  const recipes = rows.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    cuisine: r.cuisine,
    servings: r.servings,
    prepTimeMins: r.prep_time_mins,
    cookTimeMins: r.cook_time_mins,
    ingredients: JSON.parse(String(r.ingredients_json || '[]')),
    instructions: safeJsonArray(r.instructions_json as string),
    substitutions: safeJsonArray(r.substitutions_json as string),
    caloriesPerServing: r.calories_per_serving,
    proteinG: r.protein_g,
    carbsG: r.carbs_g,
    fatG: r.fat_g,
    fiberG: r.fiber_g,
    estimatedCostInr: r.estimated_cost_inr,
    isSaved: Boolean(r.is_saved),
    source: r.source,
    createdAt: r.created_at,
  }));
  res.json({ recipes });
});

router.patch('/recipes/:id', (req: AuthedRequest, res) => {
  const db = getDb();
  const isSaved = req.body?.isSaved ? 1 : 0;
  const info = db
    .prepare('UPDATE recipes SET is_saved = ? WHERE id = ? AND user_id = ?')
    .run(isSaved, req.params.id, req.user!.id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Recipe not found.' });
    return;
  }
  res.json({ ok: true });
});

router.delete('/recipes/:id', (req: AuthedRequest, res) => {
  const db = getDb();
  db.prepare('DELETE FROM recipes WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
  res.json({ ok: true });
});

// --- Pantry ---
const pantrySchema = z.object({
  name: z.string().trim().min(1).max(120),
  category: z.string().max(60).default('Other'),
  quantity: z.number().nonnegative().max(10000).default(1),
  unit: z.string().max(30).default('unit'),
  purchaseDate: z.string().nullable().optional(),
  expiryDate: z.string().nullable().optional(),
});

router.get('/pantry', (req: AuthedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(`
      SELECT id, name, category, quantity, unit, purchase_date as purchaseDate,
        expiry_date as expiryDate, created_at as createdAt
      FROM pantry_items WHERE user_id = ?
      ORDER BY CASE WHEN expiry_date IS NULL OR expiry_date = '' THEN 1 ELSE 0 END, expiry_date ASC
    `)
    .all(req.user!.id);
  res.json({ items: rows });
});

router.post('/pantry', (req: AuthedRequest, res, next) => {
  try {
    const body = pantrySchema.parse(req.body);
    const id = crypto.randomUUID();
    const db = getDb();
    db.prepare(`
      INSERT INTO pantry_items (id, user_id, name, category, quantity, unit, purchase_date, expiry_date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, req.user!.id, body.name, body.category, body.quantity, body.unit, body.purchaseDate || null, body.expiryDate || null);

    res.status(201).json({
      item: { id, ...body, purchaseDate: body.purchaseDate || null, expiryDate: body.expiryDate || null },
    });
  } catch (err) {
    next(err);
  }
});

router.put('/pantry/:id', (req: AuthedRequest, res, next) => {
  try {
    const body = pantrySchema.partial().parse(req.body);
    const db = getDb();
    const existing = db
      .prepare('SELECT * FROM pantry_items WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.user!.id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Pantry item not found.' });
      return;
    }
    db.prepare(`
      UPDATE pantry_items SET name = ?, category = ?, quantity = ?, unit = ?,
        purchase_date = ?, expiry_date = ?, updated_at = datetime('now')
      WHERE id = ? AND user_id = ?
    `).run(
      String(body.name ?? existing.name),
      String(body.category ?? existing.category),
      Number(body.quantity ?? existing.quantity),
      String(body.unit ?? existing.unit),
      body.purchaseDate !== undefined ? body.purchaseDate : (existing.purchase_date ? String(existing.purchase_date) : null),
      body.expiryDate !== undefined ? body.expiryDate : (existing.expiry_date ? String(existing.expiry_date) : null),
      req.params.id,
      req.user!.id
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/pantry/:id', (req: AuthedRequest, res) => {
  const db = getDb();
  db.prepare('DELETE FROM pantry_items WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
  res.json({ ok: true });
});

// --- Grocery Lists ---
router.get('/grocery-lists', (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const db = getDb();
  const lists = db
    .prepare('SELECT id, title, created_at as createdAt FROM grocery_lists WHERE user_id = ? ORDER BY created_at DESC')
    .all(userId) as Array<{ id: string; title: string; createdAt: string }>;

  const itemStmt = db.prepare(`
    SELECT id, list_id as listId, name, category, quantity, unit,
      estimated_price_inr as estimatedPriceInr, is_purchased as isPurchased
    FROM grocery_items WHERE list_id = ? AND user_id = ?
    ORDER BY category ASC, name ASC
  `);

  res.json({
    lists: lists.map((l) => ({
      ...l,
      items: (itemStmt.all(l.id, userId) as Array<Record<string, unknown>>).map((i) => ({
        ...i,
        isPurchased: Boolean(i.isPurchased),
      })),
    })),
  });
});

router.post('/grocery-lists', (req: AuthedRequest, res, next) => {
  try {
    const title = z.string().trim().min(1).max(140).parse(req.body?.title || 'Grocery List');
    const id = crypto.randomUUID();
    const db = getDb();
    db.prepare('INSERT INTO grocery_lists (id, user_id, title) VALUES (?, ?, ?)').run(id, req.user!.id, title);
    res.status(201).json({ list: { id, title, items: [] } });
  } catch (err) {
    next(err);
  }
});

router.delete('/grocery-lists/:id', (req: AuthedRequest, res) => {
  const db = getDb();
  db.prepare('DELETE FROM grocery_lists WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
  res.json({ ok: true });
});

const groceryItemSchema = z.object({
  listId: z.string().min(1),
  name: z.string().trim().min(1).max(120),
  category: z.string().max(60).default('Other'),
  quantity: z.number().nonnegative().max(10000).default(1),
  unit: z.string().max(30).default('unit'),
  estimatedPriceInr: z.number().nonnegative().max(100000).default(0),
});

router.post('/grocery-items', (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const body = groceryItemSchema.parse(req.body);
    const db = getDb();
    const listOwner = db
      .prepare('SELECT id FROM grocery_lists WHERE id = ? AND user_id = ?')
      .get(body.listId, userId);
    if (!listOwner) {
      res.status(404).json({ error: 'Grocery list not found.' });
      return;
    }

    // Merge duplicate name + unit within same list
    const dup = db
      .prepare('SELECT id, quantity, estimated_price_inr FROM grocery_items WHERE list_id = ? AND user_id = ? AND LOWER(name) = LOWER(?) AND LOWER(unit) = LOWER(?)')
      .get(body.listId, userId, body.name, body.unit) as
      | { id: string; quantity: number; estimated_price_inr: number }
      | undefined;

    if (dup) {
      db.prepare('UPDATE grocery_items SET quantity = ?, estimated_price_inr = ? WHERE id = ? AND user_id = ?').run(
        Math.round((dup.quantity + body.quantity) * 100) / 100,
        Math.round((dup.estimated_price_inr + body.estimatedPriceInr) * 100) / 100,
        dup.id,
        userId
      );
      res.json({ merged: true, id: dup.id });
      return;
    }

    const id = crypto.randomUUID();
    db.prepare(`
      INSERT INTO grocery_items (id, list_id, user_id, name, category, quantity, unit, estimated_price_inr, is_purchased)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
    `).run(id, body.listId, userId, body.name, body.category, body.quantity, body.unit, body.estimatedPriceInr);
    res.status(201).json({ id, ...body, isPurchased: false });
  } catch (err) {
    next(err);
  }
});

router.post('/grocery-lists/from-meal-plan', (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const schema = z.object({
      mealPlanId: z.string().min(1),
      excludePantry: z.boolean().default(true),
    });
    const { mealPlanId, excludePantry } = schema.parse(req.body);
    const db = getDb();

    const plan = db
      .prepare('SELECT id, title FROM meal_plans WHERE id = ? AND user_id = ?')
      .get(mealPlanId, userId) as { id: string; title: string } | undefined;
    if (!plan) {
      res.status(404).json({ error: 'Meal plan not found.' });
      return;
    }

    const items = db
      .prepare('SELECT food_items_json, estimated_cost_inr FROM meal_plan_items WHERE meal_plan_id = ? AND user_id = ?')
      .all(mealPlanId, userId) as Array<{ food_items_json: string; estimated_cost_inr: number }>;

    const pantryNames = excludePantry
      ? (db.prepare('SELECT LOWER(name) as name FROM pantry_items WHERE user_id = ?').all(userId) as Array<{ name: string }>).map(
          (p) => p.name
        )
      : [];

    const aggregated = new Map<string, { name: string; count: number; estPrice: number; category: string }>();

    for (const row of items) {
      const foods = safeJsonArray(row.food_items_json);
      const perItemCost = foods.length > 0 ? Math.max(10, Math.round(row.estimated_cost_inr / foods.length)) : 20;
      for (const f of foods) {
        const cleanName = f.replace(/\(.*?\)/g, '').trim();
        if (!cleanName) continue;
        const lower = cleanName.toLowerCase();
        if (excludePantry && pantryNames.some((p) => lower.includes(p) || p.includes(lower))) {
          continue;
        }
        const existing = aggregated.get(lower);
        if (existing) {
          existing.count += 1;
          existing.estPrice += perItemCost;
        } else {
          aggregated.set(lower, {
            name: cleanName,
            count: 1,
            estPrice: perItemCost,
            category: guessGroceryCategory(cleanName),
          });
        }
      }
    }

    const listId = crypto.randomUUID();
    const listTitle = `Groceries: ${plan.title}`;
    db.prepare('INSERT INTO grocery_lists (id, user_id, title) VALUES (?, ?, ?)').run(listId, userId, listTitle);

    const ins = db.prepare(`
      INSERT INTO grocery_items (id, list_id, user_id, name, category, quantity, unit, estimated_price_inr, is_purchased)
      VALUES (?, ?, ?, ?, ?, ?, 'serving', ?, 0)
    `);
    for (const entry of aggregated.values()) {
      ins.run(crypto.randomUUID(), listId, userId, entry.name, entry.category, entry.count, entry.estPrice);
    }

    res.status(201).json({ listId, title: listTitle, itemCount: aggregated.size, excludedPantry: excludePantry });
  } catch (err) {
    next(err);
  }
});

router.patch('/grocery-items/:id', (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const db = getDb();
  const existing = db
    .prepare('SELECT * FROM grocery_items WHERE id = ? AND user_id = ?')
    .get(req.params.id, userId) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Grocery item not found.' });
    return;
  }
  const isPurchased =
    req.body?.isPurchased !== undefined ? (req.body.isPurchased ? 1 : 0) : Number(existing.is_purchased);
  const quantity =
    typeof req.body?.quantity === 'number' && req.body.quantity >= 0
      ? req.body.quantity
      : Number(existing.quantity);
  db.prepare('UPDATE grocery_items SET is_purchased = ?, quantity = ? WHERE id = ? AND user_id = ?').run(
    isPurchased,
    quantity,
    req.params.id,
    userId
  );
  res.json({ ok: true });
});

router.delete('/grocery-items/:id', (req: AuthedRequest, res) => {
  const db = getDb();
  db.prepare('DELETE FROM grocery_items WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
  res.json({ ok: true });
});

function guessGroceryCategory(name: string): string {
  const l = name.toLowerCase();
  if (/spinach|palak|tomato|onion|cucumber|carrot|broccoli|cauliflower|mint|coriander|lemon|vegg|sabzi/.test(l)) return 'Vegetables';
  if (/banana|apple|guava|orange|mango|papaya|pomegranate|fruit/.test(l)) return 'Fruits';
  if (/rice|roti|wheat|millet|oat|poha|bhakri|dosa|idli|quinoa|grain/.test(l)) return 'Grains';
  if (/dal|moong|rajma|chana|lentil|sprout|besan|chickpea|masoor|sambar/.test(l)) return 'Pulses & Legumes';
  if (/milk|curd|dahi|paneer|buttermilk|yogurt|cheese|ghee/.test(l)) return 'Dairy Products';
  if (/tofu|soya|egg|chicken|fish|sattu|whey/.test(l)) return 'Protein Sources';
  if (/almond|peanut|walnut|flax|chia|seed|nut|makhana/.test(l)) return 'Nuts & Seeds';
  if (/turmeric|cumin|jeera|spice|masala|ginger|garlic/.test(l)) return 'Spices';
  return 'Other';
}

export default router;
