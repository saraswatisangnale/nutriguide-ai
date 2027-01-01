import { useCallback, useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { apiRequest, todayIso } from '../services/api.ts';
import type { NutritionMetrics, UserProfile } from '../types/index.ts';

interface ReportPayload {
  generatedAt: string;
  scope: string;
  startDate: string;
  endDate: string;
  profile: UserProfile;
  metrics: NutritionMetrics;
  logs: Array<{
    logDate: string;
    mealType: string;
    foodName: string;
    servingLabel: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
    estimatedCostInr: number;
    dataSource: string;
  }>;
  water: Array<{ date: string; totalMl: number }>;
  weights: Array<{ date: string; weightKg: number }>;
  groceryEstimatedTotalInr: number;
  activePlan: { title: string; targetCalories: number; totalCost: number } | null;
  disclaimer: string;
}

export function ReportsPage() {
  const [scope, setScope] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [endDate, setEndDate] = useState(todayIso());
  const [report, setReport] = useState<ReportPayload | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<ReportPayload>(`/tracking/reports?scope=${scope}&end=${endDate}`);
      setReport(res);
    } catch {
      // ignore
    }
  }, [scope, endDate]);

  useEffect(() => {
    load();
  }, [load]);

  const exportCsv = () => {
    if (!report) return;
    const rows = [
      ['Date', 'Meal', 'Food', 'Serving', 'Calories', 'Protein (g)', 'Carbs (g)', 'Fat (g)', 'Fiber (g)', 'Est. INR', 'Source'],
      ...report.logs.map((l) => [l.logDate, l.mealType, l.foodName, l.servingLabel, String(l.calories), String(l.protein), String(l.carbs), String(l.fat), String(l.fiber), String(l.estimatedCostInr), l.dataSource]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nutriguide-${scope}-report-${endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Reports</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Generate print-ready PDF nutrition reports or export structured CSV logs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as typeof scope)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
          >
            <option value="daily">Daily Report</option>
            <option value="weekly">Weekly Report</option>
            <option value="monthly">Monthly Report</option>
          </select>
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums" />
          <button type="button" onClick={exportCsv} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium">
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700">
            <Printer className="w-3.5 h-3.5" /> Print / Save PDF
          </button>
        </div>
      </div>

      {report && (
        <article className="print-card rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
            <BrandLogo />
            <div className="text-left sm:text-right text-xs text-slate-500">
              <p className="font-semibold text-slate-900 dark:text-white capitalize">{report.scope} Nutrition Report</p>
              <p className="tabular-nums">{report.startDate} to {report.endDate}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div><p className="text-slate-500">User</p><p className="font-semibold text-slate-900 dark:text-white mt-0.5">{report.profile.fullName || '—'}</p></div>
            <div><p className="text-slate-500">BMI / BMR</p><p className="font-mono font-semibold mt-0.5 tabular-nums">{report.metrics.bmi.value ?? '—'} · {report.metrics.bmr.value ?? '—'} kcal</p></div>
            <div><p className="text-slate-500">Target Energy</p><p className="font-mono font-semibold mt-0.5 tabular-nums">{report.metrics.targets.calories ?? '—'} kcal/day</p></div>
            <div><p className="text-slate-500">Grocery List Est.</p><p className="font-mono font-semibold mt-0.5 tabular-nums">₹{report.groceryEstimatedTotalInr}</p></div>
          </div>

          <div>
            <h3 className="font-semibold text-sm text-slate-900 dark:text-white mb-2">Recorded Food Consumption ({report.logs.length} entries)</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-left">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Date</th>
                    <th className="py-2 pr-3 font-medium">Meal</th>
                    <th className="py-2 pr-3 font-medium">Food</th>
                    <th className="py-2 pr-3 font-medium text-right">kcal</th>
                    <th className="py-2 pr-3 font-medium text-right">P / C / F</th>
                    <th className="py-2 font-medium text-right">Est. ₹</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {report.logs.slice(0, 40).map((l, i) => (
                    <tr key={i}>
                      <td className="py-2 pr-3 font-mono tabular-nums">{l.logDate}</td>
                      <td className="py-2 pr-3 capitalize">{l.mealType}</td>
                      <td className="py-2 pr-3 font-medium text-slate-900 dark:text-white">{l.foodName}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">{Math.round(l.calories)}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">{l.protein} / {l.carbs} / {l.fat}</td>
                      <td className="py-2 text-right font-mono tabular-nums">₹{Math.round(l.estimatedCostInr)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <p className="pt-4 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 leading-relaxed">
            {report.disclaimer} Nutritional values combine curated IFCT/USDA references, Open Food Facts labels, user manual entries, and clearly labeled estimates.
          </p>
        </article>
      )}
    </div>
  );
}
