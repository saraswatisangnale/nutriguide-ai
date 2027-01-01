import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Barcode, Camera, Copy, Plus, Search, Star, Trash2 } from 'lucide-react';
import { ConfirmModal } from '../components/ConfirmModal.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest, todayIso } from '../services/api.ts';
import type { FoodItem, FoodLogEntry } from '../types/index.ts';

const MEAL_TYPES: Array<{ id: FoodLogEntry['mealType']; label: string }> = [
  { id: 'breakfast', label: 'Breakfast' },
  { id: 'lunch', label: 'Lunch' },
  { id: 'dinner', label: 'Dinner' },
  { id: 'snacks', label: 'Snacks' },
];

export function FoodDiaryPage() {
  const { showToast } = useToast();
  const [date, setDate] = useState(todayIso());
  const [logs, setLogs] = useState<FoodLogEntry[]>([]);
  const [favorites, setFavorites] = useState<Array<Record<string, unknown>>>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<FoodItem[]>([]);
  const [mealType, setMealType] = useState<FoodLogEntry['mealType']>('breakfast');
  const [quantity, setQuantity] = useState(1);
  const [showManual, setShowManual] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  const [manual, setManual] = useState({
    foodName: '',
    servingLabel: '1 serving',
    calories: 200,
    protein: 8,
    carbs: 28,
    fat: 6,
    fiber: 3,
    estimatedCostInr: 25,
  });

  const loadLogs = useCallback(async () => {
    try {
      const data = await apiRequest<{ logs: FoodLogEntry[]; favorites: Array<Record<string, unknown>> }>(
        `/foods/logs?date=${date}`
      );
      setLogs(data.logs);
      setFavorites(data.favorites);
    } catch (err) {
      showToast('Failed to load food diary', 'error', err instanceof Error ? err.message : undefined);
    }
  }, [date, showToast]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        const res = await apiRequest<{ foods: FoodItem[] }>(
          `/foods/search?q=${encodeURIComponent(searchQuery)}&includeUsda=true&limit=12`
        );
        setSearchResults(res.foods);
      } catch {
        // ignore transient search errors
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const totals = logs.reduce(
    (acc, l) => ({
      calories: acc.calories + l.calories,
      protein: acc.protein + l.protein,
      carbs: acc.carbs + l.carbs,
      fat: acc.fat + l.fat,
      fiber: acc.fiber + l.fiber,
      cost: acc.cost + l.estimatedCostInr,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, cost: 0 }
  );

  const addFromDb = async (food: FoodItem) => {
    const factor = (food.servingGrams / 100) * quantity;
    try {
      await apiRequest('/foods/logs', {
        method: 'POST',
        body: JSON.stringify({
          logDate: date,
          mealType,
          foodName: food.name,
          servingLabel: `${quantity} × ${food.servingLabel}`,
          quantity,
          calories: Math.round(food.calories * factor),
          protein: Math.round(food.protein * factor * 10) / 10,
          carbs: Math.round(food.carbs * factor * 10) / 10,
          fat: Math.round(food.fat * factor * 10) / 10,
          fiber: Math.round(food.fiber * factor * 10) / 10,
          estimatedCostInr: Math.round(food.estimatedCostInr * factor),
          dataSource: food.source,
        }),
      });
      showToast(`Added ${food.name}`, 'success');
      loadLogs();
    } catch (err) {
      showToast('Could not add food', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const addManual = async () => {
    if (!manual.foodName.trim()) {
      showToast('Please enter a food name', 'error');
      return;
    }
    try {
      await apiRequest('/foods/logs', {
        method: 'POST',
        body: JSON.stringify({
          logDate: date,
          mealType,
          ...manual,
          quantity: 1,
          dataSource: 'Manual Entry',
        }),
      });
      showToast('Meal logged', 'success');
      setShowManual(false);
      setManual({ foodName: '', servingLabel: '1 serving', calories: 200, protein: 8, carbs: 28, fat: 6, fiber: 3, estimatedCostInr: 25 });
      loadLogs();
    } catch (err) {
      showToast('Could not save entry', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const toggleFavorite = async (entry: FoodLogEntry) => {
    await apiRequest(`/foods/logs/${entry.id}`, {
      method: 'PUT',
      body: JSON.stringify({ isFavorite: !entry.isFavorite }),
    }).catch(() => {});
    loadLogs();
  };

  const copyPrevDay = async () => {
    try {
      const res = await apiRequest<{ copiedCount: number; fromDate: string }>('/foods/logs/copy-previous', {
        method: 'POST',
        body: JSON.stringify({ targetDate: date }),
      });
      showToast(`Copied ${res.copiedCount} entries from ${res.fromDate}`, 'success');
      loadLogs();
    } catch (err) {
      showToast('Nothing to copy', 'info', err instanceof Error ? err.message : undefined);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    await apiRequest(`/foods/logs/${deleteTarget}`, { method: 'DELETE' }).catch(() => {});
    setDeleteTarget(null);
    showToast('Entry removed', 'info');
    loadLogs();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Food Diary</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Track daily meals from curated IFCT/USDA records, barcode lookup, photo scans, or manual entry.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
          />
          <button
            type="button"
            onClick={copyPrevDay}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Copy className="w-3.5 h-3.5" /> Copy Prev Day
          </button>
          <Link
            to="/food-scanner"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Camera className="w-3.5 h-3.5" /> Photo Scan
          </Link>
          <Link
            to="/barcode"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Barcode className="w-3.5 h-3.5" /> Barcode
          </Link>
        </div>
      </div>

      {/* Daily Totals Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        {[
          ['Calories', `${Math.round(totals.calories)} kcal`],
          ['Protein', `${Math.round(totals.protein * 10) / 10} g`],
          ['Carbs', `${Math.round(totals.carbs * 10) / 10} g`],
          ['Fat', `${Math.round(totals.fat * 10) / 10} g`],
          ['Fiber', `${Math.round(totals.fiber * 10) / 10} g`],
          ['Est. Cost', `₹${Math.round(totals.cost)}`],
        ].map(([label, val]) => (
          <div key={label}>
            <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
            <p className="font-mono text-lg font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">{val}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Search & Add Panel */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900 dark:text-white">Add Food</h3>
            <button
              type="button"
              onClick={() => setShowManual((s) => !s)}
              className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              {showManual ? 'Search Database' : 'Manual Entry'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs text-slate-500 dark:text-slate-400">Meal slot</span>
              <select
                value={mealType}
                onChange={(e) => setMealType(e.target.value as FoodLogEntry['mealType'])}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                {MEAL_TYPES.map((m) => (
                  <option key={m.id} value={m.id}>{m.label}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-slate-500 dark:text-slate-400">Servings</span>
              <input
                type="number"
                min={0.25}
                step={0.25}
                max={10}
                value={quantity}
                onChange={(e) => setQuantity(Math.max(0.25, Number(e.target.value) || 1))}
                className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm tabular-nums"
              />
            </label>
          </div>

          {showManual ? (
            <div className="space-y-3 pt-1">
              <input
                type="text"
                placeholder="Food name (e.g. Homemade Dal Tadka)"
                value={manual.foodName}
                onChange={(e) => setManual({ ...manual, foodName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <label>Calories (kcal)<input type="number" value={manual.calories} onChange={(e) => setManual({ ...manual, calories: Number(e.target.value) || 0 })} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-sm tabular-nums" /></label>
                <label>Protein (g)<input type="number" value={manual.protein} onChange={(e) => setManual({ ...manual, protein: Number(e.target.value) || 0 })} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-sm tabular-nums" /></label>
                <label>Carbs (g)<input type="number" value={manual.carbs} onChange={(e) => setManual({ ...manual, carbs: Number(e.target.value) || 0 })} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-sm tabular-nums" /></label>
                <label>Fat (g)<input type="number" value={manual.fat} onChange={(e) => setManual({ ...manual, fat: Number(e.target.value) || 0 })} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-sm tabular-nums" /></label>
                <label>Fiber (g)<input type="number" value={manual.fiber} onChange={(e) => setManual({ ...manual, fiber: Number(e.target.value) || 0 })} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-sm tabular-nums" /></label>
                <label>Est. Cost (₹)<input type="number" value={manual.estimatedCostInr} onChange={(e) => setManual({ ...manual, estimatedCostInr: Number(e.target.value) || 0 })} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-1.5 text-sm tabular-nums" /></label>
              </div>
              <button
                type="button"
                onClick={addManual}
                className="w-full py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
              >
                Save Manual Entry
              </button>
            </div>
          ) : (
            <>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  placeholder="Search paneer, poha, dal, oats, idli..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent pl-9 pr-3 py-2 text-sm"
                />
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {searchResults.map((f) => {
                  const kcal = Math.round(f.calories * (f.servingGrams / 100) * quantity);
                  return (
                    <div key={f.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{f.name}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                          {f.servingLabel} · {kcal} kcal · {f.source}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => addFromDb(f)}
                        className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 hover:bg-emerald-100 shrink-0"
                        aria-label={`Add ${f.name}`}
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {favorites.length > 0 && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Frequent favorites</p>
              <div className="flex flex-wrap gap-1.5">
                {favorites.slice(0, 5).map((fav) => (
                  <button
                    key={String(fav.foodName)}
                    type="button"
                    onClick={async () => {
                      await apiRequest('/foods/logs', {
                        method: 'POST',
                        body: JSON.stringify({
                          logDate: date,
                          mealType,
                          foodName: fav.foodName,
                          servingLabel: fav.servingLabel || '1 serving',
                          quantity: 1,
                          calories: Number(fav.calories || 0),
                          protein: Number(fav.protein || 0),
                          carbs: Number(fav.carbs || 0),
                          fat: Number(fav.fat || 0),
                          fiber: Number(fav.fiber || 0),
                          estimatedCostInr: Number(fav.estimatedCostInr || 0),
                          dataSource: String(fav.dataSource || 'Favorite'),
                        }),
                      });
                      showToast(`Added ${String(fav.foodName)}`, 'success');
                      loadLogs();
                    }}
                    className="text-xs px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 truncate max-w-full"
                  >
                    + {String(fav.foodName)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Organized Diary Entries */}
        <div className="lg:col-span-7 space-y-4">
          {MEAL_TYPES.map((group) => {
            const items = logs.filter((l) => l.mealType === group.id);
            const gKcal = Math.round(items.reduce((s, i) => s + i.calories, 0));
            return (
              <section key={group.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-semibold text-slate-900 dark:text-white">{group.label}</h3>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">{gKcal} kcal</span>
                </div>
                {items.length === 0 ? (
                  <p className="text-xs text-slate-400 py-2">No entries logged for {group.label.toLowerCase()} yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {items.map((item) => (
                      <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{item.foodName}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {item.servingLabel} · P {item.protein}g · C {item.carbs}g · F {item.fat}g · {item.dataSource}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono text-sm font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                            {Math.round(item.calories)} kcal
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleFavorite(item)}
                            aria-label="Toggle favorite"
                            className={`p-1 ${item.isFavorite ? 'text-amber-500' : 'text-slate-300 dark:text-slate-600 hover:text-amber-500'}`}
                          >
                            <Star className="w-4 h-4" fill={item.isFavorite ? 'currentColor' : 'none'} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item.id)}
                            aria-label={`Delete ${item.foodName}`}
                            className="p-1 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Remove food entry?"
        description="This entry will be removed from your daily nutrition totals."
        confirmLabel="Remove"
        destructive
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
