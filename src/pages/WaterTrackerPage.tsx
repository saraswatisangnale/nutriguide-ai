import { useCallback, useEffect, useState } from 'react';
import { Droplets, Trash2 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest, todayIso } from '../services/api.ts';

interface WaterResponse {
  date: string;
  totalMl: number;
  entries: Array<{ id: string; logDate: string; amountMl: number; createdAt: string }>;
  weekly: Array<{ date: string; totalMl: number }>;
}

export function WaterTrackerPage() {
  const { profile, updateLocalProfile } = useAuth();
  const { showToast } = useToast();
  const [date, setDate] = useState(todayIso());
  const [data, setData] = useState<WaterResponse | null>(null);
  const [customMl, setCustomMl] = useState(300);
  const [targetInput, setTargetInput] = useState<number>(profile?.customWaterTargetMl ?? 2500);

  const loadWater = useCallback(async () => {
    try {
      const res = await apiRequest<WaterResponse>(`/tracking/water?date=${date}`);
      setData(res);
    } catch (err) {
      showToast('Failed to load hydration log', 'error', err instanceof Error ? err.message : undefined);
    }
  }, [date, showToast]);

  useEffect(() => {
    loadWater();
  }, [loadWater]);

  const effectiveTarget = profile?.fluidRestriction
    ? null
    : profile?.customWaterTargetMl || Math.max(1600, Math.round(((profile?.weightKg || 68) * 33) / 50) * 50);

  const pct = effectiveTarget ? Math.min(100, Math.round(((data?.totalMl || 0) / effectiveTarget) * 100)) : 0;

  const addWater = async (ml: number) => {
    if (ml < 10) return;
    try {
      await apiRequest('/tracking/water', {
        method: 'POST',
        body: JSON.stringify({ logDate: date, amountMl: ml }),
      });
      showToast(`Logged ${ml} ml`, 'success');
      loadWater();
    } catch (err) {
      showToast('Could not log water', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const removeEntry = async (id: string) => {
    await apiRequest(`/tracking/water/${id}`, { method: 'DELETE' }).catch(() => {});
    loadWater();
  };

  const saveTarget = async () => {
    try {
      const res = await apiRequest<{ profile: NonNullable<typeof profile> }>('/profile', {
        method: 'PUT',
        body: JSON.stringify({ customWaterTargetMl: targetInput }),
      });
      updateLocalProfile(res.profile);
      showToast('Water target updated', 'success');
    } catch {
      showToast('Could not update target', 'error');
    }
  };

  const toggleFluidRestriction = async () => {
    try {
      const res = await apiRequest<{ profile: NonNullable<typeof profile> }>('/profile', {
        method: 'PUT',
        body: JSON.stringify({ fluidRestriction: !profile?.fluidRestriction }),
      });
      updateLocalProfile(res.profile);
      showToast('Hydration preference updated', 'info');
    } catch {
      showToast('Update failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Water Intake Tracker</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Log daily fluids, customize your goal, and review weekly hydration consistency.
          </p>
        </div>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Animated Bottle Visualization */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col items-center">
          <div className="relative w-36 h-60 rounded-b-3xl rounded-t-xl border-2 border-slate-300 dark:border-slate-600 overflow-hidden bg-slate-50 dark:bg-slate-800/50">
            {/* Neck cap */}
            <div className="absolute top-0 inset-x-10 h-3 bg-slate-300 dark:bg-slate-600 rounded-b-md z-10" />
            {/* Animated liquid fill */}
            <div
              className="absolute bottom-0 inset-x-0 bg-emerald-500/80 transition-all duration-500"
              style={{ height: `${pct}%` }}
            >
              <svg viewBox="0 0 200 20" className="w-[200%] h-4 -mt-3 animate-wave text-emerald-500/80 fill-current">
                <path d="M0 10 Q25 0 50 10 T100 10 T150 10 T200 10 L200 20 L0 20 Z" />
              </svg>
            </div>
            <div className="absolute inset-0 flex flex-col items-center justify-center z-10 text-center">
              <span className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums drop-shadow-xs">
                {pct}%
              </span>
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200 tabular-nums">
                {data?.totalMl ?? 0} ml
              </span>
            </div>
          </div>

          <p className="mt-4 text-xs text-slate-600 dark:text-slate-400 text-center">
            {profile?.fluidRestriction
              ? 'Automated hydration recommendations are paused due to your declared fluid restriction.'
              : `Daily target: ${effectiveTarget?.toLocaleString() ?? '—'} ml`}
          </p>

          <div className="mt-5 grid grid-cols-3 gap-2 w-full">
            {[100, 250, 500].map((ml) => (
              <button
                key={ml}
                type="button"
                onClick={() => addWater(ml)}
                className="inline-flex items-center justify-center gap-1 py-2.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors tabular-nums"
              >
                <Droplets className="w-3.5 h-3.5" /> +{ml} ml
              </button>
            ))}
          </div>

          <div className="mt-3 flex items-center gap-2 w-full">
            <input
              type="number"
              min={10}
              max={3000}
              value={customMl}
              onChange={(e) => setCustomMl(Number(e.target.value) || 0)}
              className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm tabular-nums"
            />
            <button
              type="button"
              onClick={() => addWater(customMl)}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Add Custom
            </button>
          </div>
        </div>

        {/* Weekly Chart + History + Target Config */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <h3 className="font-semibold text-slate-900 dark:text-white mb-4">Weekly Hydration (ml)</h3>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.weekly || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={(v) => String(v).slice(5)} />
                  <YAxis tick={{ fontSize: 11 }} width={46} />
                  <Tooltip />
                  <Bar dataKey="totalMl" fill="#059669" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h3 className="font-semibold text-slate-900 dark:text-white mb-3">Entries on {date}</h3>
              {!data || data.entries.length === 0 ? (
                <p className="text-xs text-slate-400">No entries logged on this date.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-48 overflow-y-auto">
                  {data.entries.map((entry) => (
                    <div key={entry.id} className="py-2 flex items-center justify-between text-sm">
                      <span className="font-mono tabular-nums font-medium">{entry.amountMl} ml</span>
                      <button
                        type="button"
                        onClick={() => removeEntry(entry.id)}
                        aria-label="Remove entry"
                        className="text-slate-400 hover:text-rose-600 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h3 className="font-semibold text-slate-900 dark:text-white">Hydration Goal</h3>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={500}
                  max={6000}
                  step={50}
                  value={targetInput}
                  onChange={(e) => setTargetInput(Number(e.target.value) || 2000)}
                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm tabular-nums"
                />
                <button
                  type="button"
                  onClick={saveTarget}
                  className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-emerald-600 text-white text-xs font-medium whitespace-nowrap"
                >
                  Save ml
                </button>
              </div>
              <label className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-400 pt-1">
                <input
                  type="checkbox"
                  checked={Boolean(profile?.fluidRestriction)}
                  onChange={toggleFluidRestriction}
                  className="mt-0.5 rounded border-slate-300"
                />
                <span>Prescribed fluid restriction (disable automated hydration estimate)</span>
              </label>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
