import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ChevronDown,
  Moon,
  Sun,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo.tsx';
import { ImageWithFallback } from '../components/ImageWithFallback.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { useToast } from '../context/ToastContext.tsx';

const HERO_IMAGE = '/src/assets/images/hero_indian_wellness_bowl_1798568360762.jpg';
const SCANNER_IMAGE = '/src/assets/images/feature_food_scanner_1798568360454.jpg';
const MEALPREP_IMAGE = '/src/assets/images/feature_meal_prep_1798568362117.jpg';
const PANTRY_IMAGE = '/src/assets/images/feature_pantry_ingredients_1798568363497.jpg';

const FAQS = [
  {
    q: 'How are calorie and macronutrient targets calculated?',
    a: 'Adult estimates use the deterministic Mifflin-St Jeor equation (1990) combined with standard activity multipliers on the backend. Adult deficit formulas are never applied to users under 18 years old.',
  },
  {
    q: 'Which AI providers does NutriGuide AI support?',
    a: 'NutriGuide AI supports Groq, Google Gemini, and xAI Grok. API keys remain strictly on the backend server and are never exposed to the browser.',
  },
  {
    q: 'Are food image scans and barcode nutrition exact?',
    a: 'Packaged food lookups use Open Food Facts when available. Photo-based food scans are clearly labeled as estimates requiring user confirmation, because photographs cannot reliably detect hidden oils or allergens.',
  },
  {
    q: 'Does it support Indian regional cuisines and budgets in INR?',
    a: 'Yes. It includes Gujarati, Punjabi, South Indian, Maharashtrian, Bengali, and Rajasthani preferences, a curated Indian food dataset referencing IFCT values, and meal budgeting in Indian Rupees (₹).',
  },
];

export function LandingPage() {
  const { user, loginDemo } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [demoLoading, setDemoLoading] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Interactive client-side preview calculator (purely Mifflin-St Jeor formula)
  const [prevWeight, setPrevWeight] = useState(68);
  const [prevHeight, setPrevHeight] = useState(172);
  const [prevAge, setPrevAge] = useState(23);
  const [prevActivity, setPrevActivity] = useState(1.55);

  const previewBmi = Math.round((prevWeight / ((prevHeight / 100) * (prevHeight / 100))) * 10) / 10;
  const previewBmr = Math.round(10 * prevWeight + 6.25 * prevHeight - 5 * prevAge - 78);
  const previewTdee = Math.round(previewBmr * prevActivity);
  const previewProtein = Math.round((previewTdee * 0.22) / 4);

  const handleTryDemo = async () => {
    setDemoLoading(true);
    try {
      await loginDemo();
      navigate('/dashboard');
    } catch (err) {
      showToast('Could not start demo mode', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAF9] dark:bg-[#111827] text-[#1F2937] dark:text-[#F3F4F6]">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-40 h-16 px-6 lg:px-10 border-b border-slate-200/80 dark:border-slate-800/80 bg-[#F8FAF9]/90 dark:bg-[#111827]/90 backdrop-blur-md">
        <div className="max-w-[1200px] mx-auto h-full flex items-center justify-between gap-8">
          <Link to="/" className="whitespace-nowrap shrink-0">
            <BrandLogo />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a href="#features" className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#preview" className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0">
              Calculator
            </a>
            <a href="#faq" className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0">
              FAQ
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <Link
              to={user ? '/dashboard' : '/auth?mode=register'}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
            >
              {user ? 'Open Dashboard' : 'Get Started'}
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-[1200px] mx-auto px-6 lg:px-10">
        {/* Hero Split */}
        <section className="py-12 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400 mb-3">
              Personalized Nutrition & Meal Planning
            </p>
            <h1 className="font-display font-bold tracking-tight text-slate-900 dark:text-white leading-[1.08] text-[clamp(2.35rem,4.2vw,3.75rem)]">
              Eat Smarter. Live Healthier. Powered by AI.
            </h1>
            <p className="mt-5 text-[16px] leading-relaxed text-slate-600 dark:text-slate-300 max-w-xl">
              Your intelligent nutrition companion for personalized meal planning, smarter food choices, and sustainable healthy living—built with Indian regional cuisines, budget awareness, and evidence-based calculations.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to={user ? '/dashboard' : '/auth?mode=register'}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors whitespace-nowrap"
              >
                Create Free Account <ArrowRight className="w-4 h-4" />
              </Link>
              <button
                type="button"
                onClick={handleTryDemo}
                disabled={demoLoading}
                className="px-5 py-3 text-sm font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-white dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                {demoLoading ? 'Opening Demo...' : 'Try Demo Mode'}
              </button>
              {!user && (
                <Link
                  to="/auth?mode=login"
                  className="px-3 py-3 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-400 whitespace-nowrap"
                >
                  Sign In
                </Link>
              )}
            </div>

            <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>Mifflin-St Jeor Calculator</span>
              <span aria-hidden="true">·</span>
              <span>Groq, Gemini &amp; Grok Ready</span>
              <span aria-hidden="true">·</span>
              <span>Open Food Facts Barcodes</span>
              <span aria-hidden="true">·</span>
              <span>INR Budget Planning</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[320px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <ImageWithFallback
                src={HERO_IMAGE}
                alt="Balanced Indian nutrition bowl with grilled paneer, foxtail millet, yellow moong dal, spinach, and seeds"
                className="w-full h-full object-cover"
                fallbackLabel="Balanced Indian Meal Bowl"
              />
            </div>
          </div>
        </section>

        {/* Full-width 4-column quantitative highlights strip */}
        <section className="py-6 border-y border-slate-200 dark:border-slate-800 grid grid-cols-2 lg:grid-cols-4 gap-6">
          <div>
            <p className="font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">30+ Foods</p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Curated Indian IFCT &amp; USDA reference staples</p>
          </div>
          <div>
            <p className="font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">6 Cuisines</p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Gujarati, Punjabi, South Indian, Maharashtrian &amp; more</p>
          </div>
          <div>
            <p className="font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">5 Meal Slots</p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">1-day &amp; 7-day structured plans with grocery sync</p>
          </div>
          <div>
            <p className="font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">₹100–₹300+</p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">Realistic student and family daily food budgeting</p>
          </div>
        </section>

        {/* Interactive Application Preview */}
        <section id="preview" className="py-16 lg:py-20">
          <div className="max-w-2xl mb-8">
            <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Deterministic Nutrition Estimator
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Adjust your measurements below to preview how NutriGuide AI computes baseline adult requirements before personalizing meal plans.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 lg:p-8">
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Weight (kg)</span>
                <input
                  type="number"
                  min={30}
                  max={200}
                  value={prevWeight}
                  onChange={(e) => setPrevWeight(Math.max(30, Number(e.target.value) || 68))}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm font-mono tabular-nums"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Height (cm)</span>
                <input
                  type="number"
                  min={120}
                  max={230}
                  value={prevHeight}
                  onChange={(e) => setPrevHeight(Math.max(120, Number(e.target.value) || 172))}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm font-mono tabular-nums"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Age (years, adult 18+)</span>
                <input
                  type="number"
                  min={18}
                  max={100}
                  value={prevAge}
                  onChange={(e) => setPrevAge(Math.max(18, Number(e.target.value) || 23))}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm font-mono tabular-nums"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Activity Level</span>
                <select
                  value={prevActivity}
                  onChange={(e) => setPrevActivity(Number(e.target.value))}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm"
                >
                  <option value={1.2}>Sedentary (1.2×)</option>
                  <option value={1.375}>Lightly active (1.375×)</option>
                  <option value={1.55}>Moderately active (1.55×)</option>
                  <option value={1.725}>Very active (1.725×)</option>
                  <option value={1.9}>Extremely active (1.9×)</option>
                </select>
              </label>
            </div>

            <div className="lg:col-span-5 pt-4 lg:pt-0 lg:pl-8 lg:border-l border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-5 content-center">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">BMI</p>
                <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {previewBmi}
                </p>
                <p className="text-[11px] text-slate-500">kg/m²</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">BMR (Midpoint)</p>
                <p className="font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {previewBmr}
                </p>
                <p className="text-[11px] text-slate-500">kcal/day</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Maintenance TDEE</p>
                <p className="font-mono text-2xl font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                  {previewTdee}
                </p>
                <p className="text-[11px] text-slate-500">kcal/day</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Protein Baseline</p>
                <p className="font-mono text-2xl font-semibold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                  {previewProtein}g
                </p>
                <p className="text-[11px] text-slate-500">per day (~22%)</p>
              </div>
            </div>
          </div>
        </section>

        {/* Asymmetric Bento Key Features */}
        <section id="features" className="py-12 lg:py-16">
          <div className="max-w-2xl mb-10">
            <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Everything required for practical daily nutrition
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Combines verified nutrition references, AI planning, kitchen pantry management, and expense tracking inside a single workspace.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            <article className="md:col-span-7 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col">
              <div className="aspect-[16/9] overflow-hidden">
                <ImageWithFallback
                  src={SCANNER_IMAGE}
                  alt="South Indian breakfast plate with idli, sambar, coconut chutney, and sprouted moong salad"
                  className="w-full h-full object-cover"
                  fallbackLabel="AI Food Scanner"
                />
              </div>
              <div className="p-6">
                <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">01. Visual Food Recognition &amp; Barcode Lookup</p>
                <h3 className="mt-1.5 text-lg font-semibold text-slate-900 dark:text-white">
                  Scan meals by photo or packaged goods by barcode
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Capture a dish with your camera for AI portion estimation and review items before saving. Scan packaged barcodes via Open Food Facts for label calories, sugars, sodium, and allergens.
                </p>
              </div>
            </article>

            <article className="md:col-span-5 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col">
              <div className="aspect-[4/3] overflow-hidden">
                <ImageWithFallback
                  src={MEALPREP_IMAGE}
                  alt="Weekly vegetarian Indian meal prep containers with rajma, brown rice, roasted broccoli, and raita"
                  className="w-full h-full object-cover"
                  fallbackLabel="Meal Planning"
                />
              </div>
              <div className="p-6">
                <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">02. Personalized Diet Planning</p>
                <h3 className="mt-1.5 text-lg font-semibold text-slate-900 dark:text-white">
                  Allergy-checked plans in ₹ INR
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Generate 1-day or 7-day menus tailored to your diet (vegetarian, vegan, Jain, gluten-free), cooking time, and daily budget—with single-meal regeneration.
                </p>
              </div>
            </article>

            <article className="md:col-span-5 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col">
              <div className="aspect-[4/3] overflow-hidden">
                <ImageWithFallback
                  src={PANTRY_IMAGE}
                  alt="Glass jars of lentils, oats, almonds, and flaxseeds alongside tomatoes and spinach"
                  className="w-full h-full object-cover"
                  fallbackLabel="Smart Pantry"
                />
              </div>
              <div className="p-6">
                <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">03. Smart Pantry &amp; Grocery Sync</p>
                <h3 className="mt-1.5 text-lg font-semibold text-slate-900 dark:text-white">
                  Cook what you have before it expires
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Track pantry stock and expiry dates, prioritize near-expiry ingredients in AI recipes, and auto-build categorized grocery lists excluding items already at home.
                </p>
              </div>
            </article>

            <article className="md:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 lg:p-8 flex flex-col justify-between">
              <div>
                <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">04. Complete Tracking &amp; Dual-Provider AI</p>
                <h3 className="mt-1.5 text-xl font-semibold text-slate-900 dark:text-white">
                  Built for students, households, and long-term habit clarity
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Every account has isolated SQLite persistence for food diaries, water logs, weight trends, saved recipes, conversations, and print-ready PDF reports.
                </p>
              </div>
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4 pt-6 border-t border-slate-100 dark:border-slate-800 text-sm">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">Streaming AI Assistant</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Voice input, read-aloud TTS, conversation history, copy, and stop controls.</p>
                </div>
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">Food Comparison Tool</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Side-by-side macro &amp; cost charts (Paneer vs Tofu, Oats vs Poha, Almonds vs Peanuts).</p>
                </div>
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">Real Data Insights</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Grounded solely in logged meals, water, and weight records—never invented metrics.</p>
                </div>
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">Downloadable Reports</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Daily, weekly, and monthly print-friendly PDF summaries with clear data disclaimers.</p>
                </div>
              </div>
            </article>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="py-12 lg:py-16 border-t border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 dark:text-white mb-10">
            How NutriGuide AI works
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {[
              { n: '01', t: 'Create Profile', d: 'Complete the 6-step onboarding for age, height, weight, lifestyle, dietary preferences, allergies, and INR budget.' },
              { n: '02', t: 'Get Baseline Targets', d: 'Backend nutrition formulas calculate BMI, BMR, TDEE, protein, fiber, and hydration guidelines transparently.' },
              { n: '03', t: 'Plan & Log Meals', d: 'Generate personalized menus, scan plates or barcodes, track water intake, and sync pantry and grocery lists.' },
              { n: '04', t: 'Review Progress', d: 'Monitor weekly trends, compare affordable alternatives, and export print-ready PDF nutrition reports.' },
            ].map((step) => (
              <div key={step.n} className="pt-4 border-t border-slate-300 dark:border-slate-700">
                <span className="font-mono text-xs font-medium text-emerald-700 dark:text-emerald-400">{step.n}</span>
                <h3 className="mt-2 font-semibold text-slate-900 dark:text-white">{step.t}</h3>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{step.d}</p>
              </div>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="py-12 lg:py-16 border-t border-slate-200 dark:border-slate-800">
          <div className="max-w-3xl">
            <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-slate-900 dark:text-white mb-6">
              Frequently asked questions
            </h2>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
              {FAQS.map((item, idx) => (
                <div key={item.q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                    className="w-full py-4 flex items-center justify-between gap-4 text-left text-sm font-semibold text-slate-900 dark:text-white"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 text-slate-500 transition-transform ${openFaq === idx ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {openFaq === idx && (
                    <p className="pb-4 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{item.a}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="mt-8 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60">
        <div className="max-w-[1200px] mx-auto px-6 lg:px-10 py-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <BrandLogo />
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 max-w-md">
              NutriGuide AI provides general nutrition education and wellness guidance. It is not a substitute for professional medical advice, diagnosis, or treatment.
            </p>
          </div>
          <div className="flex items-center gap-5 text-sm text-slate-600 dark:text-slate-300">
            <Link to="/auth?mode=login" className="hover:text-emerald-600">Sign In</Link>
            <Link to="/auth?mode=register" className="hover:text-emerald-600">Register</Link>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
