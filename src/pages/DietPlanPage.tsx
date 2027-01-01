import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Printer,
  RefreshCw,
  ShoppingCart,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { EmptyState } from '../components/EmptyState.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest, todayIso } from '../services/api.ts';
import type { MealPlan, MealPlanItem } from '../types/index.ts';

export function DietPlanPage() {
  const { profile } = useAuth();
  const { showToast } = useToast();
  const [plans, setPlans] = useState<MealPlan[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [planType, setPlanType] = useState('indian-balanced');
  const [budget, setBudget] = useState(profile?.dailyBudgetInr || 200);
  const [customNotes, setCustomNotes] = useState('');
  const [generating, setGenerating] = useState(false);
  const [regenItemId, setRegenItemId] = useState<string | null>(null);
  const [safetyWarnings, setSafetyWarnings] = useState<string[]>([]);
  const [dayFilter, setDayFilter] = useState(1);
  const generationController = useRef<AbortController | null>(null);
  const regenerationController = useRef<AbortController | null>(null);

  const loadPlans = useCallback(async () => {
    try {
      const data = await apiRequest<{ mealPlans: MealPlan[] }>('/planning/meal-plans');
      setPlans(data.mealPlans);
      if (data.mealPlans.length > 0 && !selectedId) {
        setSelectedId(data.mealPlans[0].id);
      }
    } catch {
      // ignore
    }
  }, [selectedId]);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  const activePlan = plans.find((p) => p.id === selectedId) || plans[0] || null;
  const daysAvailable = activePlan
    ? Array.from(new Set(activePlan.items.map((i) => i.dayNumber))).sort((a, b) => a - b)
    : [1];

  const handleGenerate = async () => {
    const controller = new AbortController();
    generationController.current = controller;
    setGenerating(true);
    setSafetyWarnings([]);
    try {
      const res = await apiRequest<{ mealPlan: MealPlan; safetyWarnings: string[]; providerUsed: string }>(
        '/ai/generate-meal-plan',
        {
          method: 'POST',
          body: JSON.stringify({ planType, dailyBudgetInr: budget, customNotes }),
          signal: controller.signal,
        }
      );
      setSafetyWarnings(res.safetyWarnings || []);
      setPlans((prev) => [res.mealPlan, ...prev]);
      setSelectedId(res.mealPlan.id);
      setDayFilter(1);
      const providerName = res.providerUsed === 'groq' ? 'Groq' : res.providerUsed === 'grok' ? 'xAI Grok' : 'Google Gemini';
      showToast('Meal plan generated', 'success', `Created via ${providerName}`);
    } catch (err) {
      if (!controller.signal.aborted) {
        showToast('Could not generate meal plan', 'error', err instanceof Error ? err.message : undefined);
      }
    } finally {
      setGenerating(false);
      generationController.current = null;
    }
  };

  const cancelGeneration = () => generationController.current?.abort();

  const regenerateMeal = async (itemId: string) => {
    const controller = new AbortController();
    regenerationController.current = controller;
    setRegenItemId(itemId);
    try {
      await apiRequest('/ai/regenerate-meal', {
        method: 'POST',
        body: JSON.stringify({ mealItemId: itemId }),
        signal: controller.signal,
      });
      await loadPlans();
      showToast('Meal updated', 'success');
    } catch (err) {
      if (!controller.signal.aborted) {
        showToast('Could not regenerate meal', 'error', err instanceof Error ? err.message : undefined);
      }
    } finally {
      setRegenItemId(null);
      regenerationController.current = null;
    }
  };

  const toggleConsumed = async (item: MealPlanItem) => {
    await apiRequest(`/planning/meal-plan-items/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isConsumed: !item.isConsumed }),
    }).catch(() => {});
    loadPlans();
  };

  const logToDiary = async (item: MealPlanItem) => {
    const mealMap: Record<string, 'breakfast' | 'lunch' | 'dinner' | 'snacks'> = {
      breakfast: 'breakfast',
      mid_morning: 'snacks',
      lunch: 'lunch',
      evening_snack: 'snacks',
      dinner: 'dinner',
    };
    try {
      await apiRequest('/foods/logs', {
        method: 'POST',
        body: JSON.stringify({
          logDate: todayIso(),
          mealType: mealMap[item.mealCategory] || 'snacks',
          foodName: item.mealName,
          servingLabel: item.portionSize || '1 serving',
          quantity: 1,
          calories: item.calories,
          protein: item.protein,
          carbs: item.carbs,
          fat: item.fat,
          fiber: item.fiber,
          estimatedCostInr: item.estimatedCostInr,
          dataSource: 'Meal Plan Estimate',
        }),
      });
      await apiRequest(`/planning/meal-plan-items/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isConsumed: true }),
      });
      loadPlans();
      showToast(`Logged "${item.mealName}" to Food Diary`, 'success');
    } catch (err) {
      showToast('Could not log meal', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const buildGroceryList = async () => {
    if (!activePlan) return;
    try {
      const res = await apiRequest<{ itemCount: number; title: string }>('/planning/grocery-lists/from-meal-plan', {
        method: 'POST',
        body: JSON.stringify({ mealPlanId: activePlan.id, excludePantry: true }),
      });
      showToast('Grocery list created', 'success', `${res.itemCount} items added (excluding pantry items).`);
    } catch (err) {
      showToast('Could not create grocery list', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const deletePlan = async (id: string) => {
    await apiRequest(`/planning/meal-plans/${id}`, { method: 'DELETE' }).catch(() => {});
    const next = plans.filter((p) => p.id !== id);
    setPlans(next);
    setSelectedId(next[0]?.id || null);
    showToast('Meal plan deleted', 'info');
  };

  const dayItems = activePlan ? activePlan.items.filter((i) => i.dayNumber === dayFilter) : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Personalized Diet Plan</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Generate allergy-checked 1-day or 7-day plans tailored to your goals, cuisines, and budget in ₹ INR.
          </p>
        </div>
        {activePlan && (
          <div className="no-print flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={buildGroceryList}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ShoppingCart className="w-3.5 h-3.5" /> Generate Grocery List
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Printer className="w-3.5 h-3.5" /> Print / PDF
            </button>
          </div>
        )}
      </div>

      {/* Generator Form */}
      <section className="no-print rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
          <label className="lg:col-span-3 text-xs font-medium text-slate-600 dark:text-slate-400">
            Plan type
            <select
              value={planType}
              onChange={(e) => setPlanType(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white"
            >
              <option value="indian-balanced">Balanced Indian</option>
              <option value="1-day">One-Day Plan</option>
              <option value="7-day">Seven-Day Plan</option>
              <option value="high-protein">High-Protein Plan</option>
              <option value="vegetarian">Vegetarian Plan</option>
              <option value="budget">Budget-Friendly Plan</option>
            </select>
          </label>
          <label className="lg:col-span-2 text-xs font-medium text-slate-600 dark:text-slate-400">
            Daily budget (₹)
            <input
              type="number"
              min={50}
              max={5000}
              value={budget}
              onChange={(e) => setBudget(Number(e.target.value) || 200)}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-white"
            />
          </label>
          <label className="lg:col-span-4 text-xs font-medium text-slate-600 dark:text-slate-400">
            Preferences / notes (optional)
            <input
              type="text"
              value={customNotes}
              onChange={(e) => setCustomNotes(e.target.value)}
              placeholder="e.g. No onion garlic, quick tiffin lunch"
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </label>
          <div className="lg:col-span-3">
            <button
              type="button"
              onClick={generating ? cancelGeneration : handleGenerate}
              className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap"
            >
              {generating ? 'Cancel Plan Generation' : 'Generate New Plan'}
            </button>
          </div>
        </div>
      </section>

      {safetyWarnings.length > 0 && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-4 text-xs text-amber-900 dark:text-amber-200 space-y-1">
          <p className="font-semibold">Dietary conflict check flagged items to review:</p>
          <ul className="list-disc pl-4 space-y-0.5">
            {safetyWarnings.map((w, i) => <li key={i}>{w}</li>)}
          </ul>
        </div>
      )}

      {/* Saved plans switcher */}
      {plans.length > 1 && (
        <div className="no-print flex flex-wrap gap-2">
          {plans.map((p) => (
            <div key={p.id} className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  setSelectedId(p.id);
                  setDayFilter(1);
                }}
                className={`px-3 py-1.5 text-xs font-medium ${activePlan?.id === p.id ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200' : 'text-slate-600 dark:text-slate-300'}`}
              >
                {p.title}
              </button>
              <button
                type="button"
                onClick={() => deletePlan(p.id)}
                aria-label={`Delete ${p.title}`}
                className="px-2 py-1.5 text-slate-400 hover:text-rose-600 border-l border-slate-200 dark:border-slate-700"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {!activePlan ? (
        <EmptyState
          icon={UtensilsCrossed}
          title="No meal plans saved yet"
          description="Use the generator above to build a structured diet plan tailored to your preferences and daily INR budget."
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">{activePlan.title}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {activePlan.dietarySummary} · Target ~{Math.round(activePlan.targetCalories)} kcal · Est. ₹{Math.round(activePlan.totalEstimatedCostInr)} total (estimate)
              </p>
              {activePlan.notes && (
                <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">{activePlan.notes}</p>
              )}
            </div>
            {daysAvailable.length > 1 && (
              <div className="no-print flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
                {daysAvailable.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDayFilter(d)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium ${dayFilter === d ? 'bg-white dark:bg-slate-900 shadow-xs' : 'text-slate-600 dark:text-slate-400'}`}
                  >
                    Day {d}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {dayItems.map((item) => (
              <article
                key={item.id}
                className="print-card rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 capitalize">
                        {item.mealCategory.replace(/_/g, ' ')}
                      </p>
                      <h4 className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">{item.mealName}</h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleConsumed(item)}
                      aria-label="Mark meal consumed"
                      className="no-print text-emerald-600 dark:text-emerald-400 shrink-0"
                    >
                      {item.isConsumed ? <CheckCircle2 className="w-5 h-5" /> : <Circle className="w-5 h-5 text-slate-300 dark:text-slate-600" />}
                    </button>
                  </div>

                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                    <span className="font-medium text-slate-800 dark:text-slate-200">Portion:</span> {item.portionSize} ·{' '}
                    <span className="font-mono tabular-nums">Est. ₹{item.estimatedCostInr}</span>
                  </p>
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
                    {item.foodItems.join(', ')}
                  </p>

                  <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                    <span>{item.calories} kcal</span>
                    <span>P {item.protein}g</span>
                    <span>C {item.carbs}g</span>
                    <span>F {item.fat}g</span>
                    <span>Fiber {item.fiber}g</span>
                  </div>

                  {item.instructions && (
                    <p className="mt-3 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{item.instructions}</p>
                  )}
                  {item.alternatives?.length > 0 && (
                    <p className="mt-2 text-[11px] text-slate-500">
                      Alternatives: {item.alternatives.join(' / ')}
                    </p>
                  )}
                </div>

                <div className="no-print mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => logToDiary(item)}
                    className="flex-1 py-1.5 text-xs font-medium rounded-lg bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200 hover:bg-emerald-100"
                  >
                    Add to Diary
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(regenItemId && regenItemId !== item.id)}
                    onClick={() => regenItemId === item.id ? regenerationController.current?.abort() : regenerateMeal(item.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3 h-3 ${regenItemId === item.id ? 'animate-spin' : ''}`} />
                    {regenItemId === item.id ? 'Cancel' : 'Swap'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
