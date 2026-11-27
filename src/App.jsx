import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import Index from "./pages/Index.jsx";
import NotFound from "./pages/NotFound.jsx";
import ProposalPage from "./pages/ProposalPage.jsx";
import Login from "./pages/Login.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import PublicCalendarPage from "./pages/PublicCalendarPage.jsx";
import DiagnosticFormPage from "./pages/DiagnosticFormPage.jsx";
import ProductionBookingPage from "./pages/ProductionBookingPage.jsx";
import PortfolioPage from "./pages/PortfolioPage.jsx";
import YamamotoReviewsPrivacyPage from "./pages/YamamotoReviewsPrivacyPage.jsx";
import TheFormulappPrivacyPage from "./pages/TheFormulappPrivacyPage.jsx";
import ProtectedRoute from "./components/auth/ProtectedRoute.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import { UploadProvider } from "./context/UploadContext.jsx";
import { usePreventNumberInputScroll } from "./hooks/usePreventNumberInputScroll";

const queryClient = new QueryClient();

const App = () => {
  usePreventNumberInputScroll();

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <UploadProvider>
          <TooltipProvider>
            <Sonner />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/login" element={<Login />} />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <Dashboard />
                </ProtectedRoute>
              }
            />
            <Route path="/diagnostico" element={<DiagnosticFormPage />} />
            <Route path="/formulario" element={<DiagnosticFormPage />} />
            <Route path="/portafolio" element={<PortfolioPage />} />
            <Route path="/portfolio" element={<PortfolioPage />} />
            <Route path="/reservar/produccion" element={<ProductionBookingPage />} />
            <Route path="/yamamoto-reviews-privacidad" element={<YamamotoReviewsPrivacyPage />} />
            <Route path="/theformulapp-privacidad" element={<TheFormulappPrivacyPage />} />
            <Route path="/propuesta/:slug" element={<ProposalPage />} />
            <Route path="/calendario/:slug" element={<PublicCalendarPage />} />
            <Route path="/:clientSlug/:calendarSlug" element={<PublicCalendarPage />} />
            <Route path="/:slug" element={<ProposalPage />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </UploadProvider>
  </AuthProvider>
</QueryClientProvider>
  );
};

export default App;
