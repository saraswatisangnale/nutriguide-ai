import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database.ts';
import { requireAuth, type AuthedRequest } from '../middleware/auth.ts';
import { calculateNutritionMetrics } from '../services/nutrition/calculator.ts';
import { getUserProfile } from '../services/userContext.ts';

const router = Router();
router.use(requireAuth);

const calcSchema = z.object({
  age: z.number().int().min(1).max(120),
  heightCm: z.number().min(40).max(260),
  weightKg: z.number().min(10).max(350),
  sex: z.enum(['male', 'female', 'unspecified']).default('unspecified'),
  activityLevel: z
    .enum(['sedentary', 'lightly_active', 'moderately_active', 'very_active', 'extremely_active'])
    .default('moderately_active'),
  fitnessGoal: z.string().default('improved_nutrition'),
  fluidRestriction: z.boolean().optional(),
  customWaterTargetMl: z.number().int().nullable().optional(),
});

router.post('/calculate', (req, res, next) => {
  try {
    const input = calcSchema.parse(req.body);
    res.json(calculateNutritionMetrics(input));
  } catch (err) {
    next(err);
  }
});

router.get('/summary', (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const date = String(req.query.date || new Date().toISOString().slice(0, 10));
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

  const totals = db
    .prepare(`
      SELECT
        COALESCE(SUM(calories), 0) as calories,
        COALESCE(SUM(protein), 0) as protein,
        COALESCE(SUM(carbs), 0) as carbs,
        COALESCE(SUM(fat), 0) as fat,
        COALESCE(SUM(fiber), 0) as fiber,
        COALESCE(SUM(estimated_cost_inr), 0) as costInr,
        COUNT(*) as entryCount
      FROM food_logs
      WHERE user_id = ? AND log_date = ?
    `)
    .get(userId, date) as {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
    costInr: number;
    entryCount: number;
  };

  const waterRow = db
    .prepare('SELECT COALESCE(SUM(amount_ml), 0) as totalMl FROM water_logs WHERE user_id = ? AND log_date = ?')
    .get(userId, date) as { totalMl: number };

  // Build 7-day trend ending on `date`
  const endDate = new Date(date + 'T00:00:00Z');
  const startDate = new Date(endDate);
  startDate.setUTCDate(startDate.getUTCDate() - 6);
  const startIso = startDate.toISOString().slice(0, 10);

  const weeklyFoods = db
    .prepare(`
      SELECT log_date as date,
        ROUND(SUM(calories)) as calories,
        ROUND(SUM(protein), 1) as protein,
        ROUND(SUM(carbs), 1) as carbs,
        ROUND(SUM(fat), 1) as fat,
        ROUND(SUM(fiber), 1) as fiber,
        ROUND(SUM(estimated_cost_inr), 0) as costInr,
        COUNT(*) as mealsLogged
      FROM food_logs
      WHERE user_id = ? AND log_date BETWEEN ? AND ?
      GROUP BY log_date
      ORDER BY log_date ASC
    `)
    .all(userId, startIso, date) as Array<{
    date: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
    costInr: number;
    mealsLogged: number;
  }>;

  const weeklyWater = db
    .prepare(`
      SELECT log_date as date, SUM(amount_ml) as waterMl
      FROM water_logs
      WHERE user_id = ? AND log_date BETWEEN ? AND ?
      GROUP BY log_date
      ORDER BY log_date ASC
    `)
    .all(userId, startIso, date) as Array<{ date: string; waterMl: number }>;

  const weeklyWeight = db
    .prepare(`
      SELECT log_date as date, weight_kg as weightKg
      FROM weight_logs
      WHERE user_id = ?
      ORDER BY log_date ASC
      LIMIT 30
    `)
    .all(userId) as Array<{ date: string; weightKg: number }>;

  // Deterministic, truthful insights grounded strictly in actual database rows
  const insights: Array<{ title: string; message: string; category: string; tone: 'info' | 'positive' | 'caution' }> = [];
  if (weeklyFoods.length < 2) {
    insights.push({
      title: 'More tracking data needed',
      message: 'Log meals across at least 2–3 days to unlock personalized weekly protein, fiber, and consistency observations.',
      category: 'data',
      tone: 'info',
    });
  } else {
    const days = weeklyFoods.length;
    const avgProtein = Math.round(weeklyFoods.reduce((a, d) => a + d.protein, 0) / days);
    const avgFiber = Math.round(weeklyFoods.reduce((a, d) => a + d.fiber, 0) / days);
    const avgCost = Math.round(weeklyFoods.reduce((a, d) => a + d.costInr, 0) / days);

    if (metrics.targets.proteinG && avgProtein < metrics.targets.proteinG * 0.85) {
      insights.push({
        title: 'Protein intake below estimated target',
        message: `Your recorded average is ${avgProtein}g/day vs your estimated ${metrics.targets.proteinG}g/day target. Consider adding moong dal, paneer, tofu, soya chunks, curd, or eggs if they fit your diet.`,
        category: 'protein',
        tone: 'caution',
      });
    } else if (metrics.targets.proteinG) {
      insights.push({
        title: 'Protein intake on track',
        message: `Your recorded 7-day average is ${avgProtein}g/day, close to your estimated ${metrics.targets.proteinG}g/day target.`,
        category: 'protein',
        tone: 'positive',
      });
    }

    if (metrics.targets.fiberG && avgFiber < metrics.targets.fiberG * 0.8) {
      insights.push({
        title: 'Limited recorded fiber sources',
        message: `Average fiber across logged days is ${avgFiber}g/day vs ~${metrics.targets.fiberG}g target. Adding sprouted moong, oats, vegetables, guava, or whole pulses can help.`,
        category: 'fiber',
        tone: 'caution',
      });
    }

    if (profile.dailyBudgetInr > 0 && avgCost > 0) {
      insights.push({
        title: avgCost <= profile.dailyBudgetInr ? 'Within daily food budget' : 'Above daily food budget',
        message: `Estimated logged meal cost averages ₹${avgCost}/day against your ₹${profile.dailyBudgetInr}/day budget (estimates only).`,
        category: 'budget',
        tone: avgCost <= profile.dailyBudgetInr ? 'positive' : 'caution',
      });
    }

    if (weeklyWater.length >= 2 && metrics.targets.waterMl) {
      const avgWater = Math.round(weeklyWater.reduce((a, w) => a + w.waterMl, 0) / weeklyWater.length);
      insights.push({
        title: avgWater >= metrics.targets.waterMl * 0.85 ? 'Consistent hydration' : 'Hydration opportunity',
        message: `Average recorded intake is ${avgWater} ml/day over ${weeklyWater.length} logged days (target: ${metrics.targets.waterMl} ml/day).`,
        category: 'hydration',
        tone: avgWater >= metrics.targets.waterMl * 0.85 ? 'positive' : 'info',
      });
    }
  }

  // Pantry expiry alerts
  const todayIso = new Date().toISOString().slice(0, 10);
  const soonDate = new Date();
  soonDate.setDate(soonDate.getDate() + 3);
  const soonIso = soonDate.toISOString().slice(0, 10);

  const expiringPantry = db
    .prepare(`
      SELECT id, name, quantity, unit, expiry_date as expiryDate
      FROM pantry_items
      WHERE user_id = ? AND expiry_date IS NOT NULL AND expiry_date != '' AND expiry_date <= ?
      ORDER BY expiry_date ASC
      LIMIT 5
    `)
    .all(userId, soonIso) as Array<{ id: string; name: string; quantity: number; unit: string; expiryDate: string }>;

  res.json({
    date,
    metrics,
    consumed: {
      calories: Math.round(totals.calories),
      protein: Math.round(totals.protein * 10) / 10,
      carbs: Math.round(totals.carbs * 10) / 10,
      fat: Math.round(totals.fat * 10) / 10,
      fiber: Math.round(totals.fiber * 10) / 10,
      costInr: Math.round(totals.costInr),
      entryCount: totals.entryCount,
      waterMl: waterRow.totalMl,
    },
    weeklyFoods,
    weeklyWater,
    weeklyWeight,
    insights,
    expiringPantry: expiringPantry.map((item) => ({
      ...item,
      isExpired: item.expiryDate < todayIso,
    })),
  });
});

export default router;
