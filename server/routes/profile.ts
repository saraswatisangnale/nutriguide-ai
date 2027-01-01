import { Router } from 'express';
import { z } from 'zod';
import { getDb } from '../db/database.ts';
import { clearAuthCookie, requireAuth, type AuthedRequest } from '../middleware/auth.ts';
import { calculateNutritionMetrics } from '../services/nutrition/calculator.ts';
import { getUserProfile, getUserSettings } from '../services/userContext.ts';

const router = Router();
router.use(requireAuth);

const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(1).max(100).optional(),
  age: z.number().int().min(5).max(120).nullable().optional(),
  heightCm: z.number().min(50).max(260).nullable().optional(),
  weightKg: z.number().min(15).max(350).nullable().optional(),
  targetWeightKg: z.number().min(15).max(350).nullable().optional(),
  sex: z.enum(['male', 'female', 'unspecified']).optional(),
  activityLevel: z
    .enum(['sedentary', 'lightly_active', 'moderately_active', 'very_active', 'extremely_active'])
    .optional(),
  occupationType: z.string().max(100).optional(),
  exerciseFrequency: z.string().max(80).optional(),
  fitnessGoal: z
    .enum([
      'healthy_weight_management',
      'muscle_building',
      'weight_maintenance',
      'improved_nutrition',
      'general_fitness',
      'improved_eating_habits',
    ])
    .optional(),
  preferredCuisines: z.array(z.string().max(60)).optional(),
  mealsPerDay: z.number().int().min(2).max(8).optional(),
  dailyBudgetInr: z.number().min(30).max(10000).optional(),
  cookingTimeMins: z.number().int().min(5).max(240).optional(),
  favoriteFoods: z.string().max(400).optional(),
  dislikedFoods: z.string().max(400).optional(),
  fluidRestriction: z.boolean().optional(),
  customWaterTargetMl: z.number().int().min(500).max(8000).nullable().optional(),
  dietaryPreferences: z.array(z.string().max(40)).optional(),
  allergies: z.array(z.string().max(60)).optional(),
  intolerances: z.array(z.string().max(60)).optional(),
  medicalNotes: z.string().max(500).optional(),
  foodsToAvoid: z.string().max(400).optional(),
  onboardingCompleted: z.boolean().optional(),
});

router.get('/', (req: AuthedRequest, res) => {
  const userId = req.user!.id;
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
  res.json({ profile, metrics, settings: getUserSettings(userId) });
});

router.put('/', (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const body = profileUpdateSchema.parse(req.body);
    const db = getDb();
    const current = getUserProfile(userId);

    const nextFullName = body.fullName ?? current.fullName;
    const nextAge = body.age !== undefined ? body.age : current.age;
    const nextHeight = body.heightCm !== undefined ? body.heightCm : current.heightCm;
    const nextWeight = body.weightKg !== undefined ? body.weightKg : current.weightKg;
    const nextTargetWeight = body.targetWeightKg !== undefined ? body.targetWeightKg : current.targetWeightKg;
    const nextSex = body.sex ?? current.sex;
    const nextActivity = body.activityLevel ?? current.activityLevel;
    const nextOcc = body.occupationType ?? current.occupationType;
    const nextEx = body.exerciseFrequency ?? current.exerciseFrequency;
    const nextGoal = body.fitnessGoal ?? current.fitnessGoal;
    const nextCuisines = body.preferredCuisines ?? current.preferredCuisines;
    const nextMeals = body.mealsPerDay ?? current.mealsPerDay;
    const nextBudget = body.dailyBudgetInr ?? current.dailyBudgetInr;
    const nextCook = body.cookingTimeMins ?? current.cookingTimeMins;
    const nextFav = body.favoriteFoods ?? current.favoriteFoods;
    const nextDislike = body.dislikedFoods ?? current.dislikedFoods;
    const nextFluid = body.fluidRestriction !== undefined ? body.fluidRestriction : current.fluidRestriction;
    const nextWaterTarget =
      body.customWaterTargetMl !== undefined ? body.customWaterTargetMl : current.customWaterTargetMl;

    db.prepare(`
      UPDATE user_profiles SET
        full_name = ?, age = ?, height_cm = ?, weight_kg = ?, target_weight_kg = ?,
        sex = ?, activity_level = ?, occupation_type = ?, exercise_frequency = ?,
        fitness_goal = ?, preferred_cuisines = ?, meals_per_day = ?, daily_budget_inr = ?,
        cooking_time_mins = ?, favorite_foods = ?, disliked_foods = ?,
        fluid_restriction = ?, custom_water_target_ml = ?, updated_at = datetime('now')
      WHERE user_id = ?
    `).run(
      nextFullName, nextAge, nextHeight, nextWeight, nextTargetWeight,
      nextSex, nextActivity, nextOcc, nextEx, nextGoal,
      JSON.stringify(nextCuisines), nextMeals, nextBudget, nextCook,
      nextFav, nextDislike, nextFluid ? 1 : 0, nextWaterTarget, userId
    );

    if (body.fullName) {
      db.prepare("UPDATE users SET full_name = ?, updated_at = datetime('now') WHERE id = ?").run(
        body.fullName,
        userId
      );
    }

    if (body.dietaryPreferences !== undefined) {
      db.prepare(`
        UPDATE dietary_preferences SET preferences_json = ?, updated_at = datetime('now') WHERE user_id = ?
      `).run(JSON.stringify(body.dietaryPreferences), userId);
    }

    if (
      body.allergies !== undefined ||
      body.intolerances !== undefined ||
      body.medicalNotes !== undefined ||
      body.foodsToAvoid !== undefined
    ) {
      db.prepare(`
        UPDATE health_preferences SET
          allergies_json = ?, intolerances_json = ?, medical_notes = ?, foods_to_avoid = ?, updated_at = datetime('now')
        WHERE user_id = ?
      `).run(
        JSON.stringify(body.allergies ?? current.allergies),
        JSON.stringify(body.intolerances ?? current.intolerances),
        body.medicalNotes ?? current.medicalNotes,
        body.foodsToAvoid ?? current.foodsToAvoid,
        userId
      );
    }

    if (body.onboardingCompleted) {
      db.prepare("UPDATE users SET onboarding_completed = 1, updated_at = datetime('now') WHERE id = ?").run(userId);
    }

    const updated = getUserProfile(userId);
    const metrics = calculateNutritionMetrics({
      age: updated.age,
      heightCm: updated.heightCm,
      weightKg: updated.weightKg,
      sex: updated.sex,
      activityLevel: updated.activityLevel,
      fitnessGoal: updated.fitnessGoal,
      fluidRestriction: updated.fluidRestriction,
      customWaterTargetMl: updated.customWaterTargetMl,
    });

    res.json({ profile: updated, metrics, onboardingCompleted: body.onboardingCompleted ?? req.user!.onboardingCompleted });
  } catch (err) {
    next(err);
  }
});

router.delete('/', (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  if (req.user!.isDemo) {
    res.status(400).json({ error: 'The shared guest demo account cannot be deleted. Register your own account to test deletion.' });
    return;
  }
  const db = getDb();
  db.prepare('DELETE FROM users WHERE id = ?').run(userId);
  clearAuthCookie(res);
  res.json({ ok: true, message: 'Your account and all associated records have been permanently deleted.' });
});

const settingsSchema = z.object({
  theme: z.enum(['light', 'dark']).optional(),
  aiProvider: z.enum(['gemini', 'grok', 'groq']).optional(),
  aiFallbackEnabled: z.boolean().optional(),
  aiDataConsent: z.boolean().optional(),
  reminders: z.record(z.string(), z.unknown()).optional(),
});

router.get('/settings', (req: AuthedRequest, res) => {
  res.json({ settings: getUserSettings(req.user!.id) });
});

router.put('/settings', (req: AuthedRequest, res, next) => {
  try {
    const userId = req.user!.id;
    const body = settingsSchema.parse(req.body);
    const current = getUserSettings(userId);
    const db = getDb();

    db.prepare(`
      UPDATE user_settings SET
        theme = ?, ai_provider = ?, ai_fallback_enabled = ?, ai_data_consent = ?, reminders_json = ?, updated_at = datetime('now')
      WHERE user_id = ?
    `).run(
      body.theme ?? current.theme,
      body.aiProvider ?? current.aiProvider,
      (body.aiFallbackEnabled ?? current.aiFallbackEnabled) ? 1 : 0,
      (body.aiDataConsent ?? current.aiDataConsent) ? 1 : 0,
      JSON.stringify(body.reminders ?? current.reminders),
      userId
    );

    res.json({ settings: getUserSettings(userId) });
  } catch (err) {
    next(err);
  }
});

export default router;
