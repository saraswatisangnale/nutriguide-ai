export interface NutritionInput {
  age?: number | null;
  heightCm?: number | null;
  weightKg?: number | null;
  sex?: string | null; // 'male' | 'female' | 'unspecified'
  activityLevel?: string | null;
  fitnessGoal?: string | null;
  fluidRestriction?: boolean;
  customWaterTargetMl?: number | null;
}

export interface NutritionCalculationResult {
  eligibleForAdultFormulas: boolean;
  limitationNote: string | null;
  bmi: {
    value: number | null;
    unit: string;
    category: string;
    methodology: string;
  };
  bmr: {
    value: number | null;
    unit: string;
    methodology: string;
  };
  tdee: {
    value: number | null;
    unit: string;
    activityMultiplier: number;
    methodology: string;
  };
  targets: {
    calories: number | null;
    proteinG: number | null;
    carbsG: number | null;
    fatG: number | null;
    fiberG: number | null;
    waterMl: number | null;
  };
  units: {
    calories: string;
    proteinG: string;
    carbsG: string;
    fatG: string;
    fiberG: string;
    waterMl: string;
  };
  interpretation: string[];
  disclaimer: string;
}

export const ACTIVITY_MULTIPLIERS: Record<string, { factor: number; label: string }> = {
  sedentary: { factor: 1.2, label: 'Sedentary (little or no exercise)' },
  lightly_active: { factor: 1.375, label: 'Lightly active (1–3 days/week)' },
  moderately_active: { factor: 1.55, label: 'Moderately active (3–5 days/week)' },
  very_active: { factor: 1.725, label: 'Very active (6–7 days/week)' },
  extremely_active: { factor: 1.9, label: 'Extremely active (physical job or twice-daily training)' },
};

export function classifyBmi(bmi: number): string {
  // Using WHO Asian-Indian cutoffs context noted alongside standard cutoffs
  if (bmi < 18.5) return 'Underweight';
  if (bmi < 25) return 'Normal weight range';
  if (bmi < 30) return 'Overweight range';
  return 'Obesity range';
}

export function calculateNutritionMetrics(input: NutritionInput): NutritionCalculationResult {
  const age = typeof input.age === 'number' && Number.isFinite(input.age) ? input.age : null;
  const heightCm = typeof input.heightCm === 'number' && Number.isFinite(input.heightCm) ? input.heightCm : null;
  const weightKg = typeof input.weightKg === 'number' && Number.isFinite(input.weightKg) ? input.weightKg : null;
  const sex = (input.sex || 'unspecified').toLowerCase();
  const activityKey = (input.activityLevel || 'moderately_active').toLowerCase();
  const activity = ACTIVITY_MULTIPLIERS[activityKey] || ACTIVITY_MULTIPLIERS.moderately_active;
  const goal = (input.fitnessGoal || 'improved_nutrition').toLowerCase();

  const disclaimer =
    'Estimates use established adult reference formulas for general wellness education. They are not medical advice or diagnostic tools.';

  if (age === null || heightCm === null || weightKg === null || heightCm <= 0 || weightKg <= 0 || age <= 0) {
    return {
      eligibleForAdultFormulas: false,
      limitationNote: 'Complete age, height, and weight in your profile to calculate personalized energy and macronutrient estimates.',
      bmi: { value: null, unit: 'kg/m²', category: 'Unavailable', methodology: 'weight (kg) / height (m)²' },
      bmr: { value: null, unit: 'kcal/day', methodology: 'Mifflin-St Jeor equation (1990)' },
      tdee: { value: null, unit: 'kcal/day', activityMultiplier: activity.factor, methodology: 'BMR × Activity Multiplier' },
      targets: {
        calories: null,
        proteinG: null,
        carbsG: null,
        fatG: null,
        fiberG: null,
        waterMl: input.fluidRestriction ? null : input.customWaterTargetMl ?? null,
      },
      units: {
        calories: 'kcal/day',
        proteinG: 'g/day',
        carbsG: 'g/day',
        fatG: 'g/day',
        fiberG: 'g/day',
        waterMl: 'ml/day',
      },
      interpretation: ['Profile measurements are required before calculating energy targets.'],
      disclaimer,
    };
  }

  // Safety guardrail: Never apply adult Mifflin-St Jeor or weight-loss deficits to minors
  if (age < 18) {
    return {
      eligibleForAdultFormulas: false,
      limitationNote:
        'Adult BMI, BMR, TDEE, and calorie-deficit formulas are not appropriate for users under 18 years of age. Please consult a pediatrician or registered dietitian for age-specific growth percentiles and nutrition guidance.',
      bmi: {
        value: null,
        unit: 'kg/m²',
        category: 'Use pediatric age-sex percentiles',
        methodology: 'Adult cutoffs excluded for minors (<18 years)',
      },
      bmr: {
        value: null,
        unit: 'kcal/day',
        methodology: 'Adult Mifflin-St Jeor excluded for users under 18',
      },
      tdee: {
        value: null,
        unit: 'kcal/day',
        activityMultiplier: activity.factor,
        methodology: 'Adult multiplier excluded for users under 18',
      },
      targets: {
        calories: null,
        proteinG: null,
        carbsG: null,
        fatG: null,
        fiberG: null,
        waterMl: input.fluidRestriction ? null : input.customWaterTargetMl ?? null,
      },
      units: {
        calories: 'kcal/day',
        proteinG: 'g/day',
        carbsG: 'g/day',
        fatG: 'g/day',
        fiberG: 'g/day',
        waterMl: 'ml/day',
      },
      interpretation: [
        'For teenagers and children, healthy eating focuses on balanced meals, regular hydration, and adequate nutrients for growth—not restrictive calorie targets.',
      ],
      disclaimer,
    };
  }

  const heightM = heightCm / 100;
  const rawBmi = weightKg / (heightM * heightM);
  const bmi = Math.round(rawBmi * 10) / 10;
  const bmiCategory = classifyBmi(bmi);

  // Mifflin-St Jeor (1990)
  // If sex is unspecified, average the male (+5) and female (-161) intercept constants (-78) and document it transparently
  const baseBmr = 10 * weightKg + 6.25 * heightCm - 5 * age;
  let bmrOffset = -78;
  let bmrNote = 'Mifflin-St Jeor (1990) using midpoint sex constant (-78) because sex was not specified';
  if (sex === 'male') {
    bmrOffset = 5;
    bmrNote = 'Mifflin-St Jeor (1990) male formula';
  } else if (sex === 'female') {
    bmrOffset = -161;
    bmrNote = 'Mifflin-St Jeor (1990) female formula';
  }

  const bmr = Math.round(baseBmr + bmrOffset);
  const tdee = Math.round(bmr * activity.factor);

  // Sustainable calorie adjustments
  let calorieTarget = tdee;
  let proteinRatio = 0.2;
  let fatRatio = 0.28;
  const interpretation: string[] = [];

  if (goal === 'healthy_weight_management') {
    // Gentle sustainable deficit (~350 kcal), never below safe floor (1200/1500)
    const floor = sex === 'male' ? 1500 : 1200;
    calorieTarget = Math.max(floor, tdee - 350);
    proteinRatio = 0.24;
    fatRatio = 0.27;
    interpretation.push(
      `A gentle deficit target of ${calorieTarget} kcal/day supports gradual, sustainable weight management without extreme restriction.`
    );
  } else if (goal === 'muscle_building') {
    calorieTarget = tdee + 250;
    proteinRatio = 0.25;
    fatRatio = 0.25;
    interpretation.push(
      `A modest surplus of ${calorieTarget} kcal/day paired with resistance training supports lean muscle development.`
    );
  } else {
    calorieTarget = tdee;
    proteinRatio = 0.2;
    fatRatio = 0.27;
    interpretation.push(
      `Your estimated maintenance energy is approximately ${calorieTarget} kcal/day based on ${activity.label.toLowerCase()}.`
    );
  }

  const proteinG = Math.round((calorieTarget * proteinRatio) / 4);
  const fatG = Math.round((calorieTarget * fatRatio) / 9);
  const remainingCalories = Math.max(0, calorieTarget - proteinG * 4 - fatG * 9);
  const carbsG = Math.round(remainingCalories / 4);

  // Fiber: ~14g per 1000 kcal (IOM standard)
  const fiberG = Math.max(22, Math.round((calorieTarget / 1000) * 14));

  // Hydration: ~33 ml/kg baseline (disabled if user declared prescribed fluid restrictions)
  const computedWaterMl = Math.min(4000, Math.max(1600, Math.round((weightKg * 33) / 50) * 50));
  const waterMl = input.fluidRestriction
    ? null
    : input.customWaterTargetMl && input.customWaterTargetMl > 0
      ? input.customWaterTargetMl
      : computedWaterMl;

  interpretation.push(
    `BMI of ${bmi} kg/m² falls in the WHO standard "${bmiCategory}" band. BMI does not distinguish muscle mass from body fat or regional body composition risk.`
  );
  if (input.fluidRestriction) {
    interpretation.push(
      'Automated hydration recommendations are paused because you indicated a prescribed fluid restriction. Follow your clinician’s fluid guidance.'
    );
  } else if (waterMl) {
    interpretation.push(
      `Daily hydration estimate (~${waterMl} ml) scales with body weight and climate; increase modestly on hot days or during heavy exercise.`
    );
  }

  return {
    eligibleForAdultFormulas: true,
    limitationNote:
      sex === 'unspecified'
        ? 'Because sex was not specified, BMR uses the midpoint between standard male and female Mifflin-St Jeor intercepts. Individual resting energy expenditure may vary by ±10–15%.'
        : 'Individual metabolism varies with body composition, sleep, hormones, and health conditions. Reassess trends over several weeks rather than single days.',
    bmi: {
      value: bmi,
      unit: 'kg/m²',
      category: bmiCategory,
      methodology: 'WHO standard formula: weight (kg) / height (m)²',
    },
    bmr: {
      value: bmr,
      unit: 'kcal/day',
      methodology: bmrNote,
    },
    tdee: {
      value: tdee,
      unit: 'kcal/day',
      activityMultiplier: activity.factor,
      methodology: `BMR × ${activity.factor} (${activity.label})`,
    },
    targets: {
      calories: calorieTarget,
      proteinG,
      carbsG,
      fatG,
      fiberG,
      waterMl,
    },
    units: {
      calories: 'kcal/day',
      proteinG: 'g/day',
      carbsG: 'g/day',
      fatG: 'g/day',
      fiberG: 'g/day',
      waterMl: 'ml/day',
    },
    interpretation,
    disclaimer,
  };
}
