import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { ToastProvider } from './context/ToastContext.tsx';
import { AppLayout } from './layouts/AppLayout.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { BarcodeScannerPage } from './pages/BarcodeScannerPage.tsx';
import { BudgetPlannerPage } from './pages/BudgetPlannerPage.tsx';
import { ChatAssistantPage } from './pages/ChatAssistantPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { DietPlanPage } from './pages/DietPlanPage.tsx';
import { FoodComparisonPage } from './pages/FoodComparisonPage.tsx';
import { FoodDiaryPage } from './pages/FoodDiaryPage.tsx';
import { FoodScannerPage } from './pages/FoodScannerPage.tsx';
import { GroceryListPage } from './pages/GroceryListPage.tsx';
import { InsightsPage } from './pages/InsightsPage.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { OnboardingPage } from './pages/OnboardingPage.tsx';
import { PantryPage } from './pages/PantryPage.tsx';
import { ProfilePage } from './pages/ProfilePage.tsx';
import { ProgressTrackerPage } from './pages/ProgressTrackerPage.tsx';
import { RecipeGeneratorPage } from './pages/RecipeGeneratorPage.tsx';
import { ReportsPage } from './pages/ReportsPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { WaterTrackerPage } from './pages/WaterTrackerPage.tsx';
import type { ReactNode } from 'react';

function ProtectedShell({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAF9] dark:bg-[#111827] text-sm text-slate-500">
        Loading NutriGuide AI...
      </div>
    );
  }
  if (!user) return <Navigate to="/auth?mode=login" replace />;
  return <AppLayout>{children}</AppLayout>;
}

function OnboardingGuard() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAF9] dark:bg-[#111827] text-sm text-slate-500">
        Loading...
      </div>
    );
  }
  if (!user) return <Navigate to="/auth?mode=register" replace />;
  return <OnboardingPage />;
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/auth" element={<AuthPage />} />
              <Route path="/onboarding" element={<OnboardingGuard />} />

              <Route path="/dashboard" element={<ProtectedShell><DashboardPage /></ProtectedShell>} />
              <Route path="/chat" element={<ProtectedShell><ChatAssistantPage /></ProtectedShell>} />
              <Route path="/food-scanner" element={<ProtectedShell><FoodScannerPage /></ProtectedShell>} />
              <Route path="/barcode" element={<ProtectedShell><BarcodeScannerPage /></ProtectedShell>} />
              <Route path="/recipes" element={<ProtectedShell><RecipeGeneratorPage /></ProtectedShell>} />
              <Route path="/compare" element={<ProtectedShell><FoodComparisonPage /></ProtectedShell>} />
              <Route path="/diet-plan" element={<ProtectedShell><DietPlanPage /></ProtectedShell>} />
              <Route path="/food-diary" element={<ProtectedShell><FoodDiaryPage /></ProtectedShell>} />
              <Route path="/water-tracker" element={<ProtectedShell><WaterTrackerPage /></ProtectedShell>} />
              <Route path="/budget-planner" element={<ProtectedShell><BudgetPlannerPage /></ProtectedShell>} />
              <Route path="/pantry" element={<ProtectedShell><PantryPage /></ProtectedShell>} />
              <Route path="/grocery-list" element={<ProtectedShell><GroceryListPage /></ProtectedShell>} />
              <Route path="/progress" element={<ProtectedShell><ProgressTrackerPage /></ProtectedShell>} />
              <Route path="/insights" element={<ProtectedShell><InsightsPage /></ProtectedShell>} />
              <Route path="/reports" element={<ProtectedShell><ReportsPage /></ProtectedShell>} />
              <Route path="/profile" element={<ProtectedShell><ProfilePage /></ProtectedShell>} />
              <Route path="/settings" element={<ProtectedShell><SettingsPage /></ProtectedShell>} />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
