import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarRange,
  Camera,
  CheckCircle2,
  ChefHat,
  Circle,
  Droplets,
  MessageSquare,
  Plus,
  ShoppingCart,
  UtensilsCrossed,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { LoadingSkeleton } from '../components/LoadingSkeleton.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest, todayIso } from '../services/api.ts';
import type { MealPlan, NutritionMetrics } from '../types/index.ts';

interface SummaryPayload {
  date: string;
  metrics: NutritionMetrics;
  consumed: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
    costInr: number;
    entryCount: number;
    waterMl: number;
  };
  weeklyFoods: Array<{
    date: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
    costInr: number;
    mealsLogged: number;
  }>;
  weeklyWeight: Array<{ date: string; weightKg: number }>;
  insights: Array<{ title: string; message: string; category: string; tone: 'info' | 'positive' | 'caution' }>;
  expiringPantry: Array<{ id: string; name: string; quantity: number; unit: string; expiryDate: string; isExpired: boolean }>;
}

const MACRO_COLORS = ['#059669', '#F59E0B', '#64748B'];

function CircularGauge({ value, target, label, unit }: { value: number; target: number | null; label: string; unit: string }) {
  const pct = target && target > 0 ? Math.min(100, Math.round((value / target) * 100)) : 0;
  const radius = 44;
  const circ = 2 * Math.PI * radius;
  const offset = circ - (pct / 100) * circ;

  return (
    <div className="flex items-center gap-4">
      <div className="relative w-28 h-28 shrink-0">
        <svg viewBox="0 0 110 110" className="w-full h-full -rotate-90">
          <circle
            cx="55"
            cy="55"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="10"
            className="text-slate-200 dark:text-slate-800"
          />
          <circle
            cx="55"
            cy="55"
            r={radius}
            fill="none"
            stroke="#059669"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={offset}
            className="transition-all duration-300"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums">{pct}%</span>
          <span className="text-[10px] text-slate-500">{label}</span>
        </div>
      </div>
      <div>
        <p className="text-xs text-slate-500 dark:text-slate-400">Calories consumed</p>
        <p className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
          {value.toLocaleString()}
          <span className="text-sm font-normal text-slate-500 ml-1">
            / {target ? target.toLocaleString() : '—'} {unit}
          </span>
        </p>
        {target && (
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            {target - value > 0
              ? `${(target - value).toLocaleString()} kcal remaining`
              : `${(value - target).toLocaleString()} kcal above target`}
          </p>
        )}
      </div>
    </div>
  );
}

function MacroBar({ label, value, target, color }: { label: string; value: number; target: number | null; color: string }) {
  const pct = target && target > 0 ? Math.min(100, Math.round((value / target) * 100)) : 0;
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1">
        <span className="font-medium text-slate-700 dark:text-slate-300">{label}</span>
        <span className="font-mono text-slate-600 dark:text-slate-400 tabular-nums">
          {value}g / {target ?? '—'}g
        </span>
      </div>
      <div className="h-2 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-300 ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function DashboardPage() {
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const [summary, setSummary] = useState<SummaryPayload | null>(null);
  const [activePlan, setActivePlan] = useState<MealPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const dateStr = todayIso();

  const loadData = useCallback(async () => {
    try {
      const [sumData, plansData] = await Promise.all([
        apiRequest<SummaryPayload>(`/nutrition/summary?date=${dateStr}`),
        apiRequest<{ mealPlans: MealPlan[] }>('/planning/meal-plans'),
      ]);
      setSummary(sumData);
      setActivePlan(plansData.mealPlans[0] || null);
    } catch (err) {
      showToast('Failed to load dashboard', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [dateStr, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleQuickWater = async (ml: number) => {
    try {
      await apiRequest('/tracking/water', {
        method: 'POST',
        body: JSON.stringify({ logDate: dateStr, amountMl: ml }),
      });
      showToast(`Added ${ml} ml water`, 'success');
      loadData();
    } catch (err) {
      showToast('Could not log water', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const toggleMealDone = async (itemId: string, nextVal: boolean) => {
    try {
      await apiRequest(`/planning/meal-plan-items/${itemId}`, {
        method: 'PATCH',
        body: JSON.stringify({ isConsumed: nextVal }),
      });
      loadData();
    } catch {
      showToast('Could not update meal status', 'error');
    }
  };

  if (loading || !summary) return <LoadingSkeleton />;

  const { metrics, consumed, weeklyFoods, weeklyWeight, insights, expiringPantry } = summary;
  const macroPieData = [
    { name: 'Protein', value: Math.max(0, consumed.protein * 4) },
    { name: 'Carbs', value: Math.max(0, consumed.carbs * 4) },
    { name: 'Fat', value: Math.max(0, consumed.fat * 9) },
  ].filter((d) => d.value > 0);

  const waterTarget = metrics.targets.waterMl;
  const waterPct = waterTarget ? Math.min(100, Math.round((consumed.waterMl / waterTarget) * 100)) : 0;

  const formattedDate = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="space-y-6">
      {/* Welcome row */}
      <section className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">{formattedDate}</p>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
            Good to see you, {(user?.fullName || profile?.fullName || 'there').split(' ')[0]}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Focus on consistent, balanced meals and regular hydration today.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/chat"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors whitespace-nowrap"
          >
            <MessageSquare className="w-4 h-4" /> Ask AI
          </Link>
          <Link
            to="/food-scanner"
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Camera className="w-4 h-4" /> Scan Food
          </Link>
          <Link
            to="/food-diary"
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Log Meal
          </Link>
        </div>
      </section>

      {!metrics.eligibleForAdultFormulas && metrics.limitationNote && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800/50 bg-amber-50/70 dark:bg-amber-950/30 p-4 text-sm text-amber-900 dark:text-amber-200">
          {metrics.limitationNote}
        </div>
      )}

      {/* Nutrition Overview + Hydration */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-center justify-between gap-2 mb-5">
            <h3 className="font-semibold text-slate-900 dark:text-white">Daily Nutrition Overview</h3>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {consumed.entryCount} entries · Est. ₹{consumed.costInr}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            <div className="md:col-span-6">
              <CircularGauge value={consumed.calories} target={metrics.targets.calories} label="of target" unit="kcal" />
            </div>
            <div className="md:col-span-6 space-y-3">
              <MacroBar label="Protein" value={consumed.protein} target={metrics.targets.proteinG} color="bg-emerald-600" />
              <MacroBar label="Carbohydrates" value={consumed.carbs} target={metrics.targets.carbsG} color="bg-amber-500" />
              <MacroBar label="Fat" value={consumed.fat} target={metrics.targets.fatG} color="bg-slate-500" />
              <MacroBar label="Fiber" value={consumed.fiber} target={metrics.targets.fiberG} color="bg-[#A8C3A0]" />
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-slate-900 dark:text-white">Water Intake</h3>
              <Link to="/water-tracker" className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline">
                Open Tracker
              </Link>
            </div>
            <p className="font-mono text-3xl font-bold text-slate-900 dark:text-white tabular-nums mt-3">
              {consumed.waterMl.toLocaleString()} <span className="text-base font-normal text-slate-500">ml</span>
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              {profile?.fluidRestriction
                ? 'Automated hydration target paused (fluid restriction)'
                : waterTarget
                  ? `${waterPct}% of ${waterTarget.toLocaleString()} ml daily estimate`
                  : 'Set weight or custom target in Profile'}
            </p>
            {waterTarget && (
              <div className="mt-3 h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div className="h-full bg-emerald-600 rounded-full transition-all" style={{ width: `${waterPct}%` }} />
              </div>
            )}
          </div>

          <div className="mt-5 grid grid-cols-3 gap-2">
            {[100, 250, 500].map((ml) => (
              <button
                key={ml}
                type="button"
                onClick={() => handleQuickWater(ml)}
                className="inline-flex items-center justify-center gap-1 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-emerald-50 hover:border-emerald-300 dark:hover:bg-emerald-950/40 transition-colors tabular-nums"
              >
                <Droplets className="w-3 h-3 text-emerald-600" /> +{ml}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Quick Actions strip */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { to: '/diet-plan', label: 'Generate Diet Plan', icon: CalendarRange },
          { to: '/recipes', label: 'Generate Recipe', icon: ChefHat },
          { to: '/food-diary', label: 'Log Meal', icon: UtensilsCrossed },
          { to: '/water-tracker', label: 'Add Water', icon: Droplets },
          { to: '/grocery-list', label: 'View Grocery List', icon: ShoppingCart },
          { to: '/food-scanner', label: 'Scan Food', icon: Camera },
        ].map((a) => {
          const Icon = a.icon;
          return (
            <Link
              key={a.to}
              to={a.to}
              className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-400 dark:hover:border-emerald-700 transition-colors text-xs font-medium text-slate-800 dark:text-slate-200"
            >
              <Icon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="truncate">{a.label}</span>
            </Link>
          );
        })}
      </section>

      {/* Today's Meal Plan + Smart Recommendations */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-semibold text-slate-900 dark:text-white">Today's Meal Plan</h3>
              {activePlan && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{activePlan.title}</p>
              )}
            </div>
            <Link to="/diet-plan" className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline">
              Manage Plan
            </Link>
          </div>

          {!activePlan || activePlan.items.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
              No meal plan saved yet. Generate a personalized 1-day or 7-day plan to track meals here.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {activePlan.items
                .filter((it) => it.dayNumber === 1)
                .slice(0, 5)
                .map((item) => (
                  <div key={item.id} className="py-3 flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => toggleMealDone(item.id, !item.isConsumed)}
                      aria-label={item.isConsumed ? 'Mark meal unconsumed' : 'Mark meal consumed'}
                      className="mt-0.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                    >
                      {item.isConsumed ? <CheckCircle2 className="w-5 h-5" /> : <Circle className="w-5 h-5 text-slate-300 dark:text-slate-600" />}
                    </button>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className={`text-sm font-medium truncate ${item.isConsumed ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                          {item.mealName}
                        </p>
                        <span className="font-mono text-xs text-slate-500 tabular-nums shrink-0">{item.calories} kcal</span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 capitalize">
                        {item.mealCategory.replace(/_/g, ' ')} · P {item.protein}g · Est. ₹{item.estimatedCostInr}
                      </p>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900 dark:text-white">Smart Recommendations</h3>
            <Link to="/insights" className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline">
              All Insights
            </Link>
          </div>
          <div className="space-y-3">
            {insights.map((ins) => (
              <div key={ins.title} className="pb-3 border-b border-slate-100 dark:border-slate-800 last:border-b-0 last:pb-0">
                <p className={`text-xs font-semibold ${ins.tone === 'positive' ? 'text-emerald-700 dark:text-emerald-400' : ins.tone === 'caution' ? 'text-amber-700 dark:text-amber-400' : 'text-slate-700 dark:text-slate-300'}`}>
                  {ins.title}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">{ins.message}</p>
              </div>
            ))}
          </div>
          {expiringPantry.length > 0 && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-900 dark:text-white mb-1.5">Pantry items nearing expiry</p>
              <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                {expiringPantry.map((p) => (
                  <li key={p.id} className="flex justify-between gap-2">
                    <span>{p.name}</span>
                    <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400">
                      {p.isExpired ? 'Expired' : p.expiryDate}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* Analytics Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h3 className="font-semibold text-slate-900 dark:text-white mb-4">Weekly Calorie Consumption</h3>
          <div className="h-60">
            {weeklyFoods.length === 0 ? (
              <p className="text-sm text-slate-500 flex items-center justify-center h-full">Log meals to populate this chart.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyFoods}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={(v) => String(v).slice(5)} />
                  <YAxis tick={{ fontSize: 11 }} width={42} />
                  <Tooltip />
                  <Bar dataKey="calories" fill="#059669" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="lg:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h3 className="font-semibold text-slate-900 dark:text-white mb-4">Macro Split (Today)</h3>
          <div className="h-48">
            {macroPieData.length === 0 ? (
              <p className="text-xs text-slate-500 flex items-center justify-center h-full text-center">No macros logged today yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={macroPieData} dataKey="value" nameKey="name" innerRadius={42} outerRadius={68} paddingAngle={3}>
                    {macroPieData.map((_, i) => (
                      <Cell key={i} fill={MACRO_COLORS[i % MACRO_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="flex justify-center gap-4 text-[11px] text-slate-600 dark:text-slate-400">
            <span>Protein {consumed.protein}g</span>
            <span>Carbs {consumed.carbs}g</span>
            <span>Fat {consumed.fat}g</span>
          </div>
        </div>

        <div className="lg:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h3 className="font-semibold text-slate-900 dark:text-white mb-4">Weight Trend (kg)</h3>
          <div className="h-56">
            {weeklyWeight.length < 2 ? (
              <p className="text-xs text-slate-500 flex items-center justify-center h-full text-center">Log at least 2 weigh-ins to plot trend.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={weeklyWeight}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={(v) => String(v).slice(5)} />
                  <YAxis domain={['auto', 'auto']} tick={{ fontSize: 10 }} width={36} />
                  <Tooltip />
                  <Line type="monotone" dataKey="weightKg" stroke="#059669" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
