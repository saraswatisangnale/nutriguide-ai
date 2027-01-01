import { useRef, useState } from 'react';
import { Camera, Plus, StopCircle, Upload } from 'lucide-react';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest, todayIso } from '../services/api.ts';

interface ScannedItem {
  name: string;
  possibleIngredients: string[];
  estimatedPortion: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  confidence: 'low' | 'medium' | 'high';
}

interface ScanAnalysis {
  items: ScannedItem[];
  observations: string[];
  suggestedAlternatives: string[];
  limitations: string[];
}

export function FoodScannerPage() {
  const { showToast } = useToast();
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [note, setNote] = useState('');
  const [mealType, setMealType] = useState<'breakfast' | 'lunch' | 'dinner' | 'snacks'>('lunch');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<ScanAnalysis | null>(null);
  const [providerUsed, setProviderUsed] = useState('');
  const [error, setError] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const analysisController = useRef<AbortController | null>(null);

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a JPEG, PNG, or WebP food photo.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setError('Image must be smaller than 6 MB.');
      return;
    }
    setError('');
    setAnalysis(null);
    const reader = new FileReader();
    reader.onload = () => setPreviewUrl(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraActive(false);
  };

  const startCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera is not supported in this browser. Upload a photo instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      }, 80);
    } catch {
      setError('Camera access was denied. Please upload a food image instead.');
    }
  };

  const capturePhoto = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
    setPreviewUrl(canvas.toDataURL('image/jpeg', 0.85));
    setAnalysis(null);
    stopCamera();
  };

  const analyzeImage = async () => {
    if (!previewUrl) return;
    const controller = new AbortController();
    analysisController.current = controller;
    setAnalyzing(true);
    setError('');
    try {
      const res = await apiRequest<{ analysis: ScanAnalysis; providerUsed: string }>('/ai/analyze-food', {
        method: 'POST',
        body: JSON.stringify({ imageDataUrl: previewUrl, note }),
        signal: controller.signal,
      });
      setAnalysis(res.analysis);
      setProviderUsed(res.providerUsed);
      showToast('Analysis ready — review estimates below', 'success');
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : 'Could not analyze image.');
      }
    } finally {
      setAnalyzing(false);
      analysisController.current = null;
    }
  };

  const cancelAnalysis = () => analysisController.current?.abort();

  const updateItemField = (idx: number, field: keyof ScannedItem, value: string | number) => {
    if (!analysis) return;
    const next = [...analysis.items];
    next[idx] = { ...next[idx], [field]: value };
    setAnalysis({ ...analysis, items: next });
  };

  const addItemToDiary = async (item: ScannedItem) => {
    try {
      await apiRequest('/foods/logs', {
        method: 'POST',
        body: JSON.stringify({
          logDate: todayIso(),
          mealType,
          foodName: item.name,
          servingLabel: item.estimatedPortion,
          quantity: 1,
          calories: item.calories,
          protein: item.protein,
          carbs: item.carbs,
          fat: item.fat,
          fiber: item.fiber,
          estimatedCostInr: 0,
          dataSource: `AI Photo Estimate (${providerUsed || 'Vision'})`,
        }),
      });
      showToast(`Logged ${item.name} to Food Diary`, 'success');
    } catch (err) {
      showToast('Could not log item', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">AI Food Scanner</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Upload or capture a meal photograph for estimated item identification and macros. Review and edit before saving.
        </p>
      </div>

      <div className="rounded-xl border border-amber-200 dark:border-amber-800/50 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200">
        Important: Image-based nutrition values are approximate estimates. Photographs cannot reliably detect hidden ingredients, cooking oils, or allergens.
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap gap-2">
            <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700">
              <Upload className="w-4 h-4" /> Upload Photo
              <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFile(e.target.files?.[0])} />
            </label>
            <button
              type="button"
              onClick={cameraActive ? stopCamera : startCamera}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium"
            >
              {cameraActive ? <StopCircle className="w-4 h-4 text-rose-500" /> : <Camera className="w-4 h-4" />}
              {cameraActive ? 'Close Camera' : 'Use Camera'}
            </button>
          </div>

          {cameraActive && (
            <div className="space-y-2">
              <video ref={videoRef} autoPlay playsInline className="w-full h-60 object-cover rounded-xl bg-black" />
              <button
                type="button"
                onClick={capturePhoto}
                className="w-full py-2 rounded-lg bg-slate-900 text-white text-sm font-medium"
              >
                Capture Photograph
              </button>
            </div>
          )}

          {previewUrl && !cameraActive && (
            <img src={previewUrl} alt="Selected meal preview" className="w-full h-64 object-cover rounded-xl border border-slate-200 dark:border-slate-700" />
          )}

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional context (e.g. homemade with 1 tsp ghee)"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm"
          />

          <div className="flex items-center gap-2">
            <select
              value={mealType}
              onChange={(e) => setMealType(e.target.value as typeof mealType)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="breakfast">Breakfast</option>
              <option value="lunch">Lunch</option>
              <option value="dinner">Dinner</option>
              <option value="snacks">Snacks</option>
            </select>
            <button
              type="button"
              disabled={!previewUrl && !analyzing}
              onClick={analyzing ? cancelAnalysis : analyzeImage}
              className="flex-1 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50"
            >
              {analyzing ? 'Cancel Food Analysis' : 'Analyze Food Photo'}
            </button>
          </div>

          {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h3 className="font-semibold text-slate-900 dark:text-white">
            Estimated Breakdown {providerUsed && <span className="text-xs font-normal text-slate-500">· {providerUsed}</span>}
          </h3>
          {!analysis ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-10 text-center">
              Upload or capture a food photo and click Analyze to review editable calorie and macro estimates.
            </p>
          ) : (
            <div className="space-y-4">
              {analysis.items.map((item, idx) => (
                <div key={idx} className="pb-4 border-b border-slate-100 dark:border-slate-800 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) => updateItemField(idx, 'name', e.target.value)}
                      className="font-semibold text-sm text-slate-900 dark:text-white bg-transparent border-b border-transparent focus:border-emerald-500 outline-none flex-1"
                    />
                    <span className="text-xs text-slate-500 capitalize">Confidence: {item.confidence}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                    <label>Portion<input type="text" value={item.estimatedPortion} onChange={(e) => updateItemField(idx, 'estimatedPortion', e.target.value)} className="mt-0.5 w-full rounded border border-slate-300 dark:border-slate-700 bg-transparent px-2 py-1" /></label>
                    <label>kcal<input type="number" value={item.calories} onChange={(e) => updateItemField(idx, 'calories', Number(e.target.value) || 0)} className="mt-0.5 w-full rounded border border-slate-300 dark:border-slate-700 bg-transparent px-2 py-1 tabular-nums" /></label>
                    <label>Protein (g)<input type="number" value={item.protein} onChange={(e) => updateItemField(idx, 'protein', Number(e.target.value) || 0)} className="mt-0.5 w-full rounded border border-slate-300 dark:border-slate-700 bg-transparent px-2 py-1 tabular-nums" /></label>
                    <label>Carbs (g)<input type="number" value={item.carbs} onChange={(e) => updateItemField(idx, 'carbs', Number(e.target.value) || 0)} className="mt-0.5 w-full rounded border border-slate-300 dark:border-slate-700 bg-transparent px-2 py-1 tabular-nums" /></label>
                    <label>Fat (g)<input type="number" value={item.fat} onChange={(e) => updateItemField(idx, 'fat', Number(e.target.value) || 0)} className="mt-0.5 w-full rounded border border-slate-300 dark:border-slate-700 bg-transparent px-2 py-1 tabular-nums" /></label>
                  </div>
                  {item.possibleIngredients.length > 0 && (
                    <p className="text-[11px] text-slate-500">Possible ingredients: {item.possibleIngredients.join(', ')}</p>
                  )}
                  <button
                    type="button"
                    onClick={() => addItemToDiary(item)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200 hover:bg-emerald-100"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Corrected Estimate to Diary
                  </button>
                </div>
              ))}

              {analysis.observations.length > 0 && (
                <div className="text-xs text-slate-600 dark:text-slate-400">
                  <strong className="text-slate-900 dark:text-white">Observations:</strong> {analysis.observations.join(' ')}
                </div>
              )}
              {analysis.suggestedAlternatives.length > 0 && (
                <div className="text-xs text-slate-600 dark:text-slate-400">
                  <strong className="text-slate-900 dark:text-white">Alternatives:</strong> {analysis.suggestedAlternatives.join(' · ')}
                </div>
              )}
              {analysis.limitations.length > 0 && (
                <div className="text-xs text-amber-800 dark:text-amber-300">
                  <strong>Limitations:</strong> {analysis.limitations.join(' ')}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
