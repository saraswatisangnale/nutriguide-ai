import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database.ts';
import { requireAuth, type AuthedRequest } from '../middleware/auth.ts';
import { calculateNutritionMetrics } from '../services/nutrition/calculator.ts';
import { getUserProfile } from '../services/userContext.ts';

const router = Router();
router.use(requireAuth);

// --- Water Logs ---
router.get('/water', (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const date = String(req.query.date || new Date().toISOString().slice(0, 10));
  const db = getDb();

  const entries = db
    .prepare(`
      SELECT id, log_date as logDate, amount_ml as amountMl, created_at as createdAt
      FROM water_logs WHERE user_id = ? AND log_date = ?
      ORDER BY created_at DESC
    `)
    .all(userId, date) as Array<{ id: string; logDate: string; amountMl: number; createdAt: string }>;

  const start = new Date(date + 'T00:00:00Z');
  start.setUTCDate(start.getUTCDate() - 6);
  const startIso = start.toISOString().slice(0, 10);

  const weekly = db
    .prepare(`
      SELECT log_date as date, SUM(amount_ml) as totalMl
      FROM water_logs WHERE user_id = ? AND log_date BETWEEN ? AND ?
      GROUP BY log_date ORDER BY log_date ASC
    `)
    .all(userId, startIso, date);

  const totalMl = entries.reduce((sum, e) => sum + e.amountMl, 0);
  res.json({ date, totalMl, entries, weekly });
});

router.post('/water', (req: AuthedRequest, res, next) => {
  try {
    const schema = z.object({
      logDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      amountMl: z.number().int().min(10).max(5000),
    });
    const body = schema.parse(req.body);
    const id = crypto.randomUUID();
    const db = getDb();
    db.prepare('INSERT INTO water_logs (id, user_id, log_date, amount_ml) VALUES (?, ?, ?, ?)').run(
      id, req.user!.id, body.logDate, body.amountMl
    );
    res.status(201).json({ id, ...body });
  } catch (err) {
    next(err);
  }
});

router.delete('/water/:id', (req: AuthedRequest, res) => {
  const db = getDb();
  const info = db.prepare('DELETE FROM water_logs WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Water entry not found.' });
    return;
  }
  res.json({ ok: true });
});

// --- Weight & Activity Logs ---
router.get('/progress', (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const days = Math.min(365, Math.max(7, Number(req.query.days || 30)));
  const startParam = req.query.start ? String(req.query.start) : null;
  const endParam = req.query.end ? String(req.query.end) : new Date().toISOString().slice(0, 10);

  let startIso = startParam;
  if (!startIso) {
    const dt = new Date(endParam + 'T00:00:00Z');
    dt.setUTCDate(dt.getUTCDate() - (days - 1));
    startIso = dt.toISOString().slice(0, 10);
  }

  const db = getDb();
  const weights = db
    .prepare(`
      SELECT id, log_date as logDate, weight_kg as weightKg, waist_cm as waistCm,
        body_fat_pct as bodyFatPct, notes
      FROM weight_logs WHERE user_id = ? AND log_date BETWEEN ? AND ?
      ORDER BY log_date ASC
    `)
    .all(userId, startIso, endParam);

  const activities = db
    .prepare(`
      SELECT id, log_date as logDate, activity_name as activityName,
        duration_mins as durationMins, calories_burned as caloriesBurned
      FROM activity_logs WHERE user_id = ? AND log_date BETWEEN ? AND ?
      ORDER BY log_date DESC
    `)
    .all(userId, startIso, endParam);

  const nutritionTrend = db
    .prepare(`
      SELECT log_date as date,
        ROUND(SUM(calories)) as calories,
        ROUND(SUM(protein), 1) as protein,
        ROUND(SUM(carbs), 1) as carbs,
        ROUND(SUM(fat), 1) as fat,
        ROUND(SUM(fiber), 1) as fiber,
        ROUND(SUM(estimated_cost_inr)) as costInr,
        COUNT(*) as mealsLogged
      FROM food_logs WHERE user_id = ? AND log_date BETWEEN ? AND ?
      GROUP BY log_date ORDER BY log_date ASC
    `)
    .all(userId, startIso, endParam);

  const waterTrend = db
    .prepare(`
      SELECT log_date as date, SUM(amount_ml) as waterMl
      FROM water_logs WHERE user_id = ? AND log_date BETWEEN ? AND ?
      GROUP BY log_date ORDER BY log_date ASC
    `)
    .all(userId, startIso, endParam);

  res.json({ startDate: startIso, endDate: endParam, weights, activities, nutritionTrend, waterTrend });
});

router.post('/weight', (req: AuthedRequest, res, next) => {
  try {
    const schema = z.object({
      logDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      weightKg: z.number().min(15).max(350),
      waistCm: z.number().min(30).max(250).nullable().optional(),
      bodyFatPct: z.number().min(3).max(70).nullable().optional(),
      notes: z.string().max(240).optional(),
    });
    const body = schema.parse(req.body);
    const id = crypto.randomUUID();
    const db = getDb();
    db.prepare(`
      INSERT INTO weight_logs (id, user_id, log_date, weight_kg, waist_cm, body_fat_pct, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, req.user!.id, body.logDate, body.weightKg, body.waistCm ?? null, body.bodyFatPct ?? null, body.notes || '');

    // Keep current profile weight synced if entry is today or latest
    db.prepare("UPDATE user_profiles SET weight_kg = ?, updated_at = datetime('now') WHERE user_id = ?").run(
      body.weightKg,
      req.user!.id
    );
    res.status(201).json({ id, ...body });
  } catch (err) {
    next(err);
  }
});

router.delete('/weight/:id', (req: AuthedRequest, res) => {
  const db = getDb();
  db.prepare('DELETE FROM weight_logs WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
  res.json({ ok: true });
});

router.post('/activity', (req: AuthedRequest, res, next) => {
  try {
    const schema = z.object({
      logDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      activityName: z.string().trim().min(1).max(100),
      durationMins: z.number().int().min(1).max(600),
      caloriesBurned: z.number().nonnegative().max(5000).default(0),
    });
    const body = schema.parse(req.body);
    const id = crypto.randomUUID();
    const db = getDb();
    db.prepare(`
      INSERT INTO activity_logs (id, user_id, log_date, activity_name, duration_mins, calories_burned)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, req.user!.id, body.logDate, body.activityName, body.durationMins, body.caloriesBurned);
    res.status(201).json({ id, ...body });
  } catch (err) {
    next(err);
  }
});

router.delete('/activity/:id', (req: AuthedRequest, res) => {
  const db = getDb();
  db.prepare('DELETE FROM activity_logs WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
  res.json({ ok: true });
});

// --- Notifications ---
router.get('/notifications', (req: AuthedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(`
      SELECT id, title, message, type, is_read as isRead, created_at as createdAt
      FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30
    `)
    .all(req.user!.id) as Array<Record<string, unknown>>;

  res.json({
    notifications: rows.map((r) => ({ ...r, isRead: Boolean(r.isRead) })),
  });
});

router.patch('/notifications/:id/read', (req: AuthedRequest, res) => {
  const db = getDb();
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
  res.json({ ok: true });
});

router.post('/notifications/read-all', (req: AuthedRequest, res) => {
  const db = getDb();
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
  res.json({ ok: true });
});

router.delete('/notifications/:id', (req: AuthedRequest, res) => {
  const db = getDb();
  db.prepare('DELETE FROM notifications WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
  res.json({ ok: true });
});

// --- Report Data ---
router.get('/reports', (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const scope = String(req.query.scope || 'weekly');
  const endDate = String(req.query.end || new Date().toISOString().slice(0, 10));
  let startDate = req.query.start ? String(req.query.start) : '';
  if (!startDate) {
    const dt = new Date(endDate + 'T00:00:00Z');
    const offset = scope === 'daily' ? 0 : scope === 'monthly' ? 29 : 6;
    dt.setUTCDate(dt.getUTCDate() - offset);
    startDate = dt.toISOString().slice(0, 10);
  }

  const db = getDb();
  const profile = getUserProfile(userId);
  const metrics = calculateNutritionMetrics({
    age: profile.age,
    heightCm: profile.heightCm,
    weightKg: profile.weightKg,
    sex: profile.sex,
    activityLevel: profile.activityLevel,
    fitnessGoal: profile.fitnessGoal,
    fluidRestriction: profile.fluidRestriction,
    customWaterTargetMl: profile.customWaterTargetMl,
  });

  const logs = db
    .prepare(`
      SELECT log_date as logDate, meal_type as mealType, food_name as foodName,
        serving_label as servingLabel, calories, protein, carbs, fat, fiber,
        estimated_cost_inr as estimatedCostInr, data_source as dataSource
      FROM food_logs WHERE user_id = ? AND log_date BETWEEN ? AND ?
      ORDER BY log_date DESC, created_at ASC
    `)
    .all(userId, startDate, endDate);

  const water = db
    .prepare(`
      SELECT log_date as date, SUM(amount_ml) as totalMl
      FROM water_logs WHERE user_id = ? AND log_date BETWEEN ? AND ?
      GROUP BY log_date ORDER BY log_date ASC
    `)
    .all(userId, startDate, endDate);

  const weights = db
    .prepare(`
      SELECT log_date as date, weight_kg as weightKg
      FROM weight_logs WHERE user_id = ? AND log_date BETWEEN ? AND ?
      ORDER BY log_date ASC
    `)
    .all(userId, startDate, endDate);

  const groceryTotal = db
    .prepare('SELECT COALESCE(SUM(estimated_price_inr), 0) as total FROM grocery_items WHERE user_id = ?')
    .get(userId) as { total: number };

  const activePlan = db
    .prepare('SELECT id, title, target_calories as targetCalories, total_estimated_cost_inr as totalCost FROM meal_plans WHERE user_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(userId) as Record<string, unknown> | undefined;

  res.json({
    generatedAt: new Date().toISOString(),
    scope,
    startDate,
    endDate,
    profile,
    metrics,
    logs,
    water,
    weights,
    groceryEstimatedTotalInr: Math.round(groceryTotal.total),
    activePlan: activePlan || null,
    disclaimer:
      'NutriGuide AI provides general nutrition education and wellness guidance. It is not a substitute for professional medical advice, diagnosis, or treatment.',
  });
});

export default router;
