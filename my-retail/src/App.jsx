import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useEffect, useState } from "react";
import LandingPage from "./pages/LandingPage";
import LoginPage from "./pages/LoginPage";
import DataUploadPage from "./pages/DataUploadPage";
import RegisterPage from "./pages/RegisterPage";
import DashboardPage from "./pages/DashboardPage";
import DataCleaningPage from "./pages/DataCleaningPage";
import AnalyticsPage from "./pages/AnalyticsPage";
import Forecasting from "./pages/Forecasting"
import AIInsightsPage from "./pages/AIInsightsPage";
import SettingsPage from "./pages/SettingsPage";

// ── Protected route — redirects to /login if no JWT ──
function ProtectedRoute({ children }) {
  const token = localStorage.getItem("jwt");
  if (!token || token === "undefined" || token === "null") {
    return <Navigate to="/login" replace />;
  }
  return children;
}

// ── Auth route — redirects away from login/register if already logged in ──
function AuthRoute({ children }) {
  const token = localStorage.getItem("jwt");
  if (token && token !== "undefined" && token !== "null") {
    // Already logged in — check dataset count
    const user = JSON.parse(localStorage.getItem("user") || "{}");
    return <Navigate to="/upload" replace />;
  }
  return children;
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public */}
        <Route path="/" element={<LandingPage />} />

        {/* Auth pages — redirect away if already logged in */}
        <Route path="/login" element={
          <AuthRoute><LoginPage /></AuthRoute>
        } />
        <Route path="/register" element={
          <AuthRoute><RegisterPage /></AuthRoute>
        } />

        {/* Protected pages — redirect to login if not logged in */}
        <Route path="/upload" element={
          <ProtectedRoute><DataUploadPage /></ProtectedRoute>
        } />
        <Route path="/dashboard" element={
          <ProtectedRoute><DashboardPage /></ProtectedRoute>
        } />
        <Route path="/cleaning" element={
  <ProtectedRoute><DataCleaningPage /></ProtectedRoute>
} />
       <Route path="/analytics" element={
  <ProtectedRoute><AnalyticsPage /></ProtectedRoute>
} />

        <Route
    path="/forecasting/:datasetId"
    element={<ProtectedRoute><Forecasting /></ProtectedRoute>}
/>
        <Route path="/forecasting" element={<ProtectedRoute><Forecasting /></ProtectedRoute>} />
        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
        
        <Route path="/insights" element={<AIInsightsPage />} />
        <Route path="/ai-insights" element={<AIInsightsPage />} />
         
        <Route path="/settings" element={<SettingsPage />} />
      </Routes>

    </BrowserRouter>
  );
}

export default App;
