import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest } from '../services/api.ts';
import type { FoodItem } from '../types/index.ts';

const PRESETS: Array<{ label: string; ids: string[] }> = [
  { label: 'Paneer vs Tofu', ids: ['food-paneer', 'food-tofu'] },
  { label: 'Rice vs Roti', ids: ['food-white-rice', 'food-roti'] },
  { label: 'Oats vs Poha', ids: ['food-oats', 'food-poha'] },
  { label: 'Almonds vs Peanuts', ids: ['food-almonds', 'food-peanuts'] },
  { label: 'Milk vs Soy Milk', ids: ['food-milk', 'food-soy-milk'] },
];

export function FoodComparisonPage() {
  const { showToast } = useToast();
  const [foods, setFoods] = useState<FoodItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>(['food-paneer', 'food-tofu']);
  const [basis, setBasis] = useState<'100g' | 'serving'>('100g');
  const [aiText, setAiText] = useState('');
  const [explaining, setExplaining] = useState(false);
  const explanationController = useRef<AbortController | null>(null);

  useEffect(() => {
    apiRequest<{ foods: FoodItem[] }>('/foods/search?limit=40')
      .then((res) => setFoods(res.foods))
      .catch(() => {});
  }, []);

  const selected = selectedIds
    .map((id) => foods.find((f) => f.id === id))
    .filter((x): x is FoodItem => Boolean(x));

  const scaleVal = (f: FoodItem, val: number) =>
    Math.round((basis === 'serving' ? val * (f.servingGrams / 100) : val) * 10) / 10;

  const chartData = [
    { metric: 'Protein (g)', ...Object.fromEntries(selected.map((f) => [f.name.split(' (')[0], scaleVal(f, f.protein)])) },
    { metric: 'Carbs (g)', ...Object.fromEntries(selected.map((f) => [f.name.split(' (')[0], scaleVal(f, f.carbs)])) },
    { metric: 'Fat (g)', ...Object.fromEntries(selected.map((f) => [f.name.split(' (')[0], scaleVal(f, f.fat)])) },
    { metric: 'Fiber (g)', ...Object.fromEntries(selected.map((f) => [f.name.split(' (')[0], scaleVal(f, f.fiber)])) },
  ];

  const COLORS = ['#059669', '#F59E0B', '#64748B', '#0EA5E9'];

  const handleToggle = (id: string) => {
    setAiText('');
    if (selectedIds.includes(id)) {
      if (selectedIds.length > 2) setSelectedIds(selectedIds.filter((x) => x !== id));
    } else if (selectedIds.length < 4) {
      setSelectedIds([...selectedIds, id]);
    } else {
      showToast('Select up to 4 foods to compare', 'info');
    }
  };

  const askAIExplain = async () => {
    const controller = new AbortController();
    explanationController.current = controller;
    setExplaining(true);
    try {
      const res = await apiRequest<{ explanation: string }>('/ai/compare-explain', {
        method: 'POST',
        body: JSON.stringify({
          basis: basis === '100g' ? 'per 100g' : 'per typical serving',
          foods: selected.map((f) => ({
            name: f.name,
            calories: scaleVal(f, f.calories),
            protein: scaleVal(f, f.protein),
            carbs: scaleVal(f, f.carbs),
            fat: scaleVal(f, f.fat),
            fiber: scaleVal(f, f.fiber),
            estimatedCostInr: scaleVal(f, f.estimatedCostInr),
          })),
        }),
        signal: controller.signal,
      });
      setAiText(res.explanation);
    } catch (err) {
      if (!controller.signal.aborted) {
        showToast('Could not generate AI explanation', 'error', err instanceof Error ? err.message : undefined);
      }
    } finally {
      setExplaining(false);
      explanationController.current = null;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Food Comparison Tool</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Compare nutritional trade-offs and approximate costs side by side using curated reference values.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 shrink-0">
          {(['100g', 'serving'] as const).map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => setBasis(b)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium ${basis === b ? 'bg-white dark:bg-slate-900 shadow-xs' : 'text-slate-600 dark:text-slate-400'}`}
            >
              {b === '100g' ? 'Per 100g' : 'Per Serving'}
            </button>
          ))}
        </div>
      </div>

      {/* Quick Presets */}
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => {
              setSelectedIds(p.ids);
              setAiText('');
            }}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium hover:border-emerald-500"
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Selector */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <p className="text-xs font-medium text-slate-500 mb-2">Choose 2–4 foods to compare:</p>
        <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
          {foods.map((f) => {
            const active = selectedIds.includes(f.id);
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => handleToggle(f.id)}
                className={`px-2.5 py-1 rounded-md text-xs border transition-colors ${active ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'}`}
              >
                {f.name.split(' (')[0]}
              </button>
            );
          })}
        </div>
      </div>

      {selected.length >= 2 && (
        <>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4 text-left font-medium">Nutrient ({basis === '100g' ? 'per 100g' : 'per serving'})</th>
                  {selected.map((f) => (
                    <th key={f.id} className="py-3 px-4 text-right font-semibold text-slate-900 dark:text-white">
                      {f.name.split(' (')[0]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {[
                  ['Calories (kcal)', (f: FoodItem) => scaleVal(f, f.calories)],
                  ['Protein (g)', (f: FoodItem) => scaleVal(f, f.protein)],
                  ['Carbohydrates (g)', (f: FoodItem) => scaleVal(f, f.carbs)],
                  ['Fat (g)', (f: FoodItem) => scaleVal(f, f.fat)],
                  ['Fiber (g)', (f: FoodItem) => scaleVal(f, f.fiber)],
                  ['Sugar (g)', (f: FoodItem) => scaleVal(f, f.sugar)],
                  ['Sodium (mg)', (f: FoodItem) => Math.round(scaleVal(f, f.sodium))],
                  ['Est. Cost (₹)', (f: FoodItem) => `₹${Math.round(scaleVal(f, f.estimatedCostInr))}`],
                  ['Dietary tags', (f: FoodItem) => f.dietaryTags.map((t) => t.replace(/_/g, ' ')).join(', ') || '—'],
                ].map(([label, fn]) => (
                  <tr key={String(label)}>
                    <td className="py-2.5 px-4 font-medium text-slate-700 dark:text-slate-300">{String(label)}</td>
                    {selected.map((f) => (
                      <td key={f.id} className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                        {String((fn as (item: FoodItem) => unknown)(f))}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h3 className="font-semibold text-sm text-slate-900 dark:text-white mb-4">Macronutrient Comparison</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                    <XAxis dataKey="metric" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    {selected.map((f, i) => (
                      <Bar key={f.id} dataKey={f.name.split(' (')[0]} fill={COLORS[i % COLORS.length]} radius={[4, 4, 0, 0]} />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-semibold text-sm text-slate-900 dark:text-white">AI Trade-Off Analysis</h3>
                <button
                  type="button"
                  onClick={explaining ? () => explanationController.current?.abort() : askAIExplain}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60"
                >
                  {explaining ? 'Cancel Analysis' : 'Explain Differences'}
                </button>
              </div>
              {aiText ? (
                <div className="prose prose-sm dark:prose-invert max-w-none overflow-y-auto max-h-60 text-xs">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{aiText}</ReactMarkdown>
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Click &ldquo;Explain Differences&rdquo; for a balanced AI breakdown of nutritional trade-offs, digestibility, and cost per gram of protein without labeling foods as universally good or bad.
                </p>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
