import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { IndianRupee } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest } from '../services/api.ts';

const AFFORDABLE_PROTEINS = [
  { name: 'Soya Chunks (Dry, 100g)', protein: 52, estInr: 18, note: 'Lowest cost per gram of protein' },
  { name: 'Roasted Chana Sattu (100g)', protein: 21.5, estInr: 18, note: 'Great for quick student drinks' },
  { name: 'Roasted Peanuts (100g)', protein: 25.8, estInr: 20, note: 'Calorie-dense snack with healthy fats' },
  { name: 'Boiled Eggs (2 eggs, 100g)', protein: 12.6, estInr: 15, note: 'Complete protein source' },
  { name: 'Yellow Moong Dal (100g cooked)', protein: 7.0, estInr: 14, note: 'Easy to digest everyday staple' },
  { name: 'Red Masoor Dal (100g cooked)', protein: 9.0, estInr: 14, note: 'High fiber and iron' },
];

export function BudgetPlannerPage() {
  const { profile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [dailyBudget, setDailyBudget] = useState(profile?.dailyBudgetInr || 150);
  const [notes, setNotes] = useState('Focus on affordable Indian home-cooked staples for students.');
  const [generating, setGenerating] = useState(false);
  const generationController = useRef<AbortController | null>(null);

  const weeklyBudget = dailyBudget * 7;
  const perMeal = Math.round(dailyBudget / Math.max(1, profile?.mealsPerDay || 4));
  const lowBudgetWarning = dailyBudget < 100;

  const generateBudgetPlan = async () => {
    const controller = new AbortController();
    generationController.current = controller;
    setGenerating(true);
    try {
      await apiRequest('/ai/generate-meal-plan', {
        method: 'POST',
        body: JSON.stringify({
          planType: 'budget',
          dailyBudgetInr: dailyBudget,
          customNotes: notes,
        }),
        signal: controller.signal,
      });
      showToast('Budget meal plan created', 'success');
      navigate('/diet-plan');
    } catch (err) {
      if (!controller.signal.aborted) {
        showToast('Could not generate budget plan', 'error', err instanceof Error ? err.message : undefined);
      }
    } finally {
      setGenerating(false);
      generationController.current = null;
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Budget-Friendly Nutrition Planner</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Plan balanced Indian meals within a practical daily and weekly food budget in Indian Rupees (₹).
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div>
            <p className="text-xs font-medium text-slate-500 mb-2">Choose daily food budget (₹ INR)</p>
            <div className="flex flex-wrap gap-2">
              {[100, 150, 200, 300].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setDailyBudget(amt)}
                  className={`px-4 py-2 rounded-lg border text-sm font-mono font-semibold tabular-nums transition-colors ${dailyBudget === amt ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200' : 'border-slate-300 dark:border-slate-700'}`}
                >
                  ₹{amt}
                </button>
              ))}
              <div className="relative flex-1 min-w-[120px]">
                <IndianRupee className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="number"
                  min={40}
                  max={5000}
                  value={dailyBudget}
                  onChange={(e) => setDailyBudget(Math.max(40, Number(e.target.value) || 150))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent pl-8 pr-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 py-4 border-y border-slate-100 dark:border-slate-800">
            <div>
              <p className="text-xs text-slate-500">Daily</p>
              <p className="font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums">₹{dailyBudget}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Weekly</p>
              <p className="font-mono text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">₹{weeklyBudget}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Avg / meal</p>
              <p className="font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums">₹{perMeal}</p>
            </div>
          </div>

          {lowBudgetWarning && (
            <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 rounded-lg p-3">
              A budget below ₹100/day makes meeting full adult protein and micronutrient requirements challenging with retail prices. Plans will focus on staples (dal, rice, poha, sattu, soya) and note any nutritional limitations honestly.
            </p>
          )}

          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
            Household / hostel cooking notes
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </label>

          <button
            type="button"
            onClick={generating ? () => generationController.current?.abort() : generateBudgetPlan}
            className="w-full py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60"
          >
            {generating ? 'Cancel Budget Plan' : `Generate ₹${dailyBudget}/Day Meal Plan`}
          </button>
        </div>

        <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h3 className="font-semibold text-slate-900 dark:text-white mb-1">Affordable Indian Protein Staples</h3>
          <p className="text-xs text-slate-500 mb-4">Approximate retail reference prices (estimates only, vary by city and brand).</p>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="py-2 text-left font-medium">Food</th>
                  <th className="py-2 text-right font-medium">Protein</th>
                  <th className="py-2 text-right font-medium">Est. Price</th>
                  <th className="py-2 pl-3 text-left font-medium">Best Use</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {AFFORDABLE_PROTEINS.map((p) => (
                  <tr key={p.name}>
                    <td className="py-2.5 font-medium text-slate-900 dark:text-white">{p.name}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{p.protein}g</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">₹{p.estInr}</td>
                    <td className="py-2.5 pl-3 text-slate-500">{p.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
