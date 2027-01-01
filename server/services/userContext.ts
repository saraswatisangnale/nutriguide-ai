import { getDb } from '../db/database.ts';
import { config } from '../config.ts';
import type { AIUserProfileContext } from './ai/ai.types.ts';
import { calculateNutritionMetrics } from './nutrition/calculator.ts';

export interface FullUserProfile {
  fullName: string;
  age: number | null;
  heightCm: number | null;
  weightKg: number | null;
  targetWeightKg: number | null;
  sex: string;
  activityLevel: string;
  occupationType: string;
  exerciseFrequency: string;
  fitnessGoal: string;
  preferredCuisines: string[];
  mealsPerDay: number;
  dailyBudgetInr: number;
  cookingTimeMins: number;
  favoriteFoods: string;
  dislikedFoods: string;
  fluidRestriction: boolean;
  customWaterTargetMl: number | null;
  dietaryPreferences: string[];
  allergies: string[];
  intolerances: string[];
  medicalNotes: string;
  foodsToAvoid: string;
}

export function safeJsonArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function getUserProfile(userId: string): FullUserProfile {
  const db = getDb();
  const prof = db.prepare('SELECT * FROM user_profiles WHERE user_id = ?').get(userId) as Record<string, unknown> | undefined;
  const diet = db.prepare('SELECT preferences_json FROM dietary_preferences WHERE user_id = ?').get(userId) as { preferences_json?: string } | undefined;
  const health = db.prepare('SELECT * FROM health_preferences WHERE user_id = ?').get(userId) as Record<string, unknown> | undefined;

  return {
    fullName: String(prof?.full_name || ''),
    age: prof?.age != null ? Number(prof.age) : null,
    heightCm: prof?.height_cm != null ? Number(prof.height_cm) : null,
    weightKg: prof?.weight_kg != null ? Number(prof.weight_kg) : null,
    targetWeightKg: prof?.target_weight_kg != null ? Number(prof.target_weight_kg) : null,
    sex: String(prof?.sex || 'unspecified'),
    activityLevel: String(prof?.activity_level || 'moderately_active'),
    occupationType: String(prof?.occupation_type || ''),
    exerciseFrequency: String(prof?.exercise_frequency || '3-4 days/week'),
    fitnessGoal: String(prof?.fitness_goal || 'improved_nutrition'),
    preferredCuisines: safeJsonArray(prof?.preferred_cuisines as string),
    mealsPerDay: Number(prof?.meals_per_day || 4),
    dailyBudgetInr: Number(prof?.daily_budget_inr || 200),
    cookingTimeMins: Number(prof?.cooking_time_mins || 30),
    favoriteFoods: String(prof?.favorite_foods || ''),
    dislikedFoods: String(prof?.disliked_foods || ''),
    fluidRestriction: Boolean(prof?.fluid_restriction),
    customWaterTargetMl: prof?.custom_water_target_ml != null ? Number(prof.custom_water_target_ml) : null,
    dietaryPreferences: safeJsonArray(diet?.preferences_json),
    allergies: safeJsonArray(health?.allergies_json as string),
    intolerances: safeJsonArray(health?.intolerances_json as string),
    medicalNotes: String(health?.medical_notes || ''),
    foodsToAvoid: String(health?.foods_to_avoid || ''),
  };
}

export function getUserSettings(userId: string) {
  const db = getDb();
  const row = db.prepare('SELECT * FROM user_settings WHERE user_id = ?').get(userId) as Record<string, unknown> | undefined;
  let reminders = {
    breakfast: { enabled: true, time: '08:30' },
    lunch: { enabled: true, time: '13:00' },
    dinner: { enabled: true, time: '20:00' },
    water: { enabled: true, intervalHours: 2 },
    pantryExpiry: { enabled: true, time: '09:00' },
    weeklyPlan: { enabled: false, time: '18:00' },
  };
  if (row?.reminders_json) {
    try {
      reminders = { ...reminders, ...JSON.parse(String(row.reminders_json)) };
    } catch {
      // keep defaults
    }
  }
  return {
    theme: row?.theme === 'dark' ? ('dark' as const) : ('light' as const),
    aiProvider: row?.ai_provider === 'groq' || row?.ai_provider === 'grok'
      ? row.ai_provider
      : row?.ai_provider === 'gemini'
        ? 'gemini'
        : config.aiProvider,
    aiFallbackEnabled: row ? Boolean(row.ai_fallback_enabled) : config.aiFallbackEnabled,
    aiDataConsent: Boolean(row?.ai_data_consent),
    reminders,
  };
}

export function buildAIProfileContext(userId: string): AIUserProfileContext {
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

  return {
    fullName: profile.fullName,
    age: profile.age,
    heightCm: profile.heightCm,
    weightKg: profile.weightKg,
    sex: profile.sex,
    activityLevel: profile.activityLevel,
    fitnessGoal: profile.fitnessGoal,
    dietaryPreferences: profile.dietaryPreferences,
    allergies: profile.allergies,
    intolerances: profile.intolerances,
    foodsToAvoid: profile.foodsToAvoid,
    medicalNotes: profile.medicalNotes,
    preferredCuisines: profile.preferredCuisines,
    mealsPerDay: profile.mealsPerDay,
    dailyBudgetInr: profile.dailyBudgetInr,
    cookingTimeMins: profile.cookingTimeMins,
    targetCalories: metrics.targets.calories,
    targetProteinG: metrics.targets.proteinG,
    targetCarbsG: metrics.targets.carbsG,
    targetFatG: metrics.targets.fatG,
    targetFiberG: metrics.targets.fiberG,
  };
}
