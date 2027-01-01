import { useCallback, useEffect, useRef, useState } from 'react';
import { Bookmark, ChefHat, Plus, Printer, Trash2 } from 'lucide-react';
import { EmptyState } from '../components/EmptyState.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest, todayIso } from '../services/api.ts';
import type { Recipe } from '../types/index.ts';

export function RecipeGeneratorPage() {
  const { showToast } = useToast();
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [ingredients, setIngredients] = useState('potatoes, tomatoes, rice, moong dal');
  const [cuisine, setCuisine] = useState('Indian');
  const [maxTimeMins, setMaxTimeMins] = useState(30);
  const [budgetInr, setBudgetInr] = useState(120);
  const [servings, setServings] = useState(2);
  const [nutritionFocus, setNutritionFocus] = useState('High protein and budget-friendly');
  const [generating, setGenerating] = useState(false);
  const [active, setActive] = useState<Recipe | null>(null);
  const [scale, setScale] = useState(1);
  const generationController = useRef<AbortController | null>(null);

  const loadRecipes = useCallback(async () => {
    try {
      const res = await apiRequest<{ recipes: Recipe[] }>('/planning/recipes');
      setRecipes(res.recipes);
      if (res.recipes.length > 0 && !active) setActive(res.recipes[0]);
    } catch {
      // ignore
    }
  }, [active]);

  useEffect(() => {
    loadRecipes();
  }, [loadRecipes]);

  const generate = async () => {
    const controller = new AbortController();
    generationController.current = controller;
    setGenerating(true);
    try {
      const res = await apiRequest<{ recipe: Recipe }>('/ai/generate-recipe', {
        method: 'POST',
        body: JSON.stringify({ ingredients, cuisine, maxTimeMins, budgetInr, servings, nutritionFocus }),
        signal: controller.signal,
      });
      setRecipes((prev) => [res.recipe, ...prev]);
      setActive(res.recipe);
      setScale(1);
      showToast(`Generated "${res.recipe.name}"`, 'success');
    } catch (err) {
      if (!controller.signal.aborted) {
        showToast('Could not generate recipe', 'error', err instanceof Error ? err.message : undefined);
      }
    } finally {
      setGenerating(false);
      generationController.current = null;
    }
  };

  const cancelGeneration = () => generationController.current?.abort();

  const toggleSave = async (r: Recipe) => {
    await apiRequest(`/planning/recipes/${r.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isSaved: !r.isSaved }),
    }).catch(() => {});
    setRecipes((prev) => prev.map((x) => (x.id === r.id ? { ...x, isSaved: !x.isSaved } : x)));
    if (active?.id === r.id) setActive({ ...active, isSaved: !active.isSaved });
  };

  const remove = async (id: string) => {
    await apiRequest(`/planning/recipes/${id}`, { method: 'DELETE' }).catch(() => {});
    const next = recipes.filter((r) => r.id !== id);
    setRecipes(next);
    if (active?.id === id) setActive(next[0] || null);
  };

  const logRecipe = async (r: Recipe) => {
    await apiRequest('/foods/logs', {
      method: 'POST',
      body: JSON.stringify({
        logDate: todayIso(),
        mealType: 'lunch',
        foodName: r.name,
        servingLabel: '1 serving',
        quantity: 1,
        calories: r.caloriesPerServing,
        protein: r.proteinG,
        carbs: r.carbsG,
        fat: r.fatG,
        fiber: r.fiberG,
        estimatedCostInr: Math.round(r.estimatedCostInr / Math.max(1, r.servings)),
        dataSource: r.source,
      }),
    });
    showToast(`Added "${r.name}" to Food Diary`, 'success');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">AI Recipe Generator</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Turn ingredients already at home into affordable, practical recipes tailored to your cooking time and nutrition focus.
        </p>
      </div>

      <section className="no-print rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <label className="md:col-span-6 text-xs font-medium text-slate-600 dark:text-slate-400">
            Available ingredients
            <input
              type="text"
              value={ingredients}
              onChange={(e) => setIngredients(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </label>
          <label className="md:col-span-3 text-xs font-medium text-slate-600 dark:text-slate-400">
            Cuisine
            <select
              value={cuisine}
              onChange={(e) => setCuisine(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white"
            >
              <option>Indian</option>
              <option>South Indian</option>
              <option>Maharashtrian</option>
              <option>Gujarati</option>
              <option>Punjabi</option>
              <option>Bengali</option>
              <option>Rajasthani</option>
              <option>Continental</option>
            </select>
          </label>
          <label className="md:col-span-3 text-xs font-medium text-slate-600 dark:text-slate-400">
            Nutrition focus
            <input
              type="text"
              value={nutritionFocus}
              onChange={(e) => setNutritionFocus(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </label>
          <label className="md:col-span-3 text-xs font-medium text-slate-600 dark:text-slate-400">
            Max time (min)
            <input type="number" min={5} max={180} value={maxTimeMins} onChange={(e) => setMaxTimeMins(Number(e.target.value) || 30)} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-white" />
          </label>
          <label className="md:col-span-3 text-xs font-medium text-slate-600 dark:text-slate-400">
            Budget (₹ total)
            <input type="number" min={20} max={2000} value={budgetInr} onChange={(e) => setBudgetInr(Number(e.target.value) || 120)} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-white" />
          </label>
          <label className="md:col-span-2 text-xs font-medium text-slate-600 dark:text-slate-400">
            Servings
            <input type="number" min={1} max={10} value={servings} onChange={(e) => setServings(Number(e.target.value) || 2)} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-white" />
          </label>
          <div className="md:col-span-4 flex items-end">
            <button
              type="button"
              onClick={generating ? cancelGeneration : generate}
              className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60"
            >
              {generating ? 'Cancel Recipe Generation' : 'Generate Recipe'}
            </button>
          </div>
        </div>
      </section>

      {recipes.length === 0 ? (
        <EmptyState
          icon={ChefHat}
          title="No generated recipes yet"
          description="List the ingredients you have on hand and generate a step-by-step recipe with nutrition estimates and substitutions."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <aside className="no-print lg:col-span-4 space-y-2">
            {recipes.map((r) => (
              <div
                key={r.id}
                onClick={() => {
                  setActive(r);
                  setScale(1);
                }}
                className={`p-3.5 rounded-xl border cursor-pointer transition-colors ${
                  active?.id === r.id
                    ? 'border-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{r.name}</p>
                  <button type="button" onClick={(e) => { e.stopPropagation(); remove(r.id); }} aria-label="Delete recipe" className="text-slate-400 hover:text-rose-600">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                  {r.cuisine} · {r.prepTimeMins + r.cookTimeMins} min · {r.caloriesPerServing} kcal/serv
                </p>
              </div>
            ))}
          </aside>

          {active && (
            <article className="print-card lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white">{active.name}</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{active.description}</p>
                  <p className="text-xs text-slate-500 mt-1.5 tabular-nums">
                    {active.cuisine} · Prep {active.prepTimeMins}m · Cook {active.cookTimeMins}m · Est. ₹{Math.round(active.estimatedCostInr * scale)} total · {active.source}
                  </p>
                </div>
                <div className="no-print flex items-center gap-2 shrink-0">
                  <button type="button" onClick={() => toggleSave(active)} className={`p-2 rounded-lg border ${active.isSaved ? 'border-amber-400 text-amber-500' : 'border-slate-300 dark:border-slate-700 text-slate-500'}`} aria-label="Save favorite">
                    <Bookmark className="w-4 h-4" fill={active.isSaved ? 'currentColor' : 'none'} />
                  </button>
                  <button type="button" onClick={() => logRecipe(active)} className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold">
                    <Plus className="w-3.5 h-3.5" /> Log Serving
                  </button>
                  <button type="button" onClick={() => window.print()} className="p-2 rounded-lg border border-slate-300 dark:border-slate-700" aria-label="Print recipe">
                    <Printer className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs font-mono tabular-nums">
                <span>{active.caloriesPerServing} kcal / serving</span>
                <span>Protein {active.proteinG}g</span>
                <span>Carbs {active.carbsG}g</span>
                <span>Fat {active.fatG}g</span>
                <span>Fiber {active.fiberG}g</span>
                <label className="no-print ml-auto flex items-center gap-2 font-sans">
                  Scale batch:
                  <select value={scale} onChange={(e) => setScale(Number(e.target.value))} className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs">
                    <option value={0.5}>0.5×</option>
                    <option value={1}>1× ({active.servings} servings)</option>
                    <option value={2}>2× ({active.servings * 2} servings)</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                <div className="md:col-span-5">
                  <h4 className="font-semibold text-sm text-slate-900 dark:text-white mb-2">Ingredients</h4>
                  <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                    {active.ingredients.map((ing, i) => (
                      <li key={i} className="flex justify-between gap-2 text-xs pb-1.5 border-b border-slate-100 dark:border-slate-800">
                        <span>{ing.name}</span>
                        <span className="text-slate-500 shrink-0">{ing.quantity}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="md:col-span-7">
                  <h4 className="font-semibold text-sm text-slate-900 dark:text-white mb-2">Instructions</h4>
                  <ol className="space-y-2 text-xs text-slate-700 dark:text-slate-300 list-decimal pl-4 leading-relaxed">
                    {active.instructions.map((st, i) => <li key={i}>{st}</li>)}
                  </ol>
                </div>
              </div>

              {active.substitutions.length > 0 && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                  <strong className="text-slate-900 dark:text-white">Substitutions:</strong> {active.substitutions.join(' · ')}
                </div>
              )}
            </article>
          )}
        </div>
      )}
    </div>
  );
}
