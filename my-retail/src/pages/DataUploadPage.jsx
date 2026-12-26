import { useState, useRef, useCallback, useEffect } from "react";
import {
  Wand2, Bell, Search, FileSpreadsheet, FileText, X, CheckCircle2,
  AlertCircle, AlertTriangle, Clock, ArrowRight, Eye, Trash2, RefreshCw,
  HardDrive, Zap, Shield, Table2, Plus,
  CloudUpload, FilePlus2, BarChart3
} from "lucide-react";
import { auth } from "../firebase";
import { onAuthStateChanged } from "firebase/auth";
import { apiUpload, apiDeleteDataset, API_BASE as API } from "../services/api.js";
import { getSettings } from "../utils/settings";
import { useNavigate } from "react-router-dom";
import Sidebar from "../pages/Sidebar";
import { T } from "../theme/tokens";

// Helper for translucent tints using CSS variables
const alpha = (color, pct) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;

// ─── File type icon ───────────────────────────────────────────────────────────
function FileIcon({ ext }) {
  const isCSV = ext === "csv";
  return (
    <div className={`w-10 h-12 rounded-lg flex flex-col items-center justify-center relative flex-shrink-0
      ${isCSV ? "bg-primary/10 border border-primary/30" : "bg-deep/20 border border-deep/40"}`}>
      <FileSpreadsheet size={18} className={isCSV ? "text-primary" : "text-neutral"} />
      <span className={`absolute -bottom-1.5 text-[8px] font-black px-1 py-0.5 rounded
        ${isCSV ? "bg-primary text-bg" : "bg-deep text-text-pri"}`}>
        {ext.toUpperCase()}
      </span>
    </div>
  );
}

// ─── Progress ring ────────────────────────────────────────────────────────────
function ProgressRing({ pct, size = 36, stroke = 3, color = T.primary }) {
  const r = (size - stroke * 2) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={T.border} strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke}
        strokeDasharray={circ} strokeDashoffset={offset} strokeLinecap="round"
        style={{ transition: "stroke-dashoffset 0.4s ease" }} />
    </svg>
  );
}

// ─── Upload dropzone ─────────────────────────────────────────────────────────
function DropZone({ onFiles }) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setDragging(false);
    const files = Array.from(e.dataTransfer.files);
    onFiles(files);
  }, [onFiles]);

  const handleChange = (e) => {
    const files = Array.from(e.target.files);
    onFiles(files);
    e.target.value = "";
  };

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      onClick={() => inputRef.current?.click()}
      className={`relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed
        cursor-pointer transition-all duration-300 overflow-hidden select-none
        ${dragging
          ? "border-primary bg-primary/5 scale-[1.01] shadow-[0_0_40px_rgba(0,212,126,0.15)]"
          : "border-border bg-surface hover:border-primary/50 hover:bg-primary/[0.03]"}`}
      style={{ minHeight: 240 }}
    >
      {/* Animated grid on drag */}
      {dragging && (
        <div className="absolute inset-0 pointer-events-none">
          <svg className="absolute inset-0 w-full h-full opacity-10" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <pattern id="dgrid" width="32" height="32" patternUnits="userSpaceOnUse">
                <path d="M 32 0 L 0 0 0 32" fill="none" stroke={T.primary} strokeWidth="0.5" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#dgrid)" />
          </svg>
        </div>
      )}

      {/* Corner decorators */}
      {[["top-3 left-3", "border-t-2 border-l-2"], ["top-3 right-3", "border-t-2 border-r-2"],
        ["bottom-3 left-3", "border-b-2 border-l-2"], ["bottom-3 right-3", "border-b-2 border-r-2"]
      ].map(([pos, bor]) => (
        <div key={pos} className={`absolute w-5 h-5 ${pos} ${bor} ${dragging ? "border-primary" : "border-border-hi"} transition-colors duration-300`} />
      ))}

      {/* Center content */}
      <div className="flex flex-col items-center gap-4 px-8 py-10 z-10">
        <div className={`w-16 h-16 rounded-2xl flex items-center justify-center transition-all duration-300
          ${dragging ? "bg-primary/20 shadow-[0_0_24px_rgba(0,212,126,0.3)]" : "bg-surface-mid"}`}>
          <CloudUpload size={28} className={dragging ? "text-primary" : "text-text-mut"} strokeWidth={1.5} />
        </div>

        <div className="text-center">
          <p className={`text-base font-bold mb-1 transition-colors ${dragging ? "text-primary" : "text-text-pri"}`}>
            {dragging ? "Drop your file here" : "Drag & drop your dataset"}
          </p>
          <p className="text-text-sec text-sm">
            or <span className="text-primary font-semibold underline underline-offset-2">browse files</span> from your computer
          </p>
        </div>

        <div className="flex items-center gap-3">
          {[
            { icon: FileSpreadsheet, label: "CSV",  colorClass: "text-primary" },
            { icon: FileSpreadsheet, label: "XLSX", colorClass: "text-neutral" },
            { icon: FileText,        label: "XLS",  colorClass: "text-text-sec" },
          ].map(f => (
            <div key={f.label} className="flex items-center gap-1.5 bg-bg border border-border rounded-lg px-2.5 py-1.5">
              <f.icon size={12} className={f.colorClass} />
              <span className="text-text-sec text-[11px] font-bold">{f.label}</span>
            </div>
          ))}
        </div>

        <p className="text-text-mut text-xs">Maximum file size: <span className="text-text-sec font-semibold">50 MB</span></p>
      </div>

      <input ref={inputRef} type="file" accept=".csv,.xlsx,.xls" multiple className="hidden" onChange={handleChange} />
    </div>
  );
}

// ─── File row in queue ────────────────────────────────────────────────────────
function FileRow({ file, onRemove, onPreview }) {
  const progress = file.status === "done" || file.status === "cleaned" ? 100 : file.status === "uploading" ? file.progress : 0;
  const ext = file.name.split(".").pop().toLowerCase();
  const sizeMB = (file.size / 1024 / 1024).toFixed(2);

  const statusConfig = {
    pending:   { label: "Pending",    badgeClass: "bg-text-sec/10 text-text-sec", icon: Clock },
    uploading: { label: "Uploading…", badgeClass: "bg-primary/10 text-primary",   icon: RefreshCw },
    done:      { label: "Ready",      badgeClass: "bg-success/10 text-success",   icon: CheckCircle2 },
    cleaning:  { label: "Cleaning…",  badgeClass: "bg-primary/10 text-primary",   icon: RefreshCw },
    cleaned:   { label: "Cleaned",    badgeClass: "bg-success/10 text-success",   icon: CheckCircle2 },
    error:     { label: "Error",      badgeClass: "bg-danger/10 text-danger",     icon: AlertCircle },
  };
  const s = statusConfig[file.status] || statusConfig.pending;
  const StatusIcon = s.icon;

  return (
    <div className="flex items-center gap-4 p-4 bg-bg border border-border rounded-xl
      hover:border-border-hi transition-all duration-200 group">
      <FileIcon ext={ext} />

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <p className="text-text-pri text-sm font-bold truncate">{file.name}</p>
          <span className={`flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-lg ${s.badgeClass}`}>
            <StatusIcon size={10} className={file.status === "uploading" || file.status === "cleaning" ? "animate-spin" : ""} />
            {s.label}
          </span>
        </div>
        <div className="flex items-center gap-3">
          {file.size > 0 && (
            <>
              <span className="text-text-sec text-xs">{sizeMB} MB</span>
              {file.rows && <span className="text-text-mut text-xs">•</span>}
            </>
          )}
          {file.rows && <span className="text-text-sec text-xs">{file.rows.toLocaleString()} rows</span>}
          {file.cols && <span className="text-text-mut text-xs">•</span>}
          {file.cols && <span className="text-text-sec text-xs">{file.cols} columns</span>}
        </div>
        {/* Progress bar */}
        {file.status === "uploading" && (
          <div className="mt-2 h-1 bg-border rounded-full overflow-hidden">
            <div className="h-full bg-gradient-to-r from-deep to-primary rounded-full transition-all duration-300"
              style={{ width: `${progress}%` }} />
          </div>
        )}
        {(file.status === "done" || file.status === "cleaned") && (
          <div className="mt-2 h-1 bg-border rounded-full overflow-hidden">
            <div className="h-full bg-gradient-to-r from-deep to-success rounded-full w-full" />
          </div>
        )}
      </div>

      {file.status === "uploading" && (
        <div className="flex items-center justify-center flex-shrink-0 relative">
          <ProgressRing pct={progress} />
          <span className="absolute text-[8px] font-black text-text-pri">{progress}%</span>
        </div>
      )}

      <div className="flex items-center gap-1.5 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
        {(file.status === "done" || file.status === "cleaned") && (
          <button
            type="button"
            onClick={() => onPreview(file)}
            title="Preview dataset"
            className="w-8 h-8 rounded-lg bg-surface border border-border hover:border-primary/40 flex items-center justify-center text-text-sec hover:text-primary transition-all"
          >
            <Eye size={13} />
          </button>
        )}
        <button
          type="button"
          onClick={() => onRemove(file.datasetId || file.id, file.name)}
          title="Delete dataset"
          className="w-8 h-8 rounded-lg bg-surface border border-border hover:border-danger/40 flex items-center justify-center text-text-sec hover:text-danger transition-all"
        >
          <Trash2 size={13} />
        </button>
      </div>
    </div>
  );
}

// ─── Preview modal ────────────────────────────────────────────────────────────
function PreviewModal({ file, onClose, onProceedToCleaning }) {
  const [realPreview, setRealPreview] = useState([]);
  const [realColumns, setRealColumns] = useState([]);
  const [realIssues, setRealIssues] = useState(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [retryCount, setRetryCount] = useState(0);
  const isCleaned = file.status === "cleaned";

  useEffect(() => {
    const controller = new AbortController();

    const fetchPreview = async () => {
      if (!file.datasetId) {
        setLoading(false);
        return;
      }

      const cacheKey = `retailiq_preview_${file.datasetId}_${file.status}`;
      if (retryCount === 0) {
        const cached = sessionStorage.getItem(cacheKey);
        if (cached) {
          try {
            const parsed = JSON.parse(cached);
            setRealPreview(parsed.preview || []);
            setRealColumns(parsed.columns || []);
            setRealIssues(parsed.issues || null);
            setLoading(false);
            return;
          } catch {
            sessionStorage.removeItem(cacheKey);
          }
        }
      }

      setLoading(true);
      setFetchError("");

      try {
        const token = localStorage.getItem("jwt");
        const res = await fetch(`${API}/api/dataset/${file.datasetId}/issues`, {
          signal: controller.signal,
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load dataset preview.");

        setRealPreview(data.preview || []);
        setRealColumns(data.columns || []);
        setRealIssues(data.issues || null);
        sessionStorage.setItem(cacheKey, JSON.stringify(data));
      } catch (err) {
        if (err.name !== "AbortError") {
          console.error("Failed to fetch preview:", err);
          setFetchError(err.message || "Could not load preview from server.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    fetchPreview();
    return () => controller.abort();
  }, [file.datasetId, file.status, retryCount]);

  const totalIssues = realIssues?.total_issues || 0;
  const missingCols = Object.keys(realIssues?.missing_columns || {});

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-bg-deep/90 backdrop-blur-md">
      <div className="bg-surface border border-border rounded-2xl w-full max-w-5xl max-h-[80vh] flex flex-col shadow-[0_32px_80px_rgba(0,0,0,0.6)]">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div className="flex items-center gap-3">
            <FileIcon ext={file.name.split(".").pop()} />
            <div>
              <p className="text-text-pri font-bold text-sm">{file.name}</p>
              <p className="text-text-sec text-xs mt-0.5">
                Preview — first {realPreview.length} rows · {realColumns.length} columns
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {totalIssues > 0 && (
              <div className="flex items-center gap-1.5 bg-danger/10 border border-danger/20 rounded-lg px-2.5 py-1.5">
                <AlertCircle size={11} className="text-danger" />
                <span className="text-danger text-[11px] font-bold">{totalIssues} issues detected</span>
              </div>
            )}
            {totalIssues === 0 && !loading && !fetchError && (
              <div className="flex items-center gap-1.5 bg-success/10 border border-success/20 rounded-lg px-2.5 py-1.5">
                <CheckCircle2 size={11} className="text-success" />
                <span className="text-success text-[11px] font-bold">No issues found</span>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-bg border border-border flex items-center justify-center text-text-sec hover:text-text-pri transition-colors"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="flex-1 overflow-auto p-4">
          {loading ? (
            <div className="flex items-center justify-center h-40 gap-3">
              <svg className="w-6 h-6 animate-spin text-primary" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
                <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
              </svg>
              <span className="text-text-sec text-sm">Loading preview rows…</span>
            </div>
          ) : fetchError ? (
            <div className="flex flex-col items-center justify-center h-40 gap-3 text-center">
              <AlertCircle size={22} className="text-danger" />
              <p className="text-text-sec text-xs max-w-md">{fetchError}</p>
              <button
                type="button"
                onClick={() => setRetryCount((n) => n + 1)}
                className="px-3.5 py-1.5 text-xs font-bold rounded-lg bg-primary text-bg hover:bg-primary-hi transition-colors"
              >
                Retry preview
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-border overflow-hidden">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-bg border-b border-border">
                    <th className="px-3 py-2.5 text-left text-text-mut font-bold w-8 sticky left-0 bg-bg">#</th>
                    {realColumns.map(col => {
                      const hasMissing = !isCleaned && missingCols.includes(col);
                      return (
                        <th key={col}
                          className={`px-3 py-2.5 text-left font-bold whitespace-nowrap ${
                            hasMissing ? "text-danger" : "text-text-sec"
                          }`}>
                          {col}
                          {hasMissing && (
                            <span className="ml-1 text-[9px] bg-danger/15 text-danger px-1 py-0.5 rounded">
                              {realIssues.missing_columns[col]} null
                            </span>
                          )}
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {realPreview.map((row, ri) => {
                    const rowHasIssue = !isCleaned && realColumns.some(col => {
                      const val = row[col];
                      return val === "NULL" || val === "" || val === null || val === undefined;
                    });
                    return (
                      <tr key={ri}
                        className={`border-b border-border/40 transition-colors
                          ${rowHasIssue
                            ? "bg-danger/5 hover:bg-danger/10"
                            : "hover:bg-surface-mid/30"}`}>
                        <td className="px-3 py-2.5 text-text-mut font-mono sticky left-0 bg-inherit">{ri + 1}</td>
                        {realColumns.map(col => {
                          const val = row[col];
                          const isEmpty = !isCleaned && (val === "NULL" || val === "" || val === null || val === undefined);
                          return (
                            <td key={col} className="px-3 py-2.5 whitespace-nowrap">
                              {isEmpty ? (
                                <span className="flex items-center gap-1 text-danger font-bold">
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
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-border flex items-center justify-between">
          <div className="flex items-center gap-4">
            <p className="text-text-sec text-xs">
              Showing {realPreview.length} of{" "}
              <span className="text-text-pri font-bold">{file.rows?.toLocaleString()}</span> rows
            </p>
            {realIssues && (
              <div className="flex items-center gap-3 text-xs">
                <span className="text-danger">
                  {Object.values(realIssues.missing_columns || {}).reduce((a, b) => a + b, 0)} missing
                </span>
                <span className="text-text-mut">·</span>
                <span className="text-warn">{realIssues.duplicate_rows} dupes</span>
              </div>
            )}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-text-sec hover:text-text-pri border border-border hover:border-border-hi rounded-xl transition-all"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => { onClose(); onProceedToCleaning(file); }}
              className="px-4 py-2 text-xs font-black rounded-xl transition-all flex items-center gap-1.5 bg-primary text-bg hover:bg-primary-hi"
            >
              {isCleaned ? "View Analytics & Charts" : "Proceed to Cleaning"}
              <ArrowRight size={12} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Main Upload Page ─────────────────────────────────────────────────────────
export default function UploadPage() {
  const [files, setFiles] = useState([]);
  const [previewFile, setPreviewFile] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null); // { id, name }
  const [deleting, setDeleting] = useState(false);
  const [activeTab, setActiveTab] = useState("upload");
  const [searchQuery, setSearchQuery] = useState("");
  const [user, setUser] = useState(null);
  const navigate = useNavigate();

  const handleFiles = async (incomingFiles) => {
    for (const file of incomingFiles) {
      const tempId = Date.now() + Math.random();
      setFiles(prev => [...prev, {
        id: tempId,
        name: file.name,
        size: file.size,
        status: "uploading",
        progress: 40,
      }]);

      try {
        const data = await apiUpload(file);

        setFiles(prev => prev.map(f =>
          f.id === tempId ? {
            ...f,
            id: data.datasetId,
            status: "done",
            progress: 100,
            rows: data.rows,
            cols: data.cols,
            datasetId: data.datasetId,
            issues: data.issues,
          } : f
        ));

        // Respect SettingsPage auto-clean preference
        const { autoCleanOnUpload } = getSettings();
        if (autoCleanOnUpload && data.datasetId) {
          navigate(`/cleaning?datasetId=${data.datasetId}&autoClean=1`);
          return;
        }
      } catch (err) {
        setFiles(prev => prev.map(f =>
          f.id === tempId ? { ...f, status: "error" } : f
        ));
        console.error("Upload error:", err);
      }
    }
  };

  const openCleaningPage = (file) => {
    if (!file?.datasetId) return;
    setPreviewFile(null);

    if (file.status === "cleaned") {
      navigate(`/analytics?datasetId=${file.datasetId}`);
    } else {
      navigate(`/cleaning?datasetId=${file.datasetId}&autoClean=1`);
    }
  };

  useEffect(() => {
    const fetchExistingDatasets = async () => {
      try {
        const token = localStorage.getItem("jwt");
        if (!token || token === "undefined") return;

        const res = await fetch(`${API}/api/datasets`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (!res.ok) {
          console.error("Failed to fetch datasets:", res.status);
          return;
        }

        const data = await res.json();

        const existingFiles = (data.datasets || []).map(d => ({
          id: d._id,
          datasetId: d._id,
          name: d.filename,
          size: d.size || 0,
          status: d.status === "cleaned" ? "cleaned" : "done",
          progress: 100,
          rows: d.rows,
          cols: d.cols,
          issues: d.issues,
        }));

        setFiles(existingFiles);
      } catch (err) {
        console.error("Error fetching datasets:", err);
      }
    };

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });

    fetchExistingDatasets();

    return () => unsubscribe();
  }, []);

  const removeFile = (id, name = "this dataset") => {
    setDeleteTarget({ id, name });
  };

  const confirmDelete = async () => {
    if (!deleteTarget?.id) return;
    setDeleting(true);
    try {
      await apiDeleteDataset(deleteTarget.id);

      sessionStorage.removeItem(`retailiq_preview_${deleteTarget.id}_done`);
      sessionStorage.removeItem(`retailiq_preview_${deleteTarget.id}_cleaned`);
      sessionStorage.removeItem(`retailiq_analytics_${deleteTarget.id}`);

      setFiles((prev) =>
        prev.filter((f) => String(f.datasetId ?? f.id) !== String(deleteTarget.id))
      );
      setDeleteTarget(null);
    } catch (err) {
      console.error("Delete failed:", err);
      alert(err.message || "Failed to delete dataset from server.");
    } finally {
      setDeleting(false);
    }
  };

  const filteredFiles = files.filter((f) =>
    f.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );
  const doneFiles = files.filter(f => f.status === "done");

  const totalSize = files.reduce((a, f) => a + f.size, 0);
  const totalRows = files.filter(f => f.rows).reduce((a, f) => a + f.rows, 0);

  return (
    <div className="flex h-screen bg-bg text-text-pri overflow-hidden">
      <style>{`
        @keyframes fadeUp { from{opacity:0;transform:translateY(16px)} to{opacity:1;transform:translateY(0)} }
        @keyframes slideIn { from{opacity:0;transform:translateX(-12px)} to{opacity:1;transform:translateX(0)} }
        @keyframes pulseDot { 0%,100%{box-shadow:0 0 0 0 ${alpha(T.primary, 50)}} 50%{box-shadow:0 0 0 5px ${alpha(T.primary, 0)}} }
        .anim-1 { animation: fadeUp 0.5s 0.05s ease forwards; opacity:0; }
        .anim-2 { animation: fadeUp 0.5s 0.15s ease forwards; opacity:0; }
        .anim-3 { animation: fadeUp 0.5s 0.25s ease forwards; opacity:0; }
        .anim-4 { animation: fadeUp 0.5s 0.35s ease forwards; opacity:0; }
        .anim-5 { animation: fadeUp 0.5s 0.45s ease forwards; opacity:0; }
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
            <h1 className="text-text-pri text-lg font-black tracking-tight">Upload Dataset</h1>
            <p className="text-text-mut text-xs mt-0.5">Import your retail data for cleaning and analysis</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative hidden md:block">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-mut" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search files…"
                className="bg-surface border border-border rounded-xl pl-9 pr-4 py-2 text-sm text-text-pri
                  placeholder-text-mut focus:outline-none focus:border-primary/40 w-44 transition-all focus:w-56 duration-300"
              />
            </div>
            <button
              type="button"
              className="relative w-9 h-9 rounded-xl bg-surface border border-border flex items-center justify-center text-text-sec hover:text-text-pri hover:border-border-hi transition-all"
            >
              <Bell size={16} strokeWidth={2} />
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

          {/* Stats strip */}
          <div className="grid grid-cols-4 gap-4 mb-6 anim-1">
            {[
              { icon: HardDrive,       label: "Storage Used",   value: `${(totalSize / 1024 / 1024).toFixed(1)} MB`, sub: "of 500 MB" },
              { icon: FileSpreadsheet, label: "Datasets",       value: files.length.toString(),                    sub: `${doneFiles.length} ready` },
              { icon: Table2,          label: "Total Rows",     value: totalRows.toLocaleString(),                 sub: "across all files" },
              { icon: Zap,             label: "Ready to Clean", value: doneFiles.length.toString(),                sub: "files queued" },
            ].map((s, i) => (
              <div key={i} className="bg-surface border border-border rounded-2xl px-4 py-4 flex items-center gap-3 hover:border-border-hi transition-colors">
                <div className="w-9 h-9 rounded-xl bg-surface-mid flex items-center justify-center flex-shrink-0">
                  <s.icon size={16} className="text-primary" strokeWidth={2} />
                </div>
                <div>
                  <p className="text-text-sec text-[10px] font-semibold tracking-wide uppercase leading-none mb-1">{s.label}</p>
                  <p className="text-text-pri text-base font-black leading-none">{s.value}</p>
                  <p className="text-text-mut text-[10px] mt-0.5">{s.sub}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Tab switcher */}
          <div className="flex items-center gap-1 bg-surface border border-border rounded-xl p-1 w-fit mb-6 anim-2">
            {[
              { id: "upload",   label: "Upload New",  icon: FilePlus2 },
              { id: "datasets", label: "My Datasets", icon: FileSpreadsheet },
            ].map(t => (
              <button key={t.id} type="button" onClick={() => setActiveTab(t.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold transition-all duration-200
                  ${activeTab === t.id ? "bg-primary text-bg" : "text-text-sec hover:text-text-pri"}`}>
                <t.icon size={14} />
                {t.label}
              </button>
            ))}
          </div>

          {activeTab === "upload" ? (
            <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">

              {/* Left — dropzone + queue */}
              <div className="xl:col-span-3 space-y-4">

                {/* Dropzone */}
                <div className="anim-2">
                  <DropZone onFiles={handleFiles} />
                </div>

                {/* File queue */}
                {filteredFiles.length > 0 && (
                  <div className="anim-3">
                    <div className="flex items-center justify-between mb-3">
                      <p className="text-text-pri text-sm font-bold">Upload Queue
                        <span className="ml-2 text-text-mut font-normal text-xs">({filteredFiles.length} file{filteredFiles.length !== 1 ? "s" : ""})</span>
                      </p>
                    </div>
                    <div className="space-y-2">
                      {filteredFiles.map(f => (
                        <div key={f.id} style={{ animation: "slideIn 0.35s ease forwards" }}>
                          <FileRow file={f} onRemove={removeFile} onPreview={setPreviewFile} />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Right — info panel */}
              <div className="xl:col-span-2 space-y-4">

                {/* Supported formats */}
                <div className="anim-3 bg-surface border border-border rounded-2xl p-5">
                  <p className="text-text-pri text-sm font-bold mb-4 flex items-center gap-2">
                    <FileSpreadsheet size={15} className="text-primary" />
                    Supported Formats
                  </p>
                  <div className="space-y-3">
                    {[
                      { ext: "CSV",  desc: "Comma-separated values", size: "Up to 50 MB", color: T.primary },
                      { ext: "XLSX", desc: "Excel workbook (2007+)", size: "Up to 50 MB", color: T.neutral },
                      { ext: "XLS",  desc: "Excel 97–2003 format",   size: "Up to 25 MB", color: T.textSec },
                    ].map(f => (
                      <div key={f.ext} className="flex items-center gap-3 p-3 bg-bg rounded-xl border border-border hover:border-border-hi transition-colors">
                        <span className="text-[11px] font-black px-2 py-1 rounded-lg"
                          style={{ background: alpha(f.color, 10), color: f.color, border: `1px solid ${alpha(f.color, 20)}` }}>
                          .{f.ext}
                        </span>
                        <div className="flex-1">
                          <p className="text-text-pri text-xs font-semibold">{f.desc}</p>
                          <p className="text-text-mut text-[10px]">{f.size}</p>
                        </div>
                        <CheckCircle2 size={13} className="text-primary" />
                      </div>
                    ))}
                  </div>
                </div>

                {/* What happens next */}
                <div className="anim-4 bg-surface border border-border rounded-2xl p-5">
                  <p className="text-text-pri text-sm font-bold mb-4 flex items-center gap-2">
                    <Zap size={15} className="text-primary" />
                    What Happens Next
                  </p>
                  <div className="space-y-3">
                    {[
                      { step: "01", title: "File validation",  desc: "Format & size check",        color: T.primary },
                      { step: "02", title: "Schema detection", desc: "Columns auto-identified",     color: T.success },
                      { step: "03", title: "Issue scanning",   desc: "Nulls, dupes & errors found", color: T.deep },
                      { step: "04", title: "Ready to clean",   desc: "Open cleaning workflow",      color: T.textSec },
                    ].map((s, i) => (
                      <div key={i} className="flex items-center gap-3">
                        <span className="w-6 h-6 rounded-lg flex items-center justify-center text-[10px] font-black flex-shrink-0"
                          style={{ background: alpha(s.color, 12), color: s.color, border: `1px solid ${alpha(s.color, 22)}` }}>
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

                {/* Security note */}
                <div className="anim-5 bg-deep/10 border border-deep/30 rounded-2xl p-4 flex items-start gap-3">
                  <Shield size={16} className="text-primary mt-0.5 flex-shrink-0" />
                  <div>
                    <p className="text-text-pri text-xs font-bold mb-1">Your data is secure</p>
                    <p className="text-text-sec text-[11px] leading-relaxed">
                      Files are encrypted in transit (TLS 1.3) and at rest (AES-256). We never share your data with third parties.
                    </p>
                  </div>
                </div>

                {/* CTA — proceed to cleaning */}
                {doneFiles.length > 0 && (
                  <div className="anim-5">
                    <button
                      type="button"
                      onClick={() => {
                        const firstReady = files.find(f => f.status === "done" && f.datasetId);
                        if (firstReady) openCleaningPage(firstReady);
                      }}
                      className="w-full bg-primary hover:bg-primary-hi text-bg font-black py-4 rounded-2xl
                      transition-all duration-200 shadow-lg shadow-primary/20 hover:shadow-primary/35
                      flex items-center justify-center gap-2.5 group text-sm hover:-translate-y-0.5"
                    >
                      <Wand2 size={16} />
                      Proceed to Data Cleaning
                      <ArrowRight size={15} className="group-hover:translate-x-1 transition-transform" />
                    </button>
                    <p className="text-text-mut text-[10px] text-center mt-2">
                      {doneFiles.length} file{doneFiles.length !== 1 ? "s" : ""} ready · {totalRows.toLocaleString()} rows queued
                    </p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* ── My Datasets tab ── */
            <div className="anim-2 space-y-3">
              <div className="flex items-center justify-between mb-4">
                <p className="text-text-sec text-sm">{filteredFiles.length} dataset{filteredFiles.length !== 1 ? "s" : ""} in your workspace</p>
                <button type="button" onClick={() => setActiveTab("upload")}
                  className="flex items-center gap-1.5 text-primary hover:text-primary-hi text-xs font-bold transition-colors">
                  <Plus size={12} /> Add New
                </button>
              </div>
              {filteredFiles.map(f => (
                <div key={f.id} className="flex items-center gap-4 p-4 bg-surface border border-border rounded-xl hover:border-border-hi transition-all group">
                  <FileIcon ext={f.name.split(".").pop()} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-text-pri text-sm font-bold truncate">{f.name}</p>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-lg ${
                        f.status === "cleaned" ? "bg-success/10 text-success" : "bg-warn/10 text-warn"
                      }`}>
                        {f.status === "cleaned" ? "Cleaned" : "Raw"}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 mt-1">
                      {f.size > 0 && <span className="text-text-sec text-xs">{(f.size / 1024 / 1024).toFixed(2)} MB</span>}
                      {f.rows && <><span className="text-text-mut text-xs">·</span><span className="text-text-sec text-xs">{f.rows.toLocaleString()} rows</span></>}
                      {f.cols && <><span className="text-text-mut text-xs">·</span><span className="text-text-sec text-xs">{f.cols} cols</span></>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={() => setPreviewFile(f)}
                      className="flex items-center gap-1.5 text-xs font-bold text-text-sec hover:text-primary px-3 py-1.5
                        bg-bg border border-border hover:border-primary/30 rounded-lg transition-all"
                    >
                      <Eye size={12} /> Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => openCleaningPage(f)}
                      disabled={f.status === "cleaning"}
                      className="flex items-center gap-1.5 text-xs font-bold text-bg bg-primary hover:bg-primary-hi
                        disabled:opacity-60 px-3 py-1.5 rounded-lg transition-all"
                    >
                      {f.status === "cleaned" ? (
                        <>
                          <BarChart3 size={12} /> Analytics
                        </>
                      ) : (
                        <>
                          <Wand2 size={12} /> {f.status === "cleaning" ? "Cleaning" : "Clean"}
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFile(f.datasetId || f.id, f.name)}
                      className="w-7 h-7 flex items-center justify-center text-text-mut hover:text-danger transition-colors"
                      title="Delete dataset"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>

      {/* Preview Modal */}
      {previewFile && (
        <PreviewModal
          file={previewFile}
          onClose={() => setPreviewFile(null)}
          onProceedToCleaning={openCleaningPage}
        />
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl bg-surface border border-border p-6 shadow-[0_24px_60px_rgba(0,0,0,0.6)]">
            <div className="flex items-start gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-danger/10 border border-danger/25 flex items-center justify-center flex-shrink-0">
                <AlertTriangle size={18} className="text-danger" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-text-pri">Delete Dataset?</h3>
                <p className="text-xs text-text-sec mt-1 leading-relaxed">
                  Are you sure you want to permanently delete{" "}
                  <span className="text-text-pri font-semibold break-all">
                    {deleteTarget.name}
                  </span>
                  ? This removes the dataset and its records from MongoDB and cannot be undone.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 mt-5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-bg border border-border text-text-sec hover:text-text-pri hover:border-border-hi transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={confirmDelete}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-danger hover:opacity-90 text-white transition-opacity disabled:opacity-50"
              >
                {deleting ? "Deleting…" : "Delete Permanently"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}