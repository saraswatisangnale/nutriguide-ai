export type AIProviderId = 'gemini' | 'grok' | 'groq';

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: string;
  isDemo: boolean;
  onboardingCompleted: boolean;
}

export interface UserProfile {
  fullName: string;
  age: number | null;
  heightCm: number | null;
  weightKg: number | null;
  targetWeightKg: number | null;
  sex: 'male' | 'female' | 'unspecified' | string;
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

export interface UserSettings {
  theme: 'light' | 'dark';
  aiProvider: AIProviderId;
  aiFallbackEnabled: boolean;
  aiDataConsent: boolean;
  reminders: {
    breakfast: { enabled: boolean; time: string };
    lunch: { enabled: boolean; time: string };
    dinner: { enabled: boolean; time: string };
    water: { enabled: boolean; intervalHours: number };
    pantryExpiry: { enabled: boolean; time: string };
    weeklyPlan: { enabled: boolean; time: string };
  };
}

export interface NutritionMetrics {
  eligibleForAdultFormulas: boolean;
  limitationNote: string | null;
  bmi: { value: number | null; unit: string; category: string; methodology: string };
  bmr: { value: number | null; unit: string; methodology: string };
  tdee: { value: number | null; unit: string; activityMultiplier: number; methodology: string };
  targets: {
    calories: number | null;
    proteinG: number | null;
    carbsG: number | null;
    fatG: number | null;
    fiberG: number | null;
    waterMl: number | null;
  };
  units: Record<string, string>;
  interpretation: string[];
  disclaimer: string;
}

export interface FoodItem {
  id: string;
  name: string;
  category: string;
  cuisine: string;
  servingLabel: string;
  servingGrams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  sugar: number;
  sodium: number;
  estimatedCostInr: number;
  dietaryTags: string[];
  allergens: string[];
  source: string;
  isVerified: boolean;
}

export interface FoodLogEntry {
  id: string;
  logDate: string;
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snacks';
  foodName: string;
  servingLabel: string;
  quantity: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  estimatedCostInr: number;
  dataSource: string;
  isFavorite: number | boolean;
  notes?: string;
}

export interface MealPlanItem {
  id: string;
  mealPlanId?: string;
  dayNumber: number;
  mealCategory: 'breakfast' | 'mid_morning' | 'lunch' | 'evening_snack' | 'dinner';
  mealName: string;
  foodItems: string[];
  portionSize: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  estimatedCostInr: number;
  instructions: string;
  alternatives: string[];
  isConsumed: boolean;
}

export interface MealPlan {
  id: string;
  title: string;
  planType: string;
  targetCalories: number;
  dailyBudgetInr: number | null;
  totalEstimatedCostInr: number;
  dietarySummary: string;
  notes: string;
  isActive: boolean;
  createdAt?: string;
  items: MealPlanItem[];
}

export interface Recipe {
  id: string;
  name: string;
  description: string;
  cuisine: string;
  servings: number;
  prepTimeMins: number;
  cookTimeMins: number;
  ingredients: Array<{ name: string; quantity: string; category?: string; estimatedPriceInr?: number }>;
  instructions: string[];
  substitutions: string[];
  caloriesPerServing: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  estimatedCostInr: number;
  isSaved: boolean;
  source: string;
}

export interface PantryItem {
  id: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  purchaseDate: string | null;
  expiryDate: string | null;
}

export interface GroceryItem {
  id: string;
  listId: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  estimatedPriceInr: number;
  isPurchased: boolean;
}

export interface GroceryList {
  id: string;
  title: string;
  createdAt?: string;
  items: GroceryItem[];
}

export interface AIStatus {
  activeProvider: AIProviderId;
  fallbackEnabled: boolean;
  providers: {
    groq: { configured: boolean; model: string; visionSupported: boolean };
    gemini: { configured: boolean; model: string; visionSupported: boolean };
    grok: { configured: boolean; model: string; visionSupported: boolean };
  };
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  createdAt: string;
}
