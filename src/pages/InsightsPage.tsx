import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { RefreshCw } from 'lucide-react';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest, todayIso } from '../services/api.ts';

interface InsightCard {
  title: string;
  message: string;
  category: string;
  tone: 'info' | 'positive' | 'caution';
}

export function InsightsPage() {
  const { showToast } = useToast();
  const [insights, setInsights] = useState<InsightCard[]>([]);
  const [aiSummary, setAiSummary] = useState('');
  const [generating, setGenerating] = useState(false);
  const generationController = useRef<AbortController | null>(null);

  useEffect(() => {
    apiRequest<{ insights: InsightCard[] }>(`/nutrition/summary?date=${todayIso()}`)
      .then((d) => setInsights(d.insights))
      .catch(() => {});
  }, []);

  const generateAiSummary = async () => {
    const controller = new AbortController();
    generationController.current = controller;
    setGenerating(true);
    try {
      const res = await apiRequest<{ summary: string }>('/ai/generate-insights', {
        method: 'POST',
        signal: controller.signal,
      });
      setAiSummary(res.summary);
      showToast('AI nutrition summary ready', 'success');
    } catch (err) {
      if (!controller.signal.aborted) {
        showToast('Could not generate summary', 'info', err instanceof Error ? err.message : undefined);
      }
    } finally {
      setGenerating(false);
      generationController.current = null;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Nutrition Insights</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Observations grounded strictly in your actual logged food, hydration, and budget records.
          </p>
        </div>
        <button
          type="button"
          onClick={generating ? () => generationController.current?.abort() : generateAiSummary}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap"
        >
          <RefreshCw className={`w-4 h-4 ${generating ? 'animate-spin' : ''}`} />
          {generating ? 'Cancel Analysis' : 'Generate AI Summary'}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {insights.map((ins) => (
          <article key={ins.title} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <p className="text-xs text-slate-500 capitalize">{ins.category}</p>
            <h3 className={`mt-1 text-base font-semibold ${ins.tone === 'positive' ? 'text-emerald-700 dark:text-emerald-400' : ins.tone === 'caution' ? 'text-amber-700 dark:text-amber-400' : 'text-slate-900 dark:text-white'}`}>
              {ins.title}
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{ins.message}</p>
          </article>
        ))}
      </div>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h3 className="font-semibold text-slate-900 dark:text-white mb-3">AI Narrative Summary</h3>
        {aiSummary ? (
          <div className="prose prose-sm dark:prose-invert max-w-none">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{aiSummary}</ReactMarkdown>
          </div>
        ) : (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Click &ldquo;Generate AI Summary&rdquo; to analyze your last 14 days of recorded food logs for practical Indian meal adjustments.
          </p>
        )}
      </section>
    </div>
  );
}
