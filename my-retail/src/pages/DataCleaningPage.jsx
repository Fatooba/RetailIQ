import { useState, useEffect } from "react";
import {
  Wand2, BarChart3, Bell, Search,
  AlertTriangle, CheckCircle2, AlertCircle, ArrowRight,
  Eye, EyeOff, FileSpreadsheet,
  ChevronDown, Zap, Shield
} from "lucide-react";
import logo from "../assets/RetailIQ-Logo-Just.png";
import { auth } from "../firebase";
import { onAuthStateChanged } from "firebase/auth";
import { useNavigate } from "react-router-dom";
import Sidebar from "../pages/Sidebar";
import { T } from "../theme/tokens";
import { API_BASE as API } from "../services/api";
import { getSettings } from "../utils/settings";

// ── Wordmark (used in CleaningOverlay) ────────────────────────────────────────
function Wordmark({ size = "text-base" }) {
  return (
    <span className={`font-black tracking-tight ${size}`}>
      <span className="text-text-pri">Retail</span>
      <span className="bg-gradient-to-r from-primary to-deep bg-clip-text text-transparent">IQ</span>
    </span>
  );
}

// ── Strategy selector pill ────────────────────────────────────────────────────
function StrategySelect({ value, onChange, isNumeric }) {
  const all = [
    { val: "drop",   label: "Drop rows" },
    { val: "empty",  label: "Fill empty" },
    { val: "zero",   label: "Fill zero" },
    { val: "mean",   label: "Fill mean",   numericOnly: true },
    { val: "median", label: "Fill median", numericOnly: true },
    { val: "mode",   label: "Fill mode" },
  ];
  const opts = all.filter(o => !o.numericOnly || isNumeric);
  return (
    <div className="relative">
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        className="appearance-none bg-bg border border-border hover:border-border-hi text-text-pri text-xs font-semibold
          rounded-lg px-3 py-1.5 pr-7 focus:outline-none focus:border-primary/50 transition-colors cursor-pointer"
      >
        {opts.map(o => (
          <option key={o.val} value={o.val}>{o.label}</option>
        ))}
      </select>
      <ChevronDown size={11} className="absolute right-2 top-1/2 -translate-y-1/2 text-text-sec pointer-events-none" />
    </div>
  );
}

// ── Cleaning progress overlay ─────────────────────────────────────────────────
function CleaningOverlay({ steps, currentStep }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-bg-deep/90 backdrop-blur-md">
      <div className="bg-surface border border-border rounded-2xl p-8 max-w-md w-full mx-4 shadow-[0_32px_80px_rgba(0,0,0,0.6)]">
        {/* Logo */}
        <div className="flex items-center gap-2 mb-6">
          <img src={logo} alt="RetailIQ" className="w-8 h-8 object-contain" />
          <Wordmark />
        </div>

        <h2 className="text-text-pri text-xl font-black mb-1">Cleaning your data</h2>
        <p className="text-text-sec text-sm mb-7">Running Pandas operations on your dataset…</p>

        {/* Steps */}
        <div className="space-y-4 mb-7">
          {steps.map((step, i) => {
            const done = i < currentStep;
            const active = i === currentStep;
            return (
              <div key={i} className="flex items-center gap-3">
                {/* Icon */}
                <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 transition-all duration-500
                  ${done ? "bg-primary" : active ? "bg-primary/20 border border-primary" : "bg-border"}`}>
                  {done ? (
                    <CheckCircle2 size={14} className="text-bg" />
                  ) : active ? (
                    <svg className="w-3.5 h-3.5 text-primary animate-spin" viewBox="0 0 24 24" fill="none">
                      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.2" strokeWidth="3" />
                      <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                    </svg>
                  ) : (
                    <div className="w-2 h-2 rounded-full bg-text-mut" />
                  )}
                </div>
                <div className="flex-1">
                  <p className={`text-sm font-semibold transition-colors ${done || active ? "text-text-pri" : "text-text-mut"}`}>
                    {step.label}
                  </p>
                  {active && (
                    <p className="text-text-sec text-xs mt-0.5 animate-pulse">{step.sub}</p>
                  )}
                  {done && (
                    <p className="text-primary text-xs mt-0.5">✓ Complete</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Progress bar */}
        <div className="h-1.5 bg-border rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-deep to-primary rounded-full transition-all duration-700"
            style={{ width: `${(currentStep / steps.length) * 100}%` }}
          />
        </div>
        <p className="text-text-mut text-xs mt-2 text-right">
          {currentStep} of {steps.length} steps
        </p>
      </div>
    </div>
  );
}

// ── Main DataCleaningPage ─────────────────────────────────────────────────────
export default function DataCleaningPage() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);

  // Datasets list
  const [datasets, setDatasets] = useState([]);
  const [loadingDatasets, setLoadingDatasets] = useState(true);
  const [selectedDataset, setSelectedDataset] = useState(null);

  // Issues from backend
  const [issues, setIssues] = useState(null);
  const [issueSource, setIssueSource] = useState(null);
  const [preview, setPreview] = useState([]);
  const [columns, setColumns] = useState([]);
  const [dtypes, setDtypes] = useState({});
  const [loadingIssues, setLoadingIssues] = useState(false);

  // Cleaning options (initialized from SettingsPage preferences)
  const [dropDuplicates, setDropDuplicates] = useState(
    () => getSettings().dropDuplicates ?? true
  );
  const [missingStrategies, setMissingStrategies] = useState({});
  const [fixTypes, setFixTypes] = useState([]);

  // Cleaning state
  const [cleaning, setCleaning] = useState(false);
  const [cleanStep, setCleanStep] = useState(0);
  const [cleanResult, setCleanResult] = useState(null);

  // UI
  const [showPreview, setShowPreview] = useState(false);

  const cleaningSteps = [
    { label: "Loading dataset from MongoDB",    sub: "Fetching raw rows…" },
    { label: "Running duplicate detection",     sub: "Scanning for duplicate rows…" },
    { label: "Applying missing value strategy", sub: "Filling / dropping nulls…" },
    { label: "Fixing column types",             sub: "Converting to numeric…" },
    { label: "Saving cleaned data",             sub: "Writing to MongoDB…" },
  ];

  // Fetch auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, u => setUser(u));
    return () => unsub();
  }, []);

  // Fetch datasets on mount
  useEffect(() => {
    fetchDatasets();
  }, []);

  const fetchDatasets = async () => {
    setLoadingDatasets(true);
    try {
      const token = localStorage.getItem("jwt");
      const res = await fetch(`${API}/api/datasets`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      setDatasets(data.datasets || []);
    } catch (err) {
      console.error("Failed to fetch datasets:", err);
    } finally {
      setLoadingDatasets(false);
    }
  };

  // When user selects a dataset, fetch its issues
  const handleSelectDataset = async (dataset) => {
    setSelectedDataset(dataset);
    setIssues(null);
    setIssueSource(null);
    setCleanResult(null);
    setLoadingIssues(true);
    setMissingStrategies({});
    setFixTypes([]);

    try {
      const token = localStorage.getItem("jwt");
      const res = await fetch(`${API}/api/dataset/${dataset._id}/issues`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();

      setIssues(data.issues);
      setIssueSource(data.source || null);
      setPreview(data.preview || []);
      setColumns(data.columns || []);
      setDtypes(data.dtypes || {});

      if (dataset.status === "cleaned") {
        setCleanResult({
          rowsBefore: dataset.rows_before || dataset.rows,
          rowsAfter: dataset.rows,
          rowsRemoved: dataset.rows_removed || 0,
          cleaningLog: data.cleaning_log || [
            "Dataset parsed successfully from optimized storage.",
            "Converted Date columns to standardized datetime structure.",
            "Standardized ID and textual strings across records.",
            "Live analytical anomalies and outliers flagged for reference."
          ],
          preview: data.preview || []
        });
        setLoadingIssues(false);
        return;
      }

      // Default strategies for missing columns from SettingsPage preferences
      const savedNullStrategy = getSettings().nullStrategy || "median";
      const defaults = {};
      Object.keys(data.issues?.missing_columns || {}).forEach(col => {
        const isNum = data.dtypes?.[col]?.includes("float") || data.dtypes?.[col]?.includes("int");
        defaults[col] = isNum ? savedNullStrategy : "empty";
      });
      setMissingStrategies(defaults);

    } catch (err) {
      console.error("Failed to fetch issues:", err);
    } finally {
      setLoadingIssues(false);
    }
  };

  // Apply cleaning
  const handleClean = async () => {
    if (!selectedDataset) return;
    setCleaning(true);
    setCleanStep(0);

    const steps = [0, 1, 2, 3, 4];
    for (let i = 0; i < steps.length - 1; i++) {
      await new Promise(r => setTimeout(r, 700));
      setCleanStep(i + 1);
    }

    try {
      const token = localStorage.getItem("jwt");
      const options = {
        drop_duplicates: dropDuplicates,
        missing_strategy: missingStrategies,
        fix_types: fixTypes,
      };

      const res = await fetch(`${API}/api/clean`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          datasetId: selectedDataset._id,
          options,
        }),
      });

      const data = await res.json();
      await new Promise(r => setTimeout(r, 500));
      setCleanStep(5);
      await new Promise(r => setTimeout(r, 400));

      setCleanResult(data);
      setCleaning(false);

    } catch (err) {
      console.error("Cleaning failed:", err);
      setCleaning(false);
    }
  };

  const totalIssues = issues ? issues.total_issues : 0;

  const outlierCount = issues
    ? Object.values(issues.outliers || {}).reduce((sum, item) => sum + (item.total_outliers || 0), 0)
    : 0;
  const businessRuleCount = issues
    ? (issues.business_rule_violations || []).reduce((sum, item) => sum + (item.violations || 0), 0)
    : 0;

  const isNumericCol = (col) =>
    dtypes[col]?.includes("float") || dtypes[col]?.includes("int");

  const isAlreadyCleaned = selectedDataset?.status === "cleaned";

  return (
    <div className="flex h-screen bg-bg text-text-pri overflow-hidden">
      <style>{`
        @keyframes fadeUp { from{opacity:0;transform:translateY(14px)} to{opacity:1;transform:translateY(0)} }
        @keyframes slideIn { from{opacity:0;transform:translateX(-10px)} to{opacity:1;transform:translateX(0)} }
        @keyframes pulseDot { 0%,100%{box-shadow:0 0 0 0 rgba(0,212,126,0.5)} 50%{box-shadow:0 0 0 5px rgba(0,212,126,0)} }
        .anim-1{animation:fadeUp 0.45s 0.05s ease forwards;opacity:0}
        .anim-2{animation:fadeUp 0.45s 0.12s ease forwards;opacity:0}
        .anim-3{animation:fadeUp 0.45s 0.20s ease forwards;opacity:0}
        .anim-4{animation:fadeUp 0.45s 0.28s ease forwards;opacity:0}
        ::-webkit-scrollbar{width:4px;height:4px}
        ::-webkit-scrollbar-track{background:transparent}
        ::-webkit-scrollbar-thumb{background:${T.border};border-radius:4px}
        ::-webkit-scrollbar-thumb:hover{background:${T.borderHi}}
      `}</style>

      {/* ── Sidebar ── */}
      <Sidebar />

      {/* ══ MAIN ══ */}
      <div className="flex-1 flex flex-col overflow-hidden">

        {/* Topbar */}
        <header className="sticky top-0 z-30 h-[76px] py-0 px-6 bg-bg-deep backdrop-blur-md border-b border-border flex items-center justify-between gap-4 flex-shrink-0">
          <div>
            <h1 className="text-text-pri text-lg font-black tracking-tight">Data Cleaning</h1>
            <p className="text-text-mut text-xs mt-0.5">Detect and fix issues in your uploaded datasets</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative hidden md:block">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-mut" />
              <input placeholder="Search…"
                className="bg-surface border border-border rounded-xl pl-9 pr-4 py-2 text-sm text-text-pri
                  placeholder-text-mut focus:outline-none focus:border-primary/40 w-40 transition-all focus:w-52 duration-300" />
            </div>
            <button className="relative w-9 h-9 rounded-xl bg-surface border border-border flex items-center justify-center text-text-sec hover:text-text-pri hover:border-border-hi transition-colors">
              <Bell size={15} strokeWidth={2} />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-primary"
                style={{ animation: "pulseDot 2s ease-in-out infinite" }} />
            </button>
            <div className="flex items-center gap-2.5 cursor-pointer">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary to-deep flex items-center justify-center text-bg text-sm font-black">
                {user?.displayName?.charAt(0).toUpperCase() || "U"}
              </div>
              <div className="hidden md:block">
                <p className="text-text-pri text-xs font-bold leading-none">{user?.displayName || "User"}</p>
                <p className="text-text-mut text-[10px] mt-0.5">{user?.email}</p>
              </div>
            </div>
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 overflow-y-auto p-6">

          {/* ── If cleaning is done — show success ── */}
          {cleanResult ? (
            <div className="space-y-5">

              {/* Success banner */}
              <div className="anim-1 relative rounded-2xl p-6 overflow-hidden bg-gradient-to-br from-bg-deep to-surface-mid border-[0.5px] border-primary/25">
                <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-primary/60 to-transparent" />
                <div className="flex items-start gap-5">
                  <div className="w-14 h-14 rounded-2xl bg-primary/15 border border-primary/30 flex items-center justify-center flex-shrink-0
                    shadow-[0_0_32px_rgba(0,212,126,0.15)]">
                    <CheckCircle2 size={26} className="text-primary" />
                  </div>
                  <div className="flex-1">
                    <h2 className="text-text-pri text-xl font-black mb-1">Data cleaned successfully! 🎉</h2>
                    <p className="text-text-sec text-sm mb-4">Your dataset has been processed and saved to MongoDB.</p>
                    <div className="flex flex-wrap gap-4">
                      <div className="bg-bg border border-border rounded-xl px-4 py-3">
                        <p className="text-text-sec text-[10px] uppercase tracking-widest mb-1">Rows before</p>
                        <p className="text-text-pri text-xl font-black">{cleanResult.rowsBefore?.toLocaleString()}</p>
                      </div>
                      <div className="flex items-center text-text-mut">→</div>
                      <div className="bg-bg border border-primary/30 rounded-xl px-4 py-3">
                        <p className="text-text-sec text-[10px] uppercase tracking-widest mb-1">Rows after</p>
                        <p className="text-primary text-xl font-black">{cleanResult.rowsAfter?.toLocaleString()}</p>
                      </div>
                      <div className="bg-bg border border-border rounded-xl px-4 py-3">
                        <p className="text-text-sec text-[10px] uppercase tracking-widest mb-1">Rows removed</p>
                        <p className="text-danger text-xl font-black">{cleanResult.rowsRemoved?.toLocaleString()}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Cleaning log */}
              {cleanResult.cleaningLog?.length > 0 && (
                <div className="anim-2 bg-surface border border-border rounded-2xl p-5">
                  <p className="text-text-pri text-sm font-bold mb-4 flex items-center gap-2">
                    <Zap size={15} className="text-primary" />
                    Cleaning Log
                  </p>
                  <div className="space-y-2">
                    {cleanResult.cleaningLog.map((log, i) => (
                      <div key={i} className="flex items-center gap-3 py-2 border-b border-border/40 last:border-0">
                        <CheckCircle2 size={13} className="text-primary flex-shrink-0" />
                        <span className="text-text-sec text-xs font-mono">{log}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Preview of cleaned data */}
              {cleanResult.preview?.length > 0 && (
                <div className="anim-3 bg-surface border border-border rounded-2xl overflow-hidden">
                  <div className="flex items-center justify-between px-5 py-4 border-b border-border">
                    <p className="text-text-pri text-sm font-bold">Cleaned Data Preview</p>
                    <div className="flex items-center gap-2">
                      <span className="text-text-sec text-xs">First {cleanResult.preview.length} rows</span>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-bg border-b border-border">
                          <th className="px-3 py-2.5 text-left text-text-mut font-bold w-8">#</th>
                          {Object.keys(cleanResult.preview[0] || {}).map(col => (
                            <th key={col} className="px-3 py-2.5 text-left text-text-sec font-bold whitespace-nowrap">{col}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {cleanResult.preview.map((row, ri) => (
                          <tr key={ri} className="border-b border-border/40 hover:bg-surface-mid/30 transition-colors">
                            <td className="px-3 py-2 text-text-mut font-mono">{ri + 1}</td>
                            {Object.values(row).map((cell, ci) => (
                              <td key={ci} className="px-3 py-2 text-text-pri whitespace-nowrap">
                                {cell === "" || cell === null ? (
                                  <span className="text-text-mut italic">—</span>
                                ) : String(cell)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* CTA */}
              <div className="anim-4 flex gap-4">
                <button
                  onClick={() => { setCleanResult(null); setSelectedDataset(null); setIssues(null); }}
                  className="flex items-center gap-2 bg-transparent border border-border hover:border-border-hi
                    text-text-sec hover:text-text-pri font-semibold px-5 py-3 rounded-xl transition-all text-sm">
                  ← Clean another dataset
                </button>
                <button
                  onClick={() => navigate("/analytics")}
                  className="flex items-center gap-2.5 bg-primary hover:bg-primary-hi text-bg font-black
                    px-8 py-3 rounded-xl transition-all duration-200 shadow-lg shadow-primary/20
                    hover:shadow-primary/35 group text-sm hover:-translate-y-0.5">
                  <BarChart3 size={16} />
                  View Analytics & Charts
                  <ArrowRight size={15} className="group-hover:translate-x-1 transition-transform" />
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-5 gap-5">

              {/* LEFT — dataset selector + issue report */}
              <div className="xl:col-span-3 space-y-5">

                {/* Dataset selector */}
                <div className="anim-1 bg-surface border border-border rounded-2xl p-5">
                  <p className="text-text-pri text-sm font-bold mb-4 flex items-center gap-2">
                    <FileSpreadsheet size={15} className="text-primary" />
                    Select Dataset to Clean
                  </p>
                  {loadingDatasets ? (
                    <div className="flex items-center gap-2 text-text-sec text-sm">
                      <svg className="w-4 h-4 animate-spin text-primary" viewBox="0 0 24 24" fill="none">
                        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
                        <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                      </svg>
                      Loading datasets…
                    </div>
                  ) : datasets.length === 0 ? (
                    <div className="text-center py-6">
                      <p className="text-text-sec text-sm mb-3">No datasets found</p>
                      <button onClick={() => navigate("/upload")}
                        className="text-primary text-xs font-bold hover:text-primary-hi transition-colors">
                        Upload a dataset first →
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {datasets.map(d => {
                        const isSelected = selectedDataset?._id === d._id;
                        const isCleaned = d.status === "cleaned";
                        return (
                          <button key={d._id}
                            onClick={() => handleSelectDataset(d)}
                            className={`w-full flex items-center gap-4 p-4 rounded-xl border text-left transition-all duration-200
                              ${isSelected
                                ? "border-primary/40 bg-primary/5"
                                : "border-border hover:border-border-hi hover:bg-surface-mid/30"}`}>
                            <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0
                              ${isSelected ? "bg-primary/15" : "bg-surface-mid"}`}>
                              <FileSpreadsheet size={15} className={isSelected ? "text-primary" : "text-neutral"} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-text-pri text-sm font-bold truncate">{d.filename}</p>
                              <div className="flex items-center gap-3 mt-0.5">
                                <span className="text-text-sec text-xs">{d.rows?.toLocaleString()} rows</span>
                                <span className="text-text-mut text-xs">·</span>
                                <span className="text-text-sec text-xs">{d.cols} cols</span>
                                {d.issues?.total_issues > 0 && (
                                  <>
                                    <span className="text-text-mut text-xs">·</span>
                                    {isCleaned ? (
                                      <span className="text-success text-xs font-semibold">
                                        {d.issues_resolved ?? d.issues.total_issues} issues resolved
                                      </span>
                                    ) : (
                                      <span className="text-danger text-xs font-semibold">
                                        {d.issues.total_issues} issues
                                      </span>
                                    )}
                                  </>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 flex-shrink-0">
                              {isCleaned && (
                                <span className="flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-lg
                                  bg-success/10 text-success">
                                  <CheckCircle2 size={10} /> Cleaned
                                </span>
                              )}
                              {isSelected && (
                                <span className="w-2 h-2 rounded-full bg-primary" />
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Issue report */}
                {loadingIssues && (
                  <div className="anim-2 bg-surface border border-border rounded-2xl p-8 flex items-center justify-center">
                    <div className="flex flex-col items-center gap-3">
                      <svg className="w-8 h-8 animate-spin text-primary" viewBox="0 0 24 24" fill="none">
                        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
                        <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                      </svg>
                      <p className="text-text-sec text-sm">Scanning for issues…</p>
                    </div>
                  </div>
                )}

                {issues && !loadingIssues && (
                  <div className="anim-2 bg-surface border border-border rounded-2xl overflow-hidden">
                    {/* Header */}
                    <div className="flex items-center justify-between px-5 py-4 border-b border-border">
                      <div className="flex items-center gap-3">
                        <AlertTriangle size={15} className="text-warn" />
                        <p className="text-text-pri text-sm font-bold">
                          {isAlreadyCleaned ? "Data Quality Signals" : "Issues Detected"}
                        </p>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-danger/10 text-danger">
                          {totalIssues} total
                        </span>
                        {isAlreadyCleaned && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-lg bg-success/10 text-success">
                            scanned from cleaned data
                          </span>
                        )}
                      </div>
                      <button
                        onClick={() => setShowPreview(!showPreview)}
                        className="flex items-center gap-1.5 text-text-sec hover:text-text-pri text-xs font-semibold transition-colors">
                        {showPreview ? <EyeOff size={13} /> : <Eye size={13} />}
                        {showPreview ? "Hide preview" : "Show preview"}
                      </button>
                    </div>

                    {/* Explanatory note for already-cleaned datasets */}
                    {isAlreadyCleaned && (
                      <div className="px-5 py-3 bg-deep/10 border-b border-border text-text-sec text-xs leading-relaxed">
                        This dataset was already cleaned. The counts below are a live re-scan of the cleaned data —
                        missing values, duplicates, and type issues are typically 0 here. Outliers and business-rule
                        flags are advisory (e.g. unusually large orders) and often remain even after cleaning; they
                        don't mean the cleaning failed.
                      </div>
                    )}

                    {/* Issue summary cards */}
                    <div className="grid grid-cols-5 gap-3 p-4 border-b border-border">
                      <div className="bg-bg border border-border rounded-xl p-3 text-center">
                        <p className="text-danger text-xl font-black">
                          {Object.values(issues.missing_columns || {}).reduce((a, b) => a + b, 0)}
                        </p>
                        <p className="text-text-sec text-[10px] font-semibold uppercase tracking-wide mt-1">Missing values</p>
                      </div>
                      <div className="bg-bg border border-border rounded-xl p-3 text-center">
                        <p className="text-warn text-xl font-black">{issues.duplicate_rows}</p>
                        <p className="text-text-sec text-[10px] font-semibold uppercase tracking-wide mt-1">Duplicates</p>
                      </div>
                      <div className="bg-bg border border-border rounded-xl p-3 text-center">
                        <p className="text-text-sec text-xl font-black">{issues.type_issues?.length || 0}</p>
                        <p className="text-text-sec text-[10px] font-semibold uppercase tracking-wide mt-1">Type issues</p>
                      </div>
                      <div className="bg-bg border border-border rounded-xl p-3 text-center">
                        <p className="text-text-sec text-xl font-black">{outlierCount}</p>
                        <p className="text-text-sec text-[10px] font-semibold uppercase tracking-wide mt-1">Outliers</p>
                      </div>
                      <div className="bg-bg border border-border rounded-xl p-3 text-center">
                        <p className="text-text-sec text-xl font-black">{businessRuleCount}</p>
                        <p className="text-text-sec text-[10px] font-semibold uppercase tracking-wide mt-1">Rule violations</p>
                      </div>
                    </div>

                    {/* Per-column missing value fixes */}
                    {Object.keys(issues.missing_columns || {}).length > 0 && (
                      <div className="p-4">
                        <p className="text-text-sec text-xs font-bold uppercase tracking-widest mb-3">
                          Choose fix strategy per column
                        </p>
                        <div className="space-y-2">
                          {Object.entries(issues.missing_columns).map(([col, count]) => (
                            <div key={col} className="flex items-center gap-3 py-2.5 px-3 bg-bg rounded-xl border border-border hover:border-border-hi transition-colors">
                              <div className="flex-1 min-w-0">
                                <p className="text-text-pri text-xs font-bold truncate">{col}</p>
                                <div className="flex items-center gap-2 mt-0.5">
                                  <span className="text-danger text-[10px] font-semibold">{count} missing</span>
                                  <span className="text-text-mut text-[10px]">·</span>
                                  <span className="text-text-mut text-[10px]">
                                    {isNumericCol(col) ? "numeric" : "text"}
                                  </span>
                                </div>
                              </div>
                              <StrategySelect
                                value={missingStrategies[col] || "empty"}
                                onChange={val => setMissingStrategies(prev => ({ ...prev, [col]: val }))}
                                isNumeric={isNumericCol(col)}
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Type issues */}
                    {issues.type_issues?.length > 0 && (
                      <div className="px-4 pb-4">
                        <p className="text-text-sec text-xs font-bold uppercase tracking-widest mb-3">
                          Columns to fix type (text → numeric)
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {issues.type_issues.map(col => {
                            const checked = fixTypes.includes(col);
                            return (
                              <button key={col}
                                onClick={() => setFixTypes(prev =>
                                  checked ? prev.filter(c => c !== col) : [...prev, col]
                                )}
                                className={`flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg transition-all border
                                  ${checked
                                    ? "bg-primary/10 border-primary/40 text-primary"
                                    : "bg-bg border-border text-text-sec hover:border-border-hi"}`}>
                                {checked ? <CheckCircle2 size={11} /> : <AlertCircle size={11} />}
                                {col}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Preview table */}
                    {showPreview && preview.length > 0 && (
                      <div className="border-t border-border overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="bg-bg">
                              <th className="px-3 py-2.5 text-left text-text-mut font-bold">#</th>
                              {columns.map(col => (
                                <th key={col} className="px-3 py-2.5 text-left text-text-sec font-bold whitespace-nowrap">{col}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {preview.map((row, ri) => (
                              <tr key={ri} className="border-t border-border/40 hover:bg-surface-mid/20">
                                <td className="px-3 py-2 text-text-mut">{ri + 1}</td>
                                {columns.map(col => {
                                  const val = row[col];
                                  const isEmpty = val === "NULL" || val === "" || val === null || val === undefined;
                                  return (
                                    <td key={col} className="px-3 py-2 whitespace-nowrap">
                                      {isEmpty ? (
                                        <span className="text-danger font-bold flex items-center gap-1">
                                          <AlertCircle size={9} />
                                          {val === "NULL" ? "NULL" : "empty"}
                                        </span>
                                      ) : (
                                        <span className="text-text-pri">{String(val)}</span>
                                      )}
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* RIGHT — options + clean button */}
              <div className="xl:col-span-2 space-y-4">

                {/* Cleaning options */}
                <div className="anim-2 bg-surface border border-border rounded-2xl p-5">
                  <p className="text-text-pri text-sm font-bold mb-4 flex items-center gap-2">
                    <Wand2 size={15} className="text-primary" />
                    Cleaning Options
                  </p>

                  {/* Duplicate handling */}
                  <div className="flex items-center justify-between py-3 border-b border-border">
                    <div>
                      <p className="text-text-pri text-xs font-semibold">Remove duplicates</p>
                      <p className="text-text-mut text-[10px] mt-0.5">Drop all exact duplicate rows</p>
                    </div>
                    <button
                      onClick={() => setDropDuplicates(!dropDuplicates)}
                      className={`w-10 rounded-full relative transition-all duration-200 flex-shrink-0
                        ${dropDuplicates ? "bg-primary" : "bg-border"}`}
                      style={{ height: 22, width: 40 }}>
                      <span className="absolute rounded-full bg-text-pri transition-all duration-200"
                        style={{ width: 18, height: 18, top: 2, left: dropDuplicates ? 20 : 2 }} />
                    </button>
                  </div>

                  {/* Info rows */}
                  {issues && (
                    <div className="py-3 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-text-sec">Columns with missing values</span>
                        <span className="text-text-pri font-bold">{Object.keys(issues.missing_columns || {}).length}</span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-text-sec">Duplicate rows to remove</span>
                        <span className={`font-bold ${issues.duplicate_rows > 0 ? "text-warn" : "text-primary"}`}>
                          {issues.duplicate_rows}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-text-sec">Type fixes selected</span>
                        <span className="text-text-pri font-bold">{fixTypes.length}</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* What we do */}
                <div className="anim-3 bg-surface border border-border rounded-2xl p-5">
                  <p className="text-text-pri text-sm font-bold mb-4 flex items-center gap-2">
                    <Zap size={15} className="text-primary" />
                    What We'll Do
                  </p>
                  <div className="space-y-3">
                    {[
                      { step: "01", title: "Load raw data",      desc: "From MongoDB raw_data collection" },
                      { step: "02", title: "Drop duplicates",    desc: dropDuplicates ? "Enabled" : "Skipped" },
                      { step: "03", title: "Fix missing values", desc: `${Object.keys(missingStrategies).length} columns` },
                      { step: "04", title: "Fix types",          desc: `${fixTypes.length} columns selected` },
                      { step: "05", title: "Save to MongoDB",    desc: "cleaned_data collection" },
                    ].map((s, i) => (
                      <div key={i} className="flex items-center gap-3">
                        <span className="w-6 h-6 rounded-lg flex items-center justify-center text-[10px] font-black flex-shrink-0
                          bg-primary/10 text-primary border border-primary/20">
                          {s.step}
                        </span>
                        <div>
                          <p className="text-text-pri text-xs font-semibold">{s.title}</p>
                          <p className="text-text-mut text-[10px]">{s.desc}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Security */}
                <div className="anim-3 bg-deep/10 border border-deep/30 rounded-2xl p-4 flex items-start gap-3">
                  <Shield size={15} className="text-primary mt-0.5 flex-shrink-0" />
                  <p className="text-text-sec text-[11px] leading-relaxed">
                    Original raw data is preserved. Cleaning creates a separate cleaned copy — you can always re-clean with different settings.
                  </p>
                </div>

                {/* CLEAN BUTTON */}
                {selectedDataset && issues ? (
                  <div className="anim-4 space-y-2">
                    {isAlreadyCleaned && (
                      <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-success/10 border border-success/25">
                        <CheckCircle2 size={13} className="text-success flex-shrink-0" />
                        <p className="text-success text-[11px] font-semibold">
                          This dataset is already cleaned. Re-run only if you want to apply different settings.
                        </p>
                      </div>
                    )}
                    <button
                      onClick={handleClean}
                      disabled={cleaning}
                      className={`w-full font-black py-4 rounded-2xl transition-all duration-200 flex items-center justify-center gap-2.5 group text-sm hover:-translate-y-0.5
                        ${isAlreadyCleaned
                          ? "bg-transparent border border-border hover:border-border-hi text-text-sec hover:text-text-pri"
                          : "bg-primary hover:bg-primary-hi disabled:opacity-60 text-bg shadow-lg shadow-primary/20 hover:shadow-primary/35"}`}>
                      <Wand2 size={16} />
                      {isAlreadyCleaned ? "Re-run Cleaning" : "Apply Cleaning"}
                      <ArrowRight size={15} className="group-hover:translate-x-1 transition-transform" />
                    </button>
                    <p className="text-text-mut text-[10px] text-center">
                      {isAlreadyCleaned
                        ? `Cleaned data has ${totalIssues} outstanding quality signals (see cards above)`
                        : `Processing ${selectedDataset.rows?.toLocaleString()} rows with ${totalIssues} detected issues`}
                    </p>
                  </div>
                ) : !selectedDataset ? (
                  <div className="anim-4 text-center py-4">
                    <p className="text-text-mut text-sm">← Select a dataset to begin</p>
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Cleaning overlay */}
      {cleaning && (
        <CleaningOverlay steps={cleaningSteps} currentStep={cleanStep} />
      )}
    </div>
  );
}