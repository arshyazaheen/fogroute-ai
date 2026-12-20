import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './store/useAppStore';
import { AppShell } from './components/layout/AppShell';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';
import { NavigationDashboard } from './pages/NavigationDashboard';
import { FogWeatherPage } from './pages/FogWeatherPage';
import { HazardReportPage } from './pages/HazardReportPage';
import { ImageAnalysisPage } from './pages/ImageAnalysisPage';
import { VoiceAssistantPage } from './pages/VoiceAssistantPage';
import { EasyModePage } from './pages/EasyModePage';
import { JourneySharingPage } from './pages/JourneySharingPage';
import { EmergencyPage } from './pages/EmergencyPage';
import { JourneyHistoryPage } from './pages/JourneyHistoryPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { FleetAuthorityPage } from './pages/FleetAuthorityPage';

export const App: React.FC = () => {
  return (
    <AppProvider>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <AppShell>
          <Routes>
            <Route path="/" element={<NavigationDashboard />} />
            <Route path="/navigate" element={<NavigationDashboard />} />
            <Route path="/about" element={<LandingPage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/weather" element={<FogWeatherPage />} />
            <Route path="/hazards" element={<HazardReportPage />} />
            <Route path="/image-analysis" element={<ImageAnalysisPage />} />
            <Route path="/voice" element={<VoiceAssistantPage />} />
            <Route path="/easy-mode" element={<EasyModePage />} />
            <Route path="/share" element={<JourneySharingPage />} />
            <Route path="/emergency" element={<EmergencyPage />} />
            <Route path="/history" element={<JourneyHistoryPage />} />
            <Route path="/admin" element={<AdminDashboardPage />} />
            <Route path="/fleet" element={<FleetAuthorityPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>
      </BrowserRouter>
    </AppProvider>
  );
};

export default App;
