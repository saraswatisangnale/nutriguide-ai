import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest } from '../services/api.ts';
import type { UserProfile } from '../types/index.ts';

const DIET_OPTIONS = [
  { id: 'vegetarian', label: 'Vegetarian' },
  { id: 'vegan', label: 'Vegan' },
  { id: 'eggetarian', label: 'Eggetarian' },
  { id: 'non_vegetarian', label: 'Non-vegetarian' },
  { id: 'jain', label: 'Jain' },
  { id: 'gluten_free', label: 'Gluten-free' },
  { id: 'lactose_free', label: 'Lactose-free' },
];

const CUISINE_OPTIONS = [
  'North Indian',
  'South Indian',
  'Maharashtrian',
  'Gujarati',
  'Punjabi',
  'Bengali',
  'Rajasthani',
  'Continental',
  'East Asian',
];

const GOALS = [
  { id: 'healthy_weight_management', label: 'Healthy weight management' },
  { id: 'muscle_building', label: 'Muscle building' },
  { id: 'weight_maintenance', label: 'Weight maintenance' },
  { id: 'improved_nutrition', label: 'Improved nutrition' },
  { id: 'general_fitness', label: 'General fitness' },
  { id: 'improved_eating_habits', label: 'Improved eating habits' },
];

const STEPS = [
  'Personal Information',
  'Lifestyle',
  'Fitness Goals',
  'Dietary Preferences',
  'Health Considerations',
  'Meal Preferences',
];

export function OnboardingPage() {
  const { user, profile, updateLocalProfile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState<UserProfile>({
    fullName: profile?.fullName || user?.fullName || '',
    age: profile?.age ?? 22,
    heightCm: profile?.heightCm ?? 170,
    weightKg: profile?.weightKg ?? 68,
    targetWeightKg: profile?.targetWeightKg ?? 68,
    sex: profile?.sex || 'unspecified',
    activityLevel: profile?.activityLevel || 'moderately_active',
    occupationType: profile?.occupationType || '',
    exerciseFrequency: profile?.exerciseFrequency || '3-4 days/week',
    fitnessGoal: profile?.fitnessGoal || 'improved_nutrition',
    preferredCuisines: profile?.preferredCuisines?.length ? profile.preferredCuisines : ['South Indian', 'Maharashtrian'],
    mealsPerDay: profile?.mealsPerDay ?? 4,
    dailyBudgetInr: profile?.dailyBudgetInr ?? 200,
    cookingTimeMins: profile?.cookingTimeMins ?? 30,
    favoriteFoods: profile?.favoriteFoods || '',
    dislikedFoods: profile?.dislikedFoods || '',
    fluidRestriction: Boolean(profile?.fluidRestriction),
    customWaterTargetMl: profile?.customWaterTargetMl ?? null,
    dietaryPreferences: profile?.dietaryPreferences || [],
    allergies: profile?.allergies || [],
    intolerances: profile?.intolerances || [],
    medicalNotes: profile?.medicalNotes || '',
    foodsToAvoid: profile?.foodsToAvoid || '',
  });

  const [allergyText, setAllergyText] = useState((profile?.allergies || []).join(', '));
  const [intoleranceText, setIntoleranceText] = useState((profile?.intolerances || []).join(', '));

  const toggleInArray = (arr: string[], value: string) =>
    arr.includes(value) ? arr.filter((x) => x !== value) : [...arr, value];

  const handleFinish = async () => {
    setSaving(true);
    try {
      const payload = {
        ...form,
        allergies: allergyText.split(',').map((s) => s.trim()).filter(Boolean),
        intolerances: intoleranceText.split(',').map((s) => s.trim()).filter(Boolean),
        onboardingCompleted: true,
      };
      const res = await apiRequest<{ profile: UserProfile }>('/profile', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      updateLocalProfile(res.profile, true);
      showToast('Profile saved', 'success', 'Your personalized dashboard and targets are ready.');
      navigate('/dashboard');
    } catch (err) {
      showToast('Could not save profile', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAF9] dark:bg-[#111827] py-8 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <BrandLogo />
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
            Step {step + 1} of {STEPS.length}
          </span>
        </div>

        {/* Progress bar */}
        <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden mb-8">
          <div
            className="h-full bg-emerald-600 transition-all duration-200"
            style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
          />
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8">
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">{STEPS[step]}</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            You can edit any of these answers later from your Profile page.
          </p>

          <div className="mt-6 space-y-5">
            {step === 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="sm:col-span-2 block">
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Full name</span>
                  <input
                    type="text"
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Age (years)</span>
                  <input
                    type="number"
                    min={5}
                    max={120}
                    value={form.age ?? ''}
                    onChange={(e) => setForm({ ...form, age: e.target.value ? Number(e.target.value) : null })}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Sex (for metabolic formulas)</span>
                  <select
                    value={form.sex}
                    onChange={(e) => setForm({ ...form, sex: e.target.value })}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm"
                  >
                    <option value="unspecified">Prefer not to specify</option>
                    <option value="female">Female</option>
                    <option value="male">Male</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Height (cm)</span>
                  <input
                    type="number"
                    min={50}
                    max={250}
                    value={form.heightCm ?? ''}
                    onChange={(e) => setForm({ ...form, heightCm: e.target.value ? Number(e.target.value) : null })}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Weight (kg)</span>
                  <input
                    type="number"
                    step="0.1"
                    min={15}
                    max={300}
                    value={form.weightKg ?? ''}
                    onChange={(e) => setForm({ ...form, weightKg: e.target.value ? Number(e.target.value) : null })}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm tabular-nums"
                  />
                </label>
                {form.age !== null && form.age < 18 && (
                  <p className="sm:col-span-2 text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 rounded-lg p-3">
                    Because you entered an age under 18, NutriGuide AI disables adult BMI/BMR/weight-loss calorie deficit targets and focuses solely on balanced nutrition education.
                  </p>
                )}
              </div>
            )}

            {step === 1 && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-2.5">
                  {[
                    ['sedentary', 'Sedentary', 'Little or no structured exercise'],
                    ['lightly_active', 'Lightly active', 'Light exercise 1–3 days/week'],
                    ['moderately_active', 'Moderately active', 'Moderate exercise 3–5 days/week'],
                    ['very_active', 'Very active', 'Hard exercise 6–7 days/week'],
                    ['extremely_active', 'Extremely active', 'Physical job or intense daily training'],
                  ].map(([id, title, desc]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setForm({ ...form, activityLevel: id })}
                      className={`text-left px-4 py-3 rounded-xl border transition-colors ${
                        form.activityLevel === id
                          ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{desc}</p>
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <label className="block">
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Occupation / lifestyle</span>
                    <input
                      type="text"
                      value={form.occupationType}
                      onChange={(e) => setForm({ ...form, occupationType: e.target.value })}
                      placeholder="e.g. College student, Desk job"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
                    />
                  </label>
                  <label className="block">
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Exercise frequency</span>
                    <input
                      type="text"
                      value={form.exerciseFrequency}
                      onChange={(e) => setForm({ ...form, exerciseFrequency: e.target.value })}
                      placeholder="e.g. 4 days/week"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
                    />
                  </label>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {GOALS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setForm({ ...form, fitnessGoal: g.id })}
                    className={`flex items-center justify-between gap-2 text-left px-4 py-3.5 rounded-xl border transition-colors ${
                      form.fitnessGoal === g.id
                        ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                        : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <span className="text-sm font-medium">{g.label}</span>
                    {form.fitnessGoal === g.id && <Check className="w-4 h-4 text-emerald-600 shrink-0" />}
                  </button>
                ))}
              </div>
            )}

            {step === 3 && (
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">Select all compatible preferences.</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {DIET_OPTIONS.map((d) => {
                    const active = form.dietaryPreferences.includes(d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() =>
                          setForm({ ...form, dietaryPreferences: toggleInArray(form.dietaryPreferences, d.id) })
                        }
                        className={`px-3.5 py-3 rounded-xl border text-sm font-medium transition-colors ${
                          active
                            ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                            : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="space-y-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  All fields below are optional. Declared allergies are checked during AI meal generation.
                </p>
                <label className="block">
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Food allergies (comma-separated)</span>
                  <input
                    type="text"
                    value={allergyText}
                    onChange={(e) => setAllergyText(e.target.value)}
                    placeholder="e.g. peanuts, tree nuts, shellfish"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Food intolerances</span>
                  <input
                    type="text"
                    value={intoleranceText}
                    onChange={(e) => setIntoleranceText(e.target.value)}
                    placeholder="e.g. lactose, gluten"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Foods to avoid</span>
                  <input
                    type="text"
                    value={form.foodsToAvoid}
                    onChange={(e) => setForm({ ...form, foodsToAvoid: e.target.value })}
                    placeholder="e.g. mushrooms, eggplant"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Relevant medical considerations (optional)</span>
                  <textarea
                    rows={2}
                    value={form.medicalNotes}
                    onChange={(e) => setForm({ ...form, medicalNotes: e.target.value })}
                    placeholder="For diabetes, kidney disease, or pregnancy, always consult a qualified clinician."
                    className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
                  />
                </label>
                <label className="flex items-start gap-2.5 pt-1 text-sm text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={form.fluidRestriction}
                    onChange={(e) => setForm({ ...form, fluidRestriction: e.target.checked })}
                    className="mt-1 rounded border-slate-300 text-emerald-600"
                  />
                  <span>I have a prescribed fluid restriction (disable automated hydration targets)</span>
                </label>
              </div>
            )}

            {step === 5 && (
              <div className="space-y-4">
                <div>
                  <span className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Preferred cuisines</span>
                  <div className="flex flex-wrap gap-2">
                    {CUISINE_OPTIONS.map((c) => {
                      const active = form.preferredCuisines.includes(c);
                      return (
                        <button
                          key={c}
                          type="button"
                          onClick={() =>
                            setForm({ ...form, preferredCuisines: toggleInArray(form.preferredCuisines, c) })
                          }
                          className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                            active
                              ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                              : 'border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {c}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="block">
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Meals per day</span>
                    <input
                      type="number"
                      min={2}
                      max={8}
                      value={form.mealsPerDay}
                      onChange={(e) => setForm({ ...form, mealsPerDay: Number(e.target.value) || 4 })}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm tabular-nums"
                    />
                  </label>
                  <label className="block">
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Daily budget (₹)</span>
                    <input
                      type="number"
                      min={50}
                      max={5000}
                      value={form.dailyBudgetInr}
                      onChange={(e) => setForm({ ...form, dailyBudgetInr: Number(e.target.value) || 200 })}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm tabular-nums"
                    />
                  </label>
                  <label className="block">
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Cooking time (min)</span>
                    <input
                      type="number"
                      min={5}
                      max={180}
                      value={form.cookingTimeMins}
                      onChange={(e) => setForm({ ...form, cookingTimeMins: Number(e.target.value) || 30 })}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm tabular-nums"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block">
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Favorite foods</span>
                    <input
                      type="text"
                      value={form.favoriteFoods}
                      onChange={(e) => setForm({ ...form, favoriteFoods: e.target.value })}
                      placeholder="e.g. Paneer, poha, dal khichdi"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
                    />
                  </label>
                  <label className="block">
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Disliked foods</span>
                    <input
                      type="text"
                      value={form.dislikedFoods}
                      onChange={(e) => setForm({ ...form, dislikedFoods: e.target.value })}
                      placeholder="e.g. Bitter gourd"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>

          <div className="mt-8 pt-5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <button
              type="button"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 disabled:opacity-40"
            >
              <ArrowLeft className="w-4 h-4" /> Back
            </button>

            {step < STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => s + 1)}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
              >
                Continue <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={handleFinish}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Complete Setup'} <Check className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
