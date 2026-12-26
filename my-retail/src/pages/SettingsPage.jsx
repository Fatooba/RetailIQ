import { useState, useEffect } from "react";
import {
  User, Sliders, Database, Shield, Bell, CheckCircle2,
  AlertCircle, RefreshCw, KeyRound, LogOut, Save, Sparkles, RotateCcw
} from "lucide-react";
import { auth } from "../firebase";
import { onAuthStateChanged, updateProfile, sendPasswordResetEmail, signOut } from "firebase/auth";
import { useNavigate } from "react-router-dom";
import Sidebar from "../pages/Sidebar";
import { T } from "../theme/tokens";
import { API_BASE as API } from "../services/api";
import { getSettings, saveSettings, resetSettings } from "../utils/settings";

const alpha = (color, pct) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;

function ToggleRow({ title, description, checked, onChange }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3.5 border-b border-border/60 last:border-b-0">
      <div className="min-w-0">
        <p className="text-text-pri text-xs font-bold">{title}</p>
        <p className="text-text-sec text-xs mt-0.5 leading-relaxed">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`w-11 h-6 rounded-full p-0.5 transition-colors flex-shrink-0 ${
          checked ? "bg-primary" : "bg-surface-mid border border-border"
        }`}
      >
        <span
          className={`block w-5 h-5 rounded-full transition-transform ${
            checked ? "translate-x-5 bg-bg-deep" : "translate-x-0 bg-text-sec"
          }`}
        />
      </button>
    </div>
  );
}

export default function SettingsPage() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [activeSection, setActiveSection] = useState("profile");

  // Profile state
  const [displayName, setDisplayName] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  // Workspace preferences state (loaded via shared helper)
  const [prefs, setPrefs] = useState(() => ({
    dropDuplicates: true,
    currencySymbol: "USD ($)",
    anomalyAlerts: true,
    weeklyDigest: false,
    ...getSettings(),
  }));

  // Dataset / cache stats
  const [datasetStats, setDatasetStats] = useState({ count: 0, rows: 0 });
  const [toast, setToast] = useState(null);
  const [sendingReset, setSendingReset] = useState(false);

  const showToast = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (u?.displayName) setDisplayName(u.displayName);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const token = localStorage.getItem("jwt");
        if (!token || token === "undefined") return;
        const res = await fetch(`${API}/api/datasets`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const data = await res.json();
        const list = data.datasets || [];
        const totalRows = list.reduce((sum, d) => sum + (d.rows || 0), 0);
        setDatasetStats({ count: list.length, rows: totalRows });
      } catch (err) {
        console.error("Failed to fetch dataset stats:", err);
      }
    })();
  }, []);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!auth.currentUser || !displayName.trim()) return;
    setSavingProfile(true);
    try {
      await updateProfile(auth.currentUser, { displayName: displayName.trim() });
      setUser({ ...auth.currentUser, displayName: displayName.trim() });
      showToast("success", "Profile name updated.");
    } catch (err) {
      showToast("error", err.message || "Could not update profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePrefs = () => {
    const saved = saveSettings(prefs);
    setPrefs((prev) => ({ ...prev, ...saved }));
    showToast("success", "Workspace preferences saved.");
  };

  const handleResetPrefs = () => {
    const defaults = resetSettings();
    setPrefs({
      dropDuplicates: true,
      currencySymbol: "USD ($)",
      anomalyAlerts: true,
      weeklyDigest: false,
      ...defaults,
    });
    showToast("success", "Preferences reset to defaults.");
  };

  const handleClearCache = () => {
    const keysToRemove = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith("retailiq_")) keysToRemove.push(k);
    }
    keysToRemove.forEach((k) => sessionStorage.removeItem(k));
    showToast("success", `Cleared ${keysToRemove.length} cached dataset view(s).`);
  };

  const handlePasswordReset = async () => {
    if (!user?.email) return;
    setSendingReset(true);
    try {
      await sendPasswordResetEmail(auth, user.email);
      showToast("success", `Password reset link sent to ${user.email}.`);
    } catch (err) {
      showToast("error", err.message || "Could not send password reset email.");
    } finally {
      setSendingReset(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } finally {
      localStorage.removeItem("jwt");
      sessionStorage.clear();
      navigate("/login");
    }
  };

  const navTabs = [
    { id: "profile", label: "Profile & Account", icon: User },
    { id: "pipeline", label: "Data & Forecasting", icon: Sliders },
    { id: "storage", label: "Storage & Cache", icon: Database },
    { id: "security", label: "Security", icon: Shield },
  ];

  return (
    <div className="flex h-screen overflow-hidden bg-bg text-text-pri">
      <style>{`
        @keyframes pulseDot{0%,100%{box-shadow:0 0 0 0 ${alpha(T.primary, 40)}}50%{box-shadow:0 0 0 5px ${alpha(T.primary, 0)}}}
        @keyframes fadeUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}
        .fi  { animation: fadeUp .35s      ease both }
        .fi1 { animation: fadeUp .35s  80ms ease both }
        ::-webkit-scrollbar{width:4px;height:4px}
        ::-webkit-scrollbar-track{background:transparent}
        ::-webkit-scrollbar-thumb{background:${T.border};border-radius:4px}
        ::-webkit-scrollbar-thumb:hover{background:${T.borderHi}}
      `}</style>

      {/* ── Sidebar ── */}
      <Sidebar />

      {/* ── Main Content ── */}
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-30 h-[76px] py-0 px-6 bg-bg-deep backdrop-blur-md border-b border-border flex items-center justify-between gap-4 flex-shrink-0">
          <div>
            <h1 className="font-black text-lg tracking-tight text-text-pri">Settings</h1>
            <p className="text-xs text-text-mut mt-0.5">
              Manage your account profile, cleaning defaults, and workspace cache
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              aria-label="Notifications"
              className="relative w-9 h-9 rounded-xl flex items-center justify-center bg-surface border border-border text-text-sec hover:text-text-pri hover:border-border-hi transition-colors"
            >
              <Bell size={14} strokeWidth={2} />
              <span
                className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-primary"
                style={{ animation: "pulseDot 2s ease infinite" }}
              />
            </button>

            <div className="flex items-center gap-2 px-2 py-1.5 rounded-xl bg-surface-mid">
              <div className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-black bg-gradient-to-br from-primary to-teal text-bg-deep">
                {user?.displayName?.charAt(0).toUpperCase() || "U"}
              </div>
              <span className="text-xs font-semibold hidden md:block text-text-pri">
                {user?.displayName?.split(" ")[0] || "User"}
              </span>
            </div>
          </div>
        </header>

        {/* Scrollable Body */}
        <main className="flex-1 overflow-y-auto p-6">
          <div className="max-w-5xl w-full mx-auto space-y-6">
            {/* Status Toast */}
            {toast && (
              <div
                className={`flex items-center gap-2.5 px-4 py-3 rounded-xl text-xs font-bold border fi ${
                  toast.type === "success"
                    ? "bg-success/10 border-success/30 text-success"
                    : "bg-danger/10 border-danger/30 text-danger"
                }`}
              >
                {toast.type === "success" ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
                <span>{toast.text}</span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start fi">
              {/* Settings Sub-Navigation */}
              <nav className="bg-surface border border-border rounded-2xl p-2 space-y-1">
                {navTabs.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveSection(id)}
                    className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all text-left ${
                      activeSection === id
                        ? "bg-primary/15 text-primary border border-primary/25"
                        : "text-text-sec hover:text-text-pri hover:bg-surface-mid border border-transparent"
                    }`}
                  >
                    <Icon size={14} />
                    <span>{label}</span>
                  </button>
                ))}
              </nav>

              {/* Right Content Panel */}
              <div className="lg:col-span-3 space-y-5 fi1">
                {/* ── 1. Profile & Account ── */}
                {activeSection === "profile" && (
                  <form onSubmit={handleSaveProfile} className="bg-surface border border-border rounded-2xl p-6 space-y-5">
                    <div className="flex items-center gap-4 pb-5 border-b border-border">
                      <div className="w-14 h-14 rounded-2xl flex items-center justify-center text-xl font-black bg-gradient-to-br from-primary to-teal text-bg-deep">
                        {displayName?.charAt(0).toUpperCase() || user?.email?.charAt(0).toUpperCase() || "U"}
                      </div>
                      <div>
                        <h2 className="text-text-pri font-bold text-base">
                          {displayName || user?.displayName || "RetailIQ User"}
                        </h2>
                        <p className="text-text-sec text-xs mt-0.5">{user?.email || "Signed in"}</p>
                        <span className="inline-flex items-center gap-1 mt-1.5 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/25">
                          <Sparkles size={10} /> Active Workspace
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-text-sec mb-1.5">
                          Display Name
                        </label>
                        <input
                          type="text"
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="Your name"
                          className="w-full bg-bg border border-border focus:border-primary/40 rounded-xl px-3.5 py-2.5 text-xs text-text-pri placeholder-text-mut focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-text-sec mb-1.5">
                          Email Address
                        </label>
                        <input
                          type="email"
                          value={user?.email || ""}
                          disabled
                          className="w-full bg-bg/60 border border-border rounded-xl px-3.5 py-2.5 text-xs text-text-mut cursor-not-allowed"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-end pt-2">
                      <button
                        type="submit"
                        disabled={savingProfile || !displayName.trim()}
                        className="inline-flex items-center gap-2 bg-primary hover:bg-primary-hi disabled:opacity-50 text-bg-deep font-black text-xs px-4 py-2.5 rounded-xl transition-colors"
                      >
                        <Save size={13} />
                        {savingProfile ? "Saving…" : "Save Profile"}
                      </button>
                    </div>
                  </form>
                )}

                {/* ── 2. Data & Forecasting Defaults ── */}
                {activeSection === "pipeline" && (
                  <div className="bg-surface border border-border rounded-2xl p-6 space-y-5">
                    <div>
                      <h2 className="text-text-pri font-bold text-base">Data Cleaning & Forecasting Defaults</h2>
                      <p className="text-text-sec text-xs mt-0.5">
                        Configure default preprocessing behavior and ML forecast horizon
                      </p>
                    </div>

                    <div>
                      <ToggleRow
                        title="Auto-trigger cleaning on upload"
                        description="Automatically route uploaded files with detected issues to the cleaning workflow."
                        checked={Boolean(prefs.autoCleanOnUpload)}
                        onChange={(v) => setPrefs((p) => ({ ...p, autoCleanOnUpload: v }))}
                      />
                      <ToggleRow
                        title="Remove exact duplicate rows"
                        description="Drop identical transaction records during automated dataset cleaning."
                        checked={Boolean(prefs.dropDuplicates)}
                        onChange={(v) => setPrefs((p) => ({ ...p, dropDuplicates: v }))}
                      />
                      <ToggleRow
                        title="Anomaly detection alerts"
                        description="Flag unusual spikes, return surges, and negative profit outliers in Analytics and AI Insights."
                        checked={Boolean(prefs.anomalyAlerts)}
                        onChange={(v) => setPrefs((p) => ({ ...p, anomalyAlerts: v }))}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-text-sec mb-1.5">
                          Missing Numeric Value Strategy
                        </label>
                        <select
                          value={prefs.nullStrategy}
                          onChange={(e) => setPrefs((p) => ({ ...p, nullStrategy: e.target.value }))}
                          className="w-full bg-bg border border-border focus:border-primary/40 rounded-xl px-3.5 py-2.5 text-xs text-text-pri focus:outline-none"
                        >
                          <option value="median">Median Imputation (Recommended)</option>
                          <option value="mean">Mean Imputation</option>
                          <option value="mode">Mode Imputation</option>
                          <option value="zero">Fill with Zero (0)</option>
                          <option value="drop">Drop Rows with Nulls</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-text-sec mb-1.5">
                          Default Forecast Horizon
                        </label>
                        <select
                          value={prefs.defaultForecastMonths}
                          onChange={(e) =>
                            setPrefs((p) => ({ ...p, defaultForecastMonths: Number(e.target.value) }))
                          }
                          className="w-full bg-bg border border-border focus:border-primary/40 rounded-xl px-3.5 py-2.5 text-xs text-text-pri focus:outline-none"
                        >
                          {[3, 6, 9, 12].map((m) => (
                            <option key={m} value={m}>
                              {m} Months Ahead
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={handleResetPrefs}
                        className="inline-flex items-center gap-1.5 bg-bg border border-border hover:border-border-hi text-text-sec hover:text-text-pri font-bold text-xs px-3.5 py-2.5 rounded-xl transition-colors"
                      >
                        <RotateCcw size={13} />
                        Reset Defaults
                      </button>
                      <button
                        type="button"
                        onClick={handleSavePrefs}
                        className="inline-flex items-center gap-2 bg-primary hover:bg-primary-hi text-bg-deep font-black text-xs px-4 py-2.5 rounded-xl transition-colors"
                      >
                        <Save size={13} />
                        Save Preferences
                      </button>
                    </div>
                  </div>
                )}

                {/* ── 3. Storage & Cache ── */}
                {activeSection === "storage" && (
                  <div className="bg-surface border border-border rounded-2xl p-6 space-y-5">
                    <div>
                      <h2 className="text-text-pri font-bold text-base">Workspace Storage & Cache</h2>
                      <p className="text-text-sec text-xs mt-0.5">
                        Inspect your MongoDB dataset footprint and manage browser session cache
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="bg-bg border border-border rounded-xl p-4">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-text-mut">
                          Stored Datasets
                        </p>
                        <p className="text-2xl font-black text-text-pri mt-1 tabular-nums">
                          {datasetStats.count}
                        </p>
                        <p className="text-xs text-text-sec mt-0.5">
                          {datasetStats.rows.toLocaleString()} total rows indexed
                        </p>
                      </div>

                      <div className="bg-bg border border-border rounded-xl p-4">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-text-mut">
                          Backend API Endpoint
                        </p>
                        <p className="text-sm font-bold text-primary mt-2 font-mono">{API}</p>
                        <p className="text-xs text-text-sec mt-1">Python / Flask server</p>
                      </div>
                    </div>

                    <div className="bg-bg border border-border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="text-text-pri text-xs font-bold">Clear Session Analytics Cache</p>
                        <p className="text-text-sec text-xs mt-0.5">
                          Forces Analytics and Preview modals to fetch fresh data from MongoDB on next open.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleClearCache}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-surface border border-border hover:border-border-hi text-text-pri transition-colors flex-shrink-0"
                      >
                        <RefreshCw size={12} /> Clear Cache
                      </button>
                    </div>
                  </div>
                )}

                {/* ── 4. Security ── */}
                {activeSection === "security" && (
                  <div className="bg-surface border border-border rounded-2xl p-6 space-y-5">
                    <div>
                      <h2 className="text-text-pri font-bold text-base">Account Security</h2>
                      <p className="text-text-sec text-xs mt-0.5">
                        Manage password recovery and active session credentials
                      </p>
                    </div>

                    <div className="bg-bg border border-border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="text-text-pri text-xs font-bold">Reset Password</p>
                        <p className="text-text-sec text-xs mt-0.5">
                          Send a password reset link to <span className="text-text-pri font-medium">{user?.email || "your email"}</span>.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handlePasswordReset}
                        disabled={sendingReset || !user?.email}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-primary/15 hover:bg-primary text-primary hover:text-bg-deep border border-primary/30 transition-all flex-shrink-0"
                      >
                        <KeyRound size={12} />
                        {sendingReset ? "Sending…" : "Send Reset Email"}
                      </button>
                    </div>

                    <div className="bg-danger/5 border border-danger/20 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="text-text-pri text-xs font-bold">Sign Out of Workspace</p>
                        <p className="text-text-sec text-xs mt-0.5">
                          Clears your local JWT token and returns to the login screen.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-danger/15 hover:bg-danger text-danger hover:text-white border border-danger/30 transition-all flex-shrink-0"
                      >
                        <LogOut size={12} /> Log Out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}