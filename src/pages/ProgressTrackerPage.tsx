import { useCallback, useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest, todayIso } from '../services/api.ts';

interface ProgressData {
  startDate: string;
  endDate: string;
  weights: Array<{ id: string; logDate: string; weightKg: number; waistCm: number | null; bodyFatPct: number | null; notes: string }>;
  activities: Array<{ id: string; logDate: string; activityName: string; durationMins: number; caloriesBurned: number }>;
  nutritionTrend: Array<{ date: string; calories: number; protein: number; carbs: number; fat: number; fiber: number; mealsLogged: number }>;
  waterTrend: Array<{ date: string; waterMl: number }>;
}

export function ProgressTrackerPage() {
  const { showToast } = useToast();
  const [days, setDays] = useState(30);
  const [data, setData] = useState<ProgressData | null>(null);
  const [weightForm, setWeightForm] = useState({ logDate: todayIso(), weightKg: 70, waistCm: '', notes: '' });
  const [activityForm, setActivityForm] = useState({ logDate: todayIso(), activityName: 'Brisk walking', durationMins: 30, caloriesBurned: 150 });

  const load = useCallback(async () => {
    try {
      const res = await apiRequest<ProgressData>(`/tracking/progress?days=${days}`);
      setData(res);
    } catch {
      // ignore
    }
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  const addWeight = async () => {
    await apiRequest('/tracking/weight', {
      method: 'POST',
      body: JSON.stringify({
        logDate: weightForm.logDate,
        weightKg: Number(weightForm.weightKg),
        waistCm: weightForm.waistCm ? Number(weightForm.waistCm) : null,
        notes: weightForm.notes,
      }),
    });
    showToast('Weight entry logged', 'success');
    setWeightForm({ ...weightForm, notes: '' });
    load();
  };

  const addActivity = async () => {
    await apiRequest('/tracking/activity', {
      method: 'POST',
      body: JSON.stringify(activityForm),
    });
    showToast('Activity logged', 'success');
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Weight &amp; Progress Tracker</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Track sustainable long-term trends across body weight, activity, calories, protein, and hydration.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
          {[7, 30, 90].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium ${days === d ? 'bg-white dark:bg-slate-900 shadow-xs' : 'text-slate-600 dark:text-slate-400'}`}
            >
              Last {d}d
            </button>
          ))}
        </div>
      </div>

      {/* Input Forms */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h3 className="font-semibold text-sm text-slate-900 dark:text-white">Log Body Weight &amp; Measurements</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <label>Date<input type="date" value={weightForm.logDate} onChange={(e) => setWeightForm({ ...weightForm, logDate: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-2 text-sm tabular-nums" /></label>
            <label>Weight (kg)<input type="number" step="0.1" value={weightForm.weightKg} onChange={(e) => setWeightForm({ ...weightForm, weightKg: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-2 text-sm tabular-nums" /></label>
            <label>Waist (cm, opt)<input type="number" step="0.1" value={weightForm.waistCm} onChange={(e) => setWeightForm({ ...weightForm, waistCm: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-2 text-sm tabular-nums" /></label>
            <div className="flex items-end">
              <button type="button" onClick={addWeight} className="w-full py-2.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700">Save Weight</button>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h3 className="font-semibold text-sm text-slate-900 dark:text-white">Log Physical Activity</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <label>Activity<input type="text" value={activityForm.activityName} onChange={(e) => setActivityForm({ ...activityForm, activityName: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-2 text-sm" /></label>
            <label>Minutes<input type="number" value={activityForm.durationMins} onChange={(e) => setActivityForm({ ...activityForm, durationMins: Number(e.target.value) || 0 })} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-2 text-sm tabular-nums" /></label>
            <label>Est. kcal<input type="number" value={activityForm.caloriesBurned} onChange={(e) => setActivityForm({ ...activityForm, caloriesBurned: Number(e.target.value) || 0 })} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-2.5 py-2 text-sm tabular-nums" /></label>
            <div className="flex items-end">
              <button type="button" onClick={addActivity} className="w-full py-2.5 rounded-lg bg-slate-900 dark:bg-emerald-600 text-white text-xs font-semibold">Log Activity</button>
            </div>
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h3 className="font-semibold text-sm text-slate-900 dark:text-white mb-4">Weight Trend (kg)</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data?.weights || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="logDate" tick={{ fontSize: 11 }} tickFormatter={(v) => String(v).slice(5)} />
                <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11 }} width={38} />
                <Tooltip />
                <Line type="monotone" dataKey="weightKg" stroke="#059669" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h3 className="font-semibold text-sm text-slate-900 dark:text-white mb-4">Daily Calories &amp; Protein</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.nutritionTrend || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={(v) => String(v).slice(5)} />
                <YAxis tick={{ fontSize: 11 }} width={42} />
                <Tooltip />
                <Bar dataKey="calories" fill="#059669" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h3 className="font-semibold text-sm text-slate-900 dark:text-white mb-4">Hydration History (ml)</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.waterTrend || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={(v) => String(v).slice(5)} />
                <YAxis tick={{ fontSize: 11 }} width={46} />
                <Tooltip />
                <Bar dataKey="waterMl" fill="#A8C3A0" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <h3 className="font-semibold text-sm text-slate-900 dark:text-white mb-3">Recent Activity Logs</h3>
          {!data || data.activities.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">No activities recorded in this window.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto text-xs">
              {data.activities.map((a) => (
                <div key={a.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">{a.activityName}</p>
                    <p className="text-slate-500 tabular-nums">{a.logDate} · {a.durationMins} min · Est. {a.caloriesBurned} kcal</p>
                  </div>
                  <button
                    type="button"
                    aria-label="Delete activity"
                    onClick={async () => {
                      await apiRequest(`/tracking/activity/${a.id}`, { method: 'DELETE' });
                      load();
                    }}
                    className="text-slate-400 hover:text-rose-600 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
