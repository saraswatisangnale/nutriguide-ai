import { z } from 'zod';

export const MealPlanItemSchema = z.object({
  dayNumber: z.number().int().min(1).max(7).default(1),
  mealCategory: z.enum(['breakfast', 'mid_morning', 'lunch', 'evening_snack', 'dinner']),
  mealName: z.string().min(1),
  foodItems: z.array(z.string()).min(1),
  portionSize: z.string().min(1),
  calories: z.number().nonnegative(),
  protein: z.number().nonnegative(),
  carbs: z.number().nonnegative(),
  fat: z.number().nonnegative(),
  fiber: z.number().nonnegative().default(0),
  estimatedCostInr: z.number().nonnegative().default(0),
  instructions: z.string().default(''),
  alternatives: z.array(z.string()).default([]),
});

export const GeneratedMealPlanSchema = z.object({
  title: z.string().min(1),
  dietarySummary: z.string().default(''),
  budgetFeasibilityNote: z.string().optional(),
  totalEstimatedCostInr: z.number().nonnegative().default(0),
  meals: z.array(MealPlanItemSchema).min(1),
});

export const GeneratedRecipeSchema = z.object({
  name: z.string().min(1),
  description: z.string().default(''),
  cuisine: z.string().default('Indian'),
  servings: z.number().int().min(1).max(20).default(2),
  prepTimeMins: z.number().int().nonnegative().default(10),
  cookTimeMins: z.number().int().nonnegative().default(20),
  ingredients: z.array(
    z.object({
      name: z.string(),
      quantity: z.string(),
      category: z.string().default('Other'),
      estimatedPriceInr: z.number().nonnegative().optional(),
    })
  ).min(1),
  instructions: z.array(z.string()).min(1),
  substitutions: z.array(z.string()).default([]),
  caloriesPerServing: z.number().nonnegative(),
  proteinG: z.number().nonnegative(),
  carbsG: z.number().nonnegative(),
  fatG: z.number().nonnegative(),
  fiberG: z.number().nonnegative().default(0),
  estimatedCostInr: z.number().nonnegative().default(0),
});

export const FoodScanAnalysisSchema = z.object({
  items: z.array(
    z.object({
      name: z.string(),
      possibleIngredients: z.array(z.string()).default([]),
      estimatedPortion: z.string(),
      calories: z.number().nonnegative(),
      protein: z.number().nonnegative(),
      carbs: z.number().nonnegative(),
      fat: z.number().nonnegative(),
      fiber: z.number().nonnegative().default(0),
      confidence: z.enum(['low', 'medium', 'high']).default('medium'),
    })
  ),
  observations: z.array(z.string()).default([]),
  suggestedAlternatives: z.array(z.string()).default([]),
  limitations: z.array(z.string()).default([
    'Image-based estimates cannot reliably detect hidden ingredients, cooking oils, or allergens.',
  ]),
});

const NON_VEG_KEYWORDS = ['chicken', 'mutton', 'beef', 'pork', 'fish', 'prawn', 'shrimp', 'salmon', 'tuna', 'meat', 'turkey', 'bacon'];
const EGG_KEYWORDS = ['egg', 'omelette', 'omelet', 'anda'];
const DAIRY_KEYWORDS = ['milk', 'paneer', 'curd', 'dahi', 'yogurt', 'cheese', 'butter', 'ghee', 'cream', 'whey', 'lassi', 'raita'];
const GLUTEN_KEYWORDS = ['wheat', 'roti', 'chapati', 'paratha', 'naan', 'bread', 'pasta', 'semolina', 'sooji', 'rava', 'maida', 'thepla'];

/**
 * Validates generated meals/recipes against declared dietary preferences and allergens.
 * Returns conflict messages rather than silently allowing unsafe suggestions.
 */
export function validateDietarySafety(
  textToCheck: string,
  dietaryPreferences: string[],
  allergies: string[]
): { safe: boolean; conflicts: string[] } {
  const lower = textToCheck.toLowerCase();
  const prefs = dietaryPreferences.map((p) => p.toLowerCase());
  const conflicts: string[] = [];

  const checkWord = (word: string) => {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}s?\\b`, 'i').test(lower);
  };

  // Explicit allergies check
  for (const allergy of allergies) {
    const term = allergy.trim().toLowerCase();
    if (!term) continue;
    if (checkWord(term)) {
      conflicts.push(`Contains declared allergen "${allergy}".`);
    }
    if (term === 'dairy' || term === 'lactose') {
      const hit = DAIRY_KEYWORDS.find((k) => checkWord(k));
      if (hit) conflicts.push(`Contains "${hit}" which conflicts with declared dairy/lactose allergy.`);
    }
    if (term === 'gluten' || term === 'wheat') {
      const hit = GLUTEN_KEYWORDS.find((k) => checkWord(k));
      if (hit) conflicts.push(`Contains "${hit}" which conflicts with declared gluten/wheat restriction.`);
    }
  }

  // Dietary restriction checks
  if (prefs.includes('vegetarian') || prefs.includes('vegan') || prefs.includes('jain')) {
    const nvHit = NON_VEG_KEYWORDS.find((k) => checkWord(k));
    if (nvHit) conflicts.push(`Contains "${nvHit}", conflicting with vegetarian/vegan/jain preference.`);
    if (!prefs.includes('eggetarian')) {
      const eggHit = EGG_KEYWORDS.find((k) => checkWord(k));
      if (eggHit) conflicts.push(`Contains "${eggHit}", conflicting with strict vegetarian preference.`);
    }
  }

  if (prefs.includes('vegan')) {
    const dairyHit = DAIRY_KEYWORDS.find((k) => checkWord(k));
    if (dairyHit) conflicts.push(`Contains "${dairyHit}", conflicting with vegan preference.`);
  }

  if (prefs.includes('gluten_free') || prefs.includes('gluten-free')) {
    const glutenHit = GLUTEN_KEYWORDS.find((k) => checkWord(k));
    if (glutenHit) conflicts.push(`Contains "${glutenHit}", conflicting with gluten-free preference.`);
  }

  if (prefs.includes('lactose_free') || prefs.includes('lactose-free')) {
    const dairyHit = DAIRY_KEYWORDS.find((k) => checkWord(k));
    if (dairyHit) conflicts.push(`Contains "${dairyHit}", conflicting with lactose-free preference.`);
  }

  return { safe: conflicts.length === 0, conflicts: Array.from(new Set(conflicts)) };
}

export function extractJsonFromText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) return fenced[1].trim();
  const firstObj = trimmed.indexOf('{');
  const lastObj = trimmed.lastIndexOf('}');
  if (firstObj !== -1 && lastObj > firstObj) {
    return trimmed.slice(firstObj, lastObj + 1);
  }
  return trimmed;
}
