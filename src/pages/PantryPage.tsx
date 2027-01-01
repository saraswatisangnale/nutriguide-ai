import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ChefHat, Plus, Trash2 } from 'lucide-react';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest, todayIso } from '../services/api.ts';
import type { PantryItem } from '../types/index.ts';

const CATEGORIES = [
  'Vegetables',
  'Fruits',
  'Grains',
  'Pulses & Legumes',
  'Dairy Products',
  'Protein Sources',
  'Nuts & Seeds',
  'Spices',
  'Other',
];

export function PantryPage() {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [items, setItems] = useState<PantryItem[]>([]);
  const [form, setForm] = useState({
    name: '',
    category: 'Vegetables',
    quantity: 250,
    unit: 'g',
    purchaseDate: todayIso(),
    expiryDate: '',
  });
  const [suggesting, setSuggesting] = useState(false);
  const suggestionController = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<{ items: PantryItem[] }>('/planning/pantry');
      setItems(res.items);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const addItem = async () => {
    if (!form.name.trim()) return;
    try {
      await apiRequest('/planning/pantry', {
        method: 'POST',
        body: JSON.stringify({ ...form, expiryDate: form.expiryDate || null }),
      });
      setForm({ ...form, name: '', expiryDate: '' });
      showToast('Added to pantry', 'success');
      load();
    } catch (err) {
      showToast('Could not add item', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const removeItem = async (id: string) => {
    await apiRequest(`/planning/pantry/${id}`, { method: 'DELETE' }).catch(() => {});
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  const daysUntil = (expiry: string | null) => {
    if (!expiry) return null;
    const diff = new Date(expiry + 'T00:00:00').getTime() - new Date(todayIso() + 'T00:00:00').getTime();
    return Math.ceil(diff / 86_400_000);
  };

  const safeUsable = items.filter((i) => {
    const d = daysUntil(i.expiryDate);
    return d === null || d >= 0;
  });

  const suggestFromPantry = async () => {
    if (safeUsable.length === 0) {
      showToast('No non-expired ingredients available', 'info');
      return;
    }
    const controller = new AbortController();
    suggestionController.current = controller;
    setSuggesting(true);
    try {
      const list = safeUsable
        .sort((a, b) => (daysUntil(a.expiryDate) ?? 999) - (daysUntil(b.expiryDate) ?? 999))
        .slice(0, 6)
        .map((i) => i.name)
        .join(', ');
      await apiRequest('/ai/generate-recipe', {
        method: 'POST',
        body: JSON.stringify({
          ingredients: list,
          cuisine: 'Indian',
          maxTimeMins: 30,
          budgetInr: 100,
          servings: 2,
          nutritionFocus: 'Reduce food waste using near-expiry ingredients first',
        }),
        signal: controller.signal,
      });
      showToast('Recipe generated from safe pantry items', 'success');
      navigate('/recipes');
    } catch (err) {
      if (!controller.signal.aborted) {
        showToast('Could not suggest recipe', 'error', err instanceof Error ? err.message : undefined);
      }
    } finally {
      setSuggesting(false);
      suggestionController.current = null;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Smart Pantry</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Track stock and expiry dates to reduce waste. Expired ingredients are never suggested for cooking.
          </p>
        </div>
        <button
          type="button"
          disabled={!suggesting && safeUsable.length === 0}
          onClick={suggesting ? () => suggestionController.current?.abort() : suggestFromPantry}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
        >
          <ChefHat className="w-4 h-4" /> {suggesting ? 'Cancel Recipe Generation' : 'Cook Near-Expiry Items'}
        </button>
      </div>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
          <label className="lg:col-span-3 text-xs font-medium text-slate-600 dark:text-slate-400">
            Ingredient
            <input type="text" placeholder="e.g. Moong Dal" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm text-slate-900 dark:text-white" />
          </label>
          <label className="lg:col-span-2 text-xs font-medium text-slate-600 dark:text-slate-400">
            Category
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-white">
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className="lg:col-span-2 text-xs font-medium text-slate-600 dark:text-slate-400">
            Quantity
            <input type="number" min={0} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) || 0 })} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-white" />
          </label>
          <label className="lg:col-span-1 text-xs font-medium text-slate-600 dark:text-slate-400">
            Unit
            <input type="text" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm text-slate-900 dark:text-white" />
          </label>
          <label className="lg:col-span-2 text-xs font-medium text-slate-600 dark:text-slate-400">
            Expiry date
            <input type="date" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-white" />
          </label>
          <div className="lg:col-span-2">
            <button type="button" onClick={addItem} className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-slate-900 dark:bg-emerald-600 text-white text-sm font-medium">
              <Plus className="w-4 h-4" /> Add Item
            </button>
          </div>
        </div>
      </section>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 text-left">
            <tr>
              <th className="py-3 px-4 font-medium">Ingredient</th>
              <th className="py-3 px-4 font-medium">Category</th>
              <th className="py-3 px-4 font-medium text-right">Stock</th>
              <th className="py-3 px-4 font-medium">Expiry Status</th>
              <th className="py-3 px-4 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.length === 0 ? (
              <tr><td colSpan={5} className="py-8 text-center text-slate-400 text-xs">Your pantry is empty. Add ingredients above.</td></tr>
            ) : (
              items.map((item) => {
                const days = daysUntil(item.expiryDate);
                const expired = days !== null && days < 0;
                const soon = days !== null && days >= 0 && days <= 4;
                return (
                  <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">{item.name}</td>
                    <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400">{item.category}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                      {item.quantity} {item.unit}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {days === null ? (
                        <span className="text-slate-400">No expiry set</span>
                      ) : expired ? (
                        <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-medium">
                          <AlertTriangle className="w-3.5 h-3.5" /> Expired ({item.expiryDate}) — discard
                        </span>
                      ) : soon ? (
                        <span className="text-amber-700 dark:text-amber-400 font-medium tabular-nums">
                          Use soon · {days} day{days === 1 ? '' : 's'} left ({item.expiryDate})
                        </span>
                      ) : (
                        <span className="text-emerald-700 dark:text-emerald-400 tabular-nums">
                          Fresh · {item.expiryDate}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button type="button" onClick={() => removeItem(item.id)} aria-label={`Remove ${item.name}`} className="text-slate-400 hover:text-rose-600 p-1">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
