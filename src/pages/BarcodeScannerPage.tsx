import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Barcode, Camera, Plus, Search, StopCircle } from 'lucide-react';
import { useToast } from '../context/ToastContext.tsx';
import { apiRequest, todayIso } from '../services/api.ts';

interface ProductResult {
  barcode: string;
  name: string;
  brand: string | null;
  imageUrl: string | null;
  ingredients: string | null;
  servingSize: string;
  allergens: string[];
  per100g: {
    calories: number | null;
    protein: number | null;
    carbs: number | null;
    fat: number | null;
    fiber: number | null;
    sugar: number | null;
    sodiumMg: number | null;
  };
  source: string;
}

export function BarcodeScannerPage() {
  const { showToast } = useToast();
  const [code, setCode] = useState('8901491101837');
  const [loading, setLoading] = useState(false);
  const [product, setProduct] = useState<ProductResult | null>(null);
  const [error, setError] = useState('');
  const [grams, setGrams] = useState(100);
  const [mealType, setMealType] = useState<'breakfast' | 'lunch' | 'dinner' | 'snacks'>('snacks');
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const lookup = async (targetCode?: string) => {
    const clean = (targetCode ?? code).replace(/[^0-9]/g, '');
    if (clean.length < 6) {
      setError('Enter a valid barcode (6–18 digits).');
      return;
    }
    setLoading(true);
    setError('');
    setProduct(null);
    try {
      const res = await apiRequest<{ product: ProductResult }>(`/foods/barcode/${clean}`);
      setProduct(res.product);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Barcode not found.');
    } finally {
      setLoading(false);
    }
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraActive(false);
  };

  const startCamera = async () => {
    const BarcodeDetectorCtor = (window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => { detect: (v: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> } }).BarcodeDetector;
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera access is not available in this browser. Please enter the barcode manually.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      }, 80);

      if (BarcodeDetectorCtor) {
        const detector = new BarcodeDetectorCtor({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
        const poll = setInterval(async () => {
          if (!streamRef.current || !videoRef.current) {
            clearInterval(poll);
            return;
          }
          try {
            const found = await detector.detect(videoRef.current);
            if (found[0]?.rawValue) {
              clearInterval(poll);
              stopCamera();
              setCode(found[0].rawValue);
              lookup(found[0].rawValue);
            }
          } catch {
            // continue scanning
          }
        }, 700);
      } else {
        showToast('Live barcode decoding unsupported in this browser', 'info', 'Type the printed digits manually.');
      }
    } catch {
      setError('Could not access camera. Check browser permissions or enter the barcode manually.');
    }
  };

  const addToDiary = async () => {
    if (!product) return;
    const f = grams / 100;
    try {
      await apiRequest('/foods/logs', {
        method: 'POST',
        body: JSON.stringify({
          logDate: todayIso(),
          mealType,
          foodName: product.brand ? `${product.name} (${product.brand})` : product.name,
          servingLabel: `${grams}g`,
          quantity: 1,
          calories: Math.round((product.per100g.calories ?? 0) * f),
          protein: Math.round((product.per100g.protein ?? 0) * f * 10) / 10,
          carbs: Math.round((product.per100g.carbs ?? 0) * f * 10) / 10,
          fat: Math.round((product.per100g.fat ?? 0) * f * 10) / 10,
          fiber: Math.round((product.per100g.fiber ?? 0) * f * 10) / 10,
          estimatedCostInr: 0,
          dataSource: 'Open Food Facts',
        }),
      });
      showToast('Added product to Food Diary', 'success');
    } catch (err) {
      showToast('Could not log product', 'error', err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Smart Barcode Scanner</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Look up packaged food labels live from Open Food Facts by camera scan or barcode number.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Barcode className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Enter EAN / UPC barcode digits..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent pl-9 pr-3 py-2.5 text-sm font-mono tabular-nums"
            />
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => lookup()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap"
          >
            <Search className="w-4 h-4" /> {loading ? 'Searching...' : 'Look Up'}
          </button>
          <button
            type="button"
            onClick={cameraActive ? stopCamera : startCamera}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium whitespace-nowrap"
          >
            {cameraActive ? <StopCircle className="w-4 h-4 text-rose-500" /> : <Camera className="w-4 h-4" />}
            {cameraActive ? 'Stop Camera' : 'Use Camera'}
          </button>
        </div>

        {cameraActive && (
          <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 max-h-64 bg-black">
            <video ref={videoRef} autoPlay playsInline className="w-full h-64 object-cover" />
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-800/50 bg-amber-50/70 dark:bg-amber-950/30 p-4 text-sm text-amber-900 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span>{error}</span>
            <Link to="/food-diary" className="text-xs font-semibold underline shrink-0">
              Add Manually in Food Diary
            </Link>
          </div>
        )}
      </div>

      {product && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 grid grid-cols-1 md:grid-cols-12 gap-6">
          <div className="md:col-span-4 flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-800/40 rounded-xl p-4">
            {product.imageUrl ? (
              <img src={product.imageUrl} alt={product.name} referrerPolicy="no-referrer" className="max-h-48 object-contain rounded-lg" />
            ) : (
              <Barcode className="w-12 h-12 text-slate-300" />
            )}
            <p className="mt-2 font-mono text-xs text-slate-500">{product.barcode} · {product.source}</p>
          </div>

          <div className="md:col-span-8 space-y-4">
            <div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">{product.name}</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {product.brand || 'Brand unavailable'} · Label serving: {product.servingSize}
              </p>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 text-sm pt-2 border-t border-slate-100 dark:border-slate-800">
              {[
                ['Calories', product.per100g.calories != null ? `${product.per100g.calories} kcal` : 'Unavailable'],
                ['Protein', product.per100g.protein != null ? `${product.per100g.protein} g` : 'Unavailable'],
                ['Carbs', product.per100g.carbs != null ? `${product.per100g.carbs} g` : 'Unavailable'],
                ['Fat', product.per100g.fat != null ? `${product.per100g.fat} g` : 'Unavailable'],
                ['Fiber', product.per100g.fiber != null ? `${product.per100g.fiber} g` : 'Unavailable'],
                ['Sugar', product.per100g.sugar != null ? `${product.per100g.sugar} g` : 'Unavailable'],
                ['Sodium', product.per100g.sodiumMg != null ? `${product.per100g.sodiumMg} mg` : 'Unavailable'],
              ].map(([k, v]) => (
                <div key={k}>
                  <p className="text-[11px] text-slate-500">{k} / 100g</p>
                  <p className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">{v}</p>
                </div>
              ))}
            </div>

            {product.ingredients && (
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                <strong className="text-slate-800 dark:text-slate-200">Ingredients:</strong> {product.ingredients}
              </p>
            )}

            {product.allergens.length > 0 && (
              <p className="text-xs text-amber-800 dark:text-amber-300">
                <strong>Listed allergens:</strong> {product.allergens.join(', ')}
              </p>
            )}

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-end gap-3">
              <label className="text-xs">
                Portion (g)
                <input
                  type="number"
                  min={5}
                  max={2000}
                  value={grams}
                  onChange={(e) => setGrams(Math.max(5, Number(e.target.value) || 100))}
                  className="mt-1 block w-24 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2 text-sm tabular-nums"
                />
              </label>
              <label className="text-xs">
                Meal
                <select
                  value={mealType}
                  onChange={(e) => setMealType(e.target.value as typeof mealType)}
                  className="mt-1 block rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="breakfast">Breakfast</option>
                  <option value="lunch">Lunch</option>
                  <option value="dinner">Dinner</option>
                  <option value="snacks">Snacks</option>
                </select>
              </label>
              <button
                type="button"
                onClick={addToDiary}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
              >
                <Plus className="w-4 h-4" /> Add to Food Diary
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
