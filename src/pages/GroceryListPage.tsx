import { useCallback, useEffect, useState } from 'react';
import { CheckSquare, Download, Plus, Printer, Square, Trash2 } from 'lucide-react';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest } from '../services/api.ts';
import type { GroceryList, MealPlan } from '../types/index.ts';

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

export function GroceryListPage() {
  const { showToast } = useToast();
  const [lists, setLists] = useState<GroceryList[]>([]);
  const [plans, setPlans] = useState<MealPlan[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [newListTitle, setNewListTitle] = useState('');
  const [itemForm, setItemForm] = useState({ name: '', category: 'Vegetables', quantity: 1, unit: 'kg', estimatedPriceInr: 40 });
  const [excludePantry, setExcludePantry] = useState(true);

  const load = useCallback(async () => {
    try {
      const [gRes, pRes] = await Promise.all([
        apiRequest<{ lists: GroceryList[] }>('/planning/grocery-lists'),
        apiRequest<{ mealPlans: MealPlan[] }>('/planning/meal-plans'),
      ]);
      setLists(gRes.lists);
      setPlans(pRes.mealPlans);
      if (gRes.lists.length > 0 && !activeId) setActiveId(gRes.lists[0].id);
    } catch {
      // ignore
    }
  }, [activeId]);

  useEffect(() => {
    load();
  }, [load]);

  const activeList = lists.find((l) => l.id === activeId) || lists[0] || null;
  const totalEst = activeList ? activeList.items.reduce((s, i) => s + i.estimatedPriceInr, 0) : 0;

  const createList = async () => {
    if (!newListTitle.trim()) return;
    const res = await apiRequest<{ list: GroceryList }>('/planning/grocery-lists', {
      method: 'POST',
      body: JSON.stringify({ title: newListTitle.trim() }),
    });
    setLists((prev) => [res.list, ...prev]);
    setActiveId(res.list.id);
    setNewListTitle('');
  };

  const generateFromPlan = async (planId: string) => {
    try {
      const res = await apiRequest<{ listId: string; itemCount: number }>('/planning/grocery-lists/from-meal-plan', {
        method: 'POST',
        body: JSON.stringify({ mealPlanId: planId, excludePantry }),
      });
      await load();
      setActiveId(res.listId);
      showToast(`Generated ${res.itemCount} categorized items`, 'success');
    } catch (err) {
      showToast('Could not generate grocery list', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const addItem = async () => {
    if (!activeList || !itemForm.name.trim()) return;
    await apiRequest('/planning/grocery-items', {
      method: 'POST',
      body: JSON.stringify({ listId: activeList.id, ...itemForm }),
    });
    setItemForm({ ...itemForm, name: '' });
    load();
  };

  const togglePurchased = async (id: string, nextVal: boolean) => {
    await apiRequest(`/planning/grocery-items/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isPurchased: nextVal }),
    }).catch(() => {});
    load();
  };

  const removeItem = async (id: string) => {
    await apiRequest(`/planning/grocery-items/${id}`, { method: 'DELETE' }).catch(() => {});
    load();
  };

  const exportCsv = () => {
    if (!activeList) return;
    const rows = [
      ['Category', 'Item', 'Quantity', 'Unit', 'Estimated Price (INR)', 'Purchased'],
      ...activeList.items.map((i) => [i.category, i.name, String(i.quantity), i.unit, String(i.estimatedPriceInr), i.isPurchased ? 'Yes' : 'No']),
    ];
    const csv = rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeList.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const grouped = activeList
    ? CATEGORIES.map((cat) => ({
        category: cat,
        items: activeList.items.filter((i) => i.category === cat),
      })).filter((g) => g.items.length > 0)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Smart Grocery List</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Categorized shopping lists with automatic duplicate merging. Prices shown are estimates in ₹ INR.
          </p>
        </div>
        {activeList && (
          <div className="no-print flex items-center gap-2">
            <button type="button" onClick={exportCsv} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium">
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
            <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium">
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
          </div>
        )}
      </div>

      <div className="no-print grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex gap-2">
          <input
            type="text"
            placeholder="New grocery list title..."
            value={newListTitle}
            onChange={(e) => setNewListTitle(e.target.value)}
            className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
          />
          <button type="button" onClick={createList} className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold whitespace-nowrap">
            Create List
          </button>
        </div>

        {plans.length > 0 && (
          <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <input type="checkbox" checked={excludePantry} onChange={(e) => setExcludePantry(e.target.checked)} className="rounded border-slate-300 text-emerald-600" />
              Exclude items in Smart Pantry
            </label>
            <button
              type="button"
              onClick={() => generateFromPlan(plans[0].id)}
              className="px-3.5 py-2 rounded-lg border border-emerald-600 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/40 whitespace-nowrap"
            >
              Generate from Latest Meal Plan
            </button>
          </div>
        )}
      </div>

      {lists.length > 1 && (
        <div className="no-print flex flex-wrap gap-2">
          {lists.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => setActiveId(l.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${activeList?.id === l.id ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200' : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'}`}
            >
              {l.title}
            </button>
          ))}
        </div>
      )}

      {activeList && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">{activeList.title}</h3>
            <p className="font-mono text-sm font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
              Est. Total: ₹{Math.round(totalEst)} (estimate)
            </p>
          </div>

          <div className="no-print grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <input placeholder="Add item..." value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} className="sm:col-span-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm" />
            <select value={itemForm.category} onChange={(e) => setItemForm({ ...itemForm, category: e.target.value })} className="sm:col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm">
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
            <input type="number" min={0} value={itemForm.quantity} onChange={(e) => setItemForm({ ...itemForm, quantity: Number(e.target.value) || 1 })} className="sm:col-span-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-2 text-sm tabular-nums" />
            <input placeholder="Unit" value={itemForm.unit} onChange={(e) => setItemForm({ ...itemForm, unit: e.target.value })} className="sm:col-span-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-2 text-sm" />
            <input type="number" min={0} placeholder="₹" value={itemForm.estimatedPriceInr} onChange={(e) => setItemForm({ ...itemForm, estimatedPriceInr: Number(e.target.value) || 0 })} className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-2 text-sm tabular-nums" />
            <button type="button" onClick={addItem} className="sm:col-span-1 inline-flex items-center justify-center py-2 rounded-lg bg-slate-900 dark:bg-emerald-600 text-white" aria-label="Add grocery item">
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-4">
            {grouped.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No items in this list yet.</p>
            ) : (
              grouped.map((g) => (
                <div key={g.category}>
                  <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">{g.category}</h4>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
                    {g.items.map((item) => (
                      <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                        <button
                          type="button"
                          onClick={() => togglePurchased(item.id, !item.isPurchased)}
                          className="flex items-center gap-2.5 text-left min-w-0 flex-1"
                        >
                          {item.isPurchased ? (
                            <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                          ) : (
                            <Square className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />
                          )}
                          <span className={`truncate ${item.isPurchased ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                            {item.name}
                          </span>
                        </button>
                        <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">
                          {item.quantity} {item.unit}
                        </span>
                        <span className="font-mono text-xs font-medium text-slate-700 dark:text-slate-300 tabular-nums w-16 text-right shrink-0">
                          ₹{Math.round(item.estimatedPriceInr)}
                        </span>
                        <button type="button" onClick={() => removeItem(item.id)} aria-label="Remove item" className="no-print text-slate-400 hover:text-rose-600">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
