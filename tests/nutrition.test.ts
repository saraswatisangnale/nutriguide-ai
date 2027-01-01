import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateNutritionMetrics } from '../server/services/nutrition/calculator.ts';
import { extractJsonFromText, validateDietarySafety } from '../server/services/ai/response.validator.ts';

test('calculates adult BMI, BMR, TDEE, and macros accurately', () => {
  const res = calculateNutritionMetrics({
    age: 25,
    heightCm: 175,
    weightKg: 70,
    sex: 'male',
    activityLevel: 'moderately_active',
    fitnessGoal: 'weight_maintenance',
  });

  assert.equal(res.eligibleForAdultFormulas, true);
  assert.equal(res.bmi.value, 22.9);
  // Mifflin-St Jeor male: 10*70 + 6.25*175 - 5*25 + 5 = 700 + 1093.75 - 125 + 5 = 1673.75 -> 1674
  assert.equal(res.bmr.value, 1674);
  assert.equal(res.tdee.value, Math.round(1674 * 1.55));
  assert.ok(res.targets.proteinG && res.targets.proteinG > 100);
  assert.ok(res.targets.waterMl && res.targets.waterMl >= 2000);
});

test('blocks adult deficit formulas for minors under 18', () => {
  const res = calculateNutritionMetrics({
    age: 15,
    heightCm: 162,
    weightKg: 58,
    sex: 'female',
    activityLevel: 'moderately_active',
    fitnessGoal: 'healthy_weight_management',
  });

  assert.equal(res.eligibleForAdultFormulas, false);
  assert.equal(res.bmi.value, null);
  assert.equal(res.bmr.value, null);
  assert.equal(res.targets.calories, null);
  assert.match(res.limitationNote || '', /under 18/i);
});

test('pauses automated hydration target when fluid restriction is enabled', () => {
  const res = calculateNutritionMetrics({
    age: 40,
    heightCm: 170,
    weightKg: 72,
    sex: 'female',
    activityLevel: 'lightly_active',
    fluidRestriction: true,
  });

  assert.equal(res.targets.waterMl, null);
});

test('flags dietary and allergy conflicts accurately', () => {
  const vegConflict = validateDietarySafety('Grilled Chicken Salad with Boiled Egg', ['vegetarian'], []);
  assert.equal(vegConflict.safe, false);
  assert.ok(vegConflict.conflicts.length >= 2);

  const veganConflict = validateDietarySafety('Palak Paneer with Roti', ['vegan'], []);
  assert.equal(veganConflict.safe, false);

  const allergyConflict = validateDietarySafety('Kanda Poha with roasted peanuts', ['vegetarian'], ['peanuts']);
  assert.equal(allergyConflict.safe, false);

  const safeMeal = validateDietarySafety('Yellow Moong Dal with Brown Rice and Spinach', ['vegan', 'gluten_free'], ['peanuts']);
  assert.equal(safeMeal.safe, true);
  assert.equal(safeMeal.conflicts.length, 0);
});

test('extracts JSON safely from fenced markdown output', () => {
  const raw = 'Here is the plan:\n```json\n{"title":"Balanced Plan","meals":[]}\n```';
  const extracted = extractJsonFromText(raw);
  const parsed = JSON.parse(extracted);
  assert.equal(parsed.title, 'Balanced Plan');
});
