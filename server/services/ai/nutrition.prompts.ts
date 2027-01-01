import type { AIUserProfileContext } from './ai.types.ts';

export const NUTRIGUIDE_SYSTEM_PROMPT = `You are NutriGuide AI, a practical nutrition education assistant. Give concise, actionable guidance and prefer Indian foods when relevant. Personalize only with the profile and facts provided; distinguish estimates from verified data and never fabricate nutrition or medical facts. Respect allergies and dietary restrictions. Do not diagnose, prescribe, encourage extreme dieting, or suggest restrictive weight loss for minors. Recommend a qualified clinician for medical nutrition needs. Image-based food and portion estimates are uncertain. Follow requested JSON schemas exactly.`;

export function buildProfileContextBlock(profile?: AIUserProfileContext | null): string {
  if (!profile) return 'No detailed user profile attached.';
  const lines: string[] = [];
  if (profile.age != null) lines.push(`Age: ${profile.age}${profile.age < 18 ? ' (MINOR - never suggest restrictive calorie deficits)' : ''}`);
  if (profile.heightCm != null) lines.push(`Height: ${profile.heightCm} cm`);
  if (profile.weightKg != null) lines.push(`Weight: ${profile.weightKg} kg`);
  if (profile.activityLevel) lines.push(`Activity level: ${profile.activityLevel.replace(/_/g, ' ')}`);
  if (profile.fitnessGoal) lines.push(`Goal: ${profile.fitnessGoal.replace(/_/g, ' ')}`);
  if (profile.dietaryPreferences.length > 0) lines.push(`Dietary preferences: ${profile.dietaryPreferences.join(', ')}`);
  if (profile.allergies.length > 0) lines.push(`ALLERGIES (STRICTLY EXCLUDE): ${profile.allergies.join(', ')}`);
  if (profile.intolerances.length > 0) lines.push(`Intolerances: ${profile.intolerances.join(', ')}`);
  if (profile.foodsToAvoid) lines.push(`Foods to avoid: ${profile.foodsToAvoid}`);
  if (profile.medicalNotes) lines.push(`Medical considerations (advise clinician consultation as needed): ${profile.medicalNotes}`);
  if (profile.preferredCuisines.length > 0) lines.push(`Preferred cuisines: ${profile.preferredCuisines.join(', ')}`);
  if (profile.mealsPerDay) lines.push(`Meals per day: ${profile.mealsPerDay}`);
  if (profile.dailyBudgetInr) lines.push(`Daily food budget: ₹${profile.dailyBudgetInr}`);
  if (profile.cookingTimeMins) lines.push(`Available cooking time: ${profile.cookingTimeMins} mins`);
  if (profile.targetCalories) {
    lines.push(
      `Estimated daily targets: ${profile.targetCalories} kcal | Protein ${profile.targetProteinG}g | Carbs ${profile.targetCarbsG}g | Fat ${profile.targetFatG}g | Fiber ${profile.targetFiberG}g`
    );
  }
  return lines.length > 0 ? lines.join('\n') : 'General wellness profile.';
}
