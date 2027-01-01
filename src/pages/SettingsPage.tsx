import { useEffect, useState } from 'react';
import { Bell, CheckCircle2, Moon, Sun, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest } from '../services/api.ts';
import type { AIProviderId, AIStatus, UserSettings } from '../types/index.ts';

export function SettingsPage() {
  const { settings, updateLocalSettings } = useAuth();
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();

  const [aiStatus, setAiStatus] = useState<AIStatus | null>(null);
  const [testing, setTesting] = useState<AIProviderId | null>(null);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string; latencyMs: number } | null>(null);
  const [localSettings, setLocalSettings] = useState<UserSettings | null>(settings);

  useEffect(() => {
    setLocalSettings(settings);
  }, [settings]);

  useEffect(() => {
    apiRequest<AIStatus>('/ai/status').then(setAiStatus).catch(() => {});
  }, []);

  const saveSettings = async (patch: Partial<UserSettings>) => {
    if (!localSettings) return;
    const next = { ...localSettings, ...patch };
    setLocalSettings(next);
    try {
      const res = await apiRequest<{ settings: UserSettings }>('/profile/settings', {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      updateLocalSettings(res.settings);
      apiRequest<AIStatus>('/ai/status').then(setAiStatus).catch(() => {});
      showToast('Settings saved', 'success');
    } catch (err) {
      showToast('Could not save settings', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  const testProvider = async (provider: AIProviderId) => {
    setTesting(provider);
    setTestResult(null);
    try {
      const res = await apiRequest<{ ok: boolean; message: string; latencyMs: number }>('/ai/test', {
        method: 'POST',
        body: JSON.stringify({ provider }),
      });
      setTestResult(res);
    } catch (err) {
      setTestResult({ ok: false, latencyMs: 0, message: err instanceof Error ? err.message : 'Connection failed.' });
    } finally {
      setTesting(null);
    }
  };

  const requestNotifPermission = async () => {
    if (!('Notification' in window)) {
      showToast('Browser notifications unavailable', 'info');
      return;
    }
    const perm = await Notification.requestPermission();
    showToast(`Browser notification permission: ${perm}`, perm === 'granted' ? 'success' : 'info');
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Settings</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Manage AI provider preferences, privacy consent, reminders, and appearance.
        </p>
      </div>

      {/* AI Provider Panel (No API key inputs — keys remain strictly on the server) */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div>
          <h3 className="font-semibold text-slate-900 dark:text-white">AI Provider Configuration</h3>
          <p className="text-xs text-slate-500 mt-1">
            Choose Groq for fast text responses, Google Gemini for vision, or xAI Grok. API keys stay on the server and are never shown in the browser.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {(['groq', 'gemini', 'grok'] as const).map((id) => {
            const info = aiStatus?.providers[id];
            const isSelected = localSettings?.aiProvider === id;
            return (
              <div
                key={id}
                className={`rounded-xl border p-4 space-y-3 ${isSelected ? 'border-emerald-600 bg-emerald-50/40 dark:bg-emerald-950/25' : 'border-slate-200 dark:border-slate-700'}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-sm text-slate-900 dark:text-white">
                      {id === 'groq' ? 'Groq' : id === 'gemini' ? 'Google Gemini' : 'xAI Grok'}
                    </p>
                    <p className="font-mono text-[11px] text-slate-500 mt-0.5">{info?.model || '—'}</p>
                  </div>
                  <span className={`text-xs font-medium ${info?.configured ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'}`}>
                    {info?.configured ? 'Configured' : 'Not configured'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => saveSettings({ aiProvider: id })}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium ${isSelected ? 'bg-emerald-600 text-white' : 'border border-slate-300 dark:border-slate-700'}`}
                  >
                    {isSelected ? 'Selected' : 'Use Provider'}
                  </button>
                  <button
                    type="button"
                    disabled={testing === id}
                    onClick={() => testProvider(id)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium disabled:opacity-50"
                  >
                    {testing === id ? 'Testing...' : 'Test Connection'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {testResult && (
          <div className={`flex items-center gap-2 text-xs rounded-lg p-3 border ${testResult.ok ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800 dark:border-emerald-800/50 dark:bg-emerald-950/30 dark:text-emerald-200' : 'border-rose-200 bg-rose-50/70 text-rose-800 dark:border-rose-800/50 dark:bg-rose-950/30 dark:text-rose-200'}`}>
            {testResult.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
            <span>{testResult.message} {testResult.latencyMs > 0 ? `(${testResult.latencyMs} ms)` : ''}</span>
          </div>
        )}

        <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300">
          <label className="flex items-start gap-2.5">
            <input
              type="checkbox"
              checked={Boolean(localSettings?.aiFallbackEnabled)}
              onChange={(e) => saveSettings({ aiFallbackEnabled: e.target.checked })}
              className="mt-0.5 rounded border-slate-300 text-emerald-600"
            />
            <span>Enable fallback to another configured provider when the selected provider hits a temporary quota or service issue.</span>
          </label>
          <label className="flex items-start gap-2.5">
            <input
              type="checkbox"
              checked={Boolean(localSettings?.aiDataConsent)}
              onChange={(e) => saveSettings({ aiDataConsent: e.target.checked })}
              className="mt-0.5 rounded border-slate-300 text-emerald-600"
            />
            <span>I consent to sending relevant nutrition preferences to a backup AI provider if fallback is triggered.</span>
          </label>
        </div>
      </section>

      {/* Reminders */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-semibold text-slate-900 dark:text-white">Meal &amp; Hydration Reminders</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Browser-based reminders only fire while NutriGuide AI is open in an active browser tab.
            </p>
          </div>
          <button type="button" onClick={requestNotifPermission} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium shrink-0">
            <Bell className="w-3.5 h-3.5" /> Enable Browser Alerts
          </button>
        </div>
        {localSettings && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            {(['breakfast', 'lunch', 'dinner'] as const).map((meal) => (
              <div key={meal} className="flex items-center justify-between p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                <label className="flex items-center gap-2 capitalize font-medium">
                  <input
                    type="checkbox"
                    checked={localSettings.reminders[meal].enabled}
                    onChange={(e) =>
                      saveSettings({
                        reminders: {
                          ...localSettings.reminders,
                          [meal]: { ...localSettings.reminders[meal], enabled: e.target.checked },
                        },
                      })
                    }
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  {meal}
                </label>
                <span className="font-mono text-slate-500 tabular-nums">{localSettings.reminders[meal].time}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Appearance */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex items-center justify-between gap-4">
        <div>
          <h3 className="font-semibold text-slate-900 dark:text-white">Appearance</h3>
          <p className="text-xs text-slate-500 mt-0.5">Switch between light and dark color themes.</p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => {
              setTheme('light');
              saveSettings({ theme: 'light' });
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium ${theme === 'light' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 dark:text-slate-400'}`}
          >
            <Sun className="w-3.5 h-3.5" /> Light
          </button>
          <button
            type="button"
            onClick={() => {
              setTheme('dark');
              saveSettings({ theme: 'dark' });
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium ${theme === 'dark' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'}`}
          >
            <Moon className="w-3.5 h-3.5" /> Dark
          </button>
        </div>
      </section>
    </div>
  );
}
