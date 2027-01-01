import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ConfirmModal } from '../components/ConfirmModal.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest } from '../services/api.ts';
import type { NutritionMetrics, UserProfile } from '../types/index.ts';

export function ProfilePage() {
  const { user, logout, updateLocalProfile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState<UserProfile | null>(null);
  const [metrics, setMetrics] = useState<NutritionMetrics | null>(null);
  const [allergiesText, setAllergiesText] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  useEffect(() => {
    apiRequest<{ profile: UserProfile; metrics: NutritionMetrics }>('/profile')
      .then((res) => {
        setForm(res.profile);
        setMetrics(res.metrics);
        setAllergiesText(res.profile.allergies.join(', '));
      })
      .catch(() => {});
  }, []);

  if (!form) return null;

  const saveProfile = async () => {
    setSaving(true);
    try {
      const payload = {
        ...form,
        allergies: allergiesText.split(',').map((s) => s.trim()).filter(Boolean),
      };
      const res = await apiRequest<{ profile: UserProfile; metrics: NutritionMetrics }>('/profile', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setForm(res.profile);
      setMetrics(res.metrics);
      updateLocalProfile(res.profile);
      showToast('Profile and nutrition targets updated', 'success');
    } catch (err) {
      showToast('Could not save profile', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    try {
      await apiRequest('/profile', { method: 'DELETE' });
      await logout();
      showToast('Account permanently deleted', 'info');
      navigate('/');
    } catch (err) {
      setDeleteOpen(false);
      showToast('Could not delete account', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Nutrition Profile</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Update your body measurements, activity level, diet preferences, allergies, and INR budget.
        </p>
      </div>

      {metrics && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h3 className="font-semibold text-sm text-slate-900 dark:text-white">Calculated Requirements</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
            <div><p className="text-xs text-slate-500">BMI</p><p className="font-mono font-bold tabular-nums">{metrics.bmi.value ?? '—'} <span className="text-xs font-normal text-slate-500">{metrics.bmi.unit}</span></p><p className="text-[11px] text-slate-500">{metrics.bmi.category}</p></div>
            <div><p className="text-xs text-slate-500">BMR</p><p className="font-mono font-bold tabular-nums">{metrics.bmr.value ?? '—'} <span className="text-xs font-normal text-slate-500">kcal</span></p></div>
            <div><p className="text-xs text-slate-500">TDEE</p><p className="font-mono font-bold tabular-nums">{metrics.tdee.value ?? '—'} <span className="text-xs font-normal text-slate-500">kcal</span></p></div>
            <div><p className="text-xs text-slate-500">Daily Target</p><p className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">{metrics.targets.calories ?? '—'} <span className="text-xs font-normal text-slate-500">kcal</span></p></div>
          </div>
          {metrics.limitationNote && <p className="text-[11px] text-slate-500">{metrics.limitationNote}</p>}
        </section>
      )}

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <label>Full Name<input type="text" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2" /></label>
          <label>Age<input type="number" value={form.age ?? ''} onChange={(e) => setForm({ ...form, age: e.target.value ? Number(e.target.value) : null })} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 tabular-nums" /></label>
          <label>Height (cm)<input type="number" value={form.heightCm ?? ''} onChange={(e) => setForm({ ...form, heightCm: e.target.value ? Number(e.target.value) : null })} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 tabular-nums" /></label>
          <label>Weight (kg)<input type="number" step="0.1" value={form.weightKg ?? ''} onChange={(e) => setForm({ ...form, weightKg: e.target.value ? Number(e.target.value) : null })} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 tabular-nums" /></label>
          <label>Activity Level
            <select value={form.activityLevel} onChange={(e) => setForm({ ...form, activityLevel: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2">
              <option value="sedentary">Sedentary</option>
              <option value="lightly_active">Lightly active</option>
              <option value="moderately_active">Moderately active</option>
              <option value="very_active">Very active</option>
              <option value="extremely_active">Extremely active</option>
            </select>
          </label>
          <label>Fitness Goal
            <select value={form.fitnessGoal} onChange={(e) => setForm({ ...form, fitnessGoal: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2">
              <option value="healthy_weight_management">Healthy weight management</option>
              <option value="muscle_building">Muscle building</option>
              <option value="weight_maintenance">Weight maintenance</option>
              <option value="improved_nutrition">Improved nutrition</option>
              <option value="general_fitness">General fitness</option>
              <option value="improved_eating_habits">Improved eating habits</option>
            </select>
          </label>
          <label>Daily Budget (₹ INR)<input type="number" value={form.dailyBudgetInr} onChange={(e) => setForm({ ...form, dailyBudgetInr: Number(e.target.value) || 200 })} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 tabular-nums" /></label>
          <label>Allergies (comma-separated)<input type="text" value={allergiesText} onChange={(e) => setAllergiesText(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2" /></label>
        </div>

        <div className="pt-2 flex items-center justify-between gap-4">
          <button type="button" disabled={saving} onClick={saveProfile} className="px-5 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60">
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
          {!user?.isDemo && (
            <button type="button" onClick={() => setDeleteOpen(true)} className="text-xs font-medium text-rose-600 hover:underline">
              Delete Account
            </button>
          )}
        </div>
      </section>

      <ConfirmModal
        open={deleteOpen}
        title="Delete your account permanently?"
        description="This permanently erases your profile, food diary, hydration history, chat conversations, pantry, and meal plans."
        confirmLabel="Delete Account"
        destructive
        onConfirm={handleDeleteAccount}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  );
}
