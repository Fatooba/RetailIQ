import { useState, useEffect, useCallback, useId } from "react";
import {
  Upload, Wand2, TrendingUp, Sparkles,
  Bell, Search, ChevronRight, ArrowUpRight,
  Users, ShoppingBag, DollarSign, Target,
  RefreshCw, Calendar, AlertTriangle, CheckCircle2,
  ChevronDown, Download, FileSpreadsheet, BarChart3,
  Database, Receipt, Package
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart, Area,
  XAxis, YAxis, CartesianGrid,
  Tooltip as RTooltip,
} from "recharts";
import { auth } from "../firebase";
import { onAuthStateChanged } from "firebase/auth";
import { useNavigate } from "react-router-dom";
import Sidebar from "../pages/Sidebar";
import { T, CAT8, TIP_STYLE } from "../theme/tokens";

import { API_BASE as API } from "../services/api";
const alpha = (color, pct) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;

// ─── Format helpers ───────────────────────────────────────────────────────────
const fmtCompact = (v, isCurrency = false) => {
  if (v == null || isNaN(v)) return "—";
  const abs = Math.abs(v);
  let numStr;
  if (abs >= 1e6) numStr = `${(v / 1e6).toFixed(2)}M`;
  else if (abs >= 1e3) numStr = `${(v / 1e3).toFixed(1)}K`;
  else numStr = Number.isInteger(v) ? v.toLocaleString() : v.toFixed(2);
  return isCurrency ? `$${numStr}` : numStr;
};

const truncate = (s, n = 18) => (s && s.length > n ? s.slice(0, n - 1) + "…" : s || "");

// ─── Pick an icon that matches the metric ────────────────────────────────────
const pickIcon = (label = "") => {
  const l = label.toLowerCase();
  if (/order value|average|avg/.test(l)) return Receipt;
  if (/revenue|sales|profit|amount/.test(l)) return DollarSign;
  if (/record|row/.test(l)) return Database;
  if (/unit|quantity|qty/.test(l)) return Package;
  if (/customer|user/.test(l)) return Users;
  if (/order/.test(l)) return ShoppingBag;
  return Target;
};

// ─── Sparkline: always the card's accent colour, never red ───────────────────
function Sparkline({ data = [], color = T.primary, height = 44 }) {
  const gradId = useId().replace(/:/g, "");
  if (!data || data.length < 2) return null;
  const chartData = data.map((v, i) => ({ i, v: Number(v) || 0 }));

  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={`sp-${gradId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.35} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <YAxis hide domain={["dataMin", "dataMax"]} />
          <Area
            type="monotone"
            dataKey="v"
            stroke={color}
            strokeWidth={2}
            fill={`url(#sp-${gradId})`}
            dot={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

// ─── Live Revenue / Primary Metric Trend Chart (Recharts + Tooltip) ───────────
function LiveTrendChart({ points = [], valueKey = "value", seriesLabel = "Value" }) {
  if (!points || points.length < 2) {
    return (
      <div className="h-[220px] flex items-center justify-center text-xs text-text-mut">
        No time-series trend detected in this dataset.
      </div>
    );
  }

  const chartData = points.map((p) => ({
    date: String(p.date ?? "").slice(0, 7),
    value: Number(p[valueKey] ?? 0),
  }));

  const CustomTip = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null;
    const val = payload[0].value;
    return (
      <div style={TIP_STYLE}>
        <p className="text-text-mut text-[10px] mb-1">{label}</p>
        <p className="text-text-pri text-xs font-extrabold">
          {seriesLabel}: {fmtCompact(val, /revenue|sales|total|amount|profit/i.test(seriesLabel))}
        </p>
      </div>
    );
  };

  return (
    <div style={{ width: "100%", height: 220 }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 10, right: 16, bottom: 4, left: 0 }}>
          <defs>
            <linearGradient id="dashTrendGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={T.primary} stopOpacity={0.28} />
              <stop offset="100%" stopColor={T.primary} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={T.border} strokeDasharray="3 6" vertical={false} />
          <XAxis
            dataKey="date"
            tick={{ fill: T.textMut, fontSize: 10 }}
            axisLine={false}
            tickLine={false}
            minTickGap={28}
          />
          <YAxis
            tick={{ fill: T.textMut, fontSize: 10 }}
            tickFormatter={(v) => fmtCompact(v)}
            axisLine={false}
            tickLine={false}
            width={48}
          />
          <RTooltip content={<CustomTip />} cursor={{ stroke: T.borderHi, strokeDasharray: "4 4" }} />
          <Area
            type="monotone"
            dataKey="value"
            stroke={T.primary}
            strokeWidth={2.5}
            fill="url(#dashTrendGrad)"
            dot={false}
            activeDot={{ r: 5, fill: T.primary, stroke: T.bgDeep, strokeWidth: 2 }}
            isAnimationActive
            animationDuration={750}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

// ─── Live Composition Donut ───────────────────────────────────────────────────
function LiveDonut({ items = [] }) {
  if (!items || items.length === 0) {
    return (
      <div className="h-[120px] flex items-center justify-center text-xs text-text-mut">
        No categorical distribution available.
      </div>
    );
  }
  const top = items.slice(0, 4);
  const total = top.reduce((s, d) => s + (Number(d.value) || 0), 0) || 1;
  const R = 44, cx = 55, cy = 55, stroke = 16;
  const circ = 2 * Math.PI * R;
  let offset = 0;

  return (
    <div className="flex items-center gap-5">
      <div className="relative flex-shrink-0">
        <svg width="110" height="110" viewBox="0 0 110 110">
          <circle cx={cx} cy={cy} r={R} fill="none" stroke={T.border} strokeWidth={stroke} />
          {top.map((c, i) => {
            const pct = (Number(c.value) || 0) / total;
            const dash = pct * circ;
            const gap = circ - dash;
            const seg = (
              <circle
                key={i}
                cx={cx}
                cy={cy}
                r={R}
                fill="none"
                stroke={CAT8[i % CAT8.length]}
                strokeWidth={stroke}
                strokeDasharray={`${dash} ${gap}`}
                strokeDashoffset={-offset}
                transform={`rotate(-90 ${cx} ${cy})`}
              />
            );
            offset += dash;
            return seg;
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <p className="text-xs font-black leading-none text-text-pri">{fmtCompact(total, true)}</p>
          <p className="text-[9px] font-semibold uppercase tracking-wide mt-0.5 text-text-mut">Total</p>
        </div>
      </div>
      <div className="space-y-2 flex-1 min-w-0">
        {top.map((c, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: CAT8[i % CAT8.length] }} />
            <span className="text-xs flex-1 truncate text-text-sec">{truncate(c.name, 16)}</span>
            <span className="text-[10px] font-bold text-text-pri">{fmtCompact(c.value, true)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── KPI Card ─────────────────────────────────────────────────────────────────
function KPICard({ label, valueText, badge, spark = [], accent = T.primary, hint }) {
  const Icon = pickIcon(label);
  const hasSpark = spark && spark.length >= 2;

  return (
    <div
      className="relative rounded-2xl overflow-hidden group cursor-default bg-surface border-[0.5px] border-border hover:-translate-y-0.5 transition-all duration-300 shadow-[0_4px_24px_rgba(0,0,0,0.25)]"
      style={{
        backgroundImage: `radial-gradient(120% 90% at 0% 0%, ${alpha(accent, 14)}, transparent 55%)`,
      }}
    >
      {/* top accent line */}
      <div
        className="absolute inset-x-0 top-0 h-px"
        style={{ background: `linear-gradient(90deg, ${alpha(accent, 70)}, transparent 70%)` }}
      />

      <div className="p-5 flex flex-col min-h-[158px]">
        <div className="flex items-start justify-between mb-4">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{
              background: alpha(accent, 14),
              border: `0.5px solid ${alpha(accent, 35)}`,
              color: accent,
            }}
          >
            <Icon size={17} strokeWidth={2} />
          </div>

          {badge && (
            <span
              className="flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-1 rounded-full"
              style={{ background: alpha(accent, 12), color: accent }}
            >
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: accent }} />
              {badge}
            </span>
          )}
        </div>

        <p className="text-[10px] font-bold tracking-widest uppercase mb-1 text-text-mut truncate">
          {label}
        </p>
        <p className="text-[28px] font-black leading-none text-text-pri tabular-nums tracking-tight">
          {valueText}
        </p>

        <div className="mt-auto pt-4">
          {hasSpark ? (
            <Sparkline data={spark} color={accent} height={44} />
          ) : (
            <div className="flex items-end gap-2 h-[44px] pb-1">
              <div className="flex-1 border-t border-dashed border-border mb-1.5" />
              <span className="text-[10px] text-text-mut">{hint || "Snapshot value"}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Main Dashboard ───────────────────────────────────────────────────────────
export default function DashboardPage() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [datasets, setDatasets] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => setUser(currentUser));
    return () => unsub();
  }, []);

  const loadAnalyticsForId = useCallback(async (id, { forceRefresh = false } = {}) => {
    if (!id) {
      setAnalytics(null);
      return;
    }
    const cacheKey = `retailiq_analytics_${id}`;
    if (!forceRefresh) {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        try {
          setAnalytics(JSON.parse(cached));
          return;
        } catch {
          sessionStorage.removeItem(cacheKey);
        }
      }
    }

    const token = localStorage.getItem("jwt");
    const res = await fetch(`${API}/api/analytics/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      localStorage.clear();
      navigate("/login");
      return;
    }
    if (!res.ok) return;
    const data = await res.json();
    setAnalytics(data);
    sessionStorage.setItem(cacheKey, JSON.stringify(data));
  }, [navigate]);

  const loadDashboard = useCallback(async ({ forceRefresh = false } = {}) => {
    if (forceRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const token = localStorage.getItem("jwt");
      if (!token || token === "undefined") {
        setLoading(false);
        setRefreshing(false);
        return;
      }
      const res = await fetch(`${API}/api/datasets`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        localStorage.clear();
        navigate("/login");
        return;
      }
      const data = await res.json();
      const list = data.datasets || [];
      setDatasets(list);

      if (list.length > 0) {
        const target =
          (selectedId && list.find((d) => String(d._id) === String(selectedId))) ||
          list.find((d) => d.status === "cleaned") ||
          list[0];
        setSelectedId(String(target._id));
        await loadAnalyticsForId(String(target._id), { forceRefresh });
      }
    } catch (err) {
      console.error("Dashboard load failed:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [navigate, selectedId, loadAnalyticsForId]);

  useEffect(() => {
    loadDashboard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Derive live visualization slices from backend analytics payload
  const liveKpis = analytics?.kpis || [];
  const lineSpec = (analytics?.lineCharts || analytics?.multiTimeSeries || [])[0];
  const trendPoints = lineSpec?.data || [];
  const trendSeriesKey = lineSpec?.meta?.multiSeries
    ? lineSpec?.meta?.series?.[0]?.key || "value"
    : "value";

  // Build a distinct sparkline per KPI. Generic words like "total"/"average" are
  // ignored so "Total Records" never matches the "Total Revenue" series.
  const lineSeriesMeta = lineSpec?.meta?.series || [];
  const GENERIC = /^(total|average|avg|mean|sum|count|number|of|the)$/;
  const keyWords = (s = "") =>
    s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && !GENERIC.test(w));

  const getSparkForKpi = (kpiLabel = "") => {
    const kpiWords = keyWords(kpiLabel);
    const matched = lineSeriesMeta.find((s) => {
      const sw = keyWords(s.label || s.key);
      return sw.some((w) => kpiWords.includes(w));
    });
    if (!matched?.key) return [];
    const vals = trendPoints.slice(-12).map((p) => Number(p[matched.key] ?? 0));
    // drop a partial final period so the line doesn't nosedive at the end
    if (vals.length >= 3 && vals[vals.length - 1] < vals[vals.length - 2] * 0.7) {
      return vals.slice(0, -1);
    }
    return vals;
  };

  const pieSpec = (analytics?.pieCharts || analytics?.compositionCharts || [])[0];
  const barSpec = (analytics?.barCharts || analytics?.crossCharts || [])[0];
  const topGroups = (barSpec?.data || barSpec?.items || []).slice(0, 5);
  const maxGroupVal = topGroups.length > 0 ? Math.max(...topGroups.map((g) => Number(g.value) || 0)) || 1 : 1;

  const topInsight = (analytics?.insights || [])[0];
  const totalRowsAll = datasets.reduce((sum, d) => sum + (d.rows || 0), 0);
  const cleanedCount = datasets.filter((d) => d.status === "cleaned").length;

  const filteredDatasets = datasets.filter((d) =>
    d.filename.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  const handleExport = () => {
    const escape = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const rows = [
      ["RetailIQ Live Dashboard Report", `Dataset: ${analytics?.filename || "Workspace"}`, `Generated: ${new Date().toLocaleString()}`],
      [],
      ["KPI Summary"],
      ["Metric", "Value"],
      ...liveKpis.map((k) => [k.label, fmtCompact(k.value, k.format === "currency")]),
      [],
      ["Top Groups"],
      ["Name", "Value"],
      ...topGroups.map((g) => [g.name, g.value]),
      [],
      ["Workspace Datasets"],
      ["Filename", "Rows", "Columns", "Status"],
      ...datasets.map((d) => [d.filename, d.rows, d.cols, d.status]),
    ];
    const csvContent = rows.map((r) => r.map(escape).join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `retailiq-dashboard-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex h-screen overflow-hidden bg-bg text-text-pri">
      <style>{`
        @keyframes pulseDot{0%,100%{box-shadow:0 0 0 0 ${alpha(T.primary, 50)}}50%{box-shadow:0 0 0 5px ${alpha(T.primary, 0)}}}
        ::-webkit-scrollbar{width:4px;height:4px}
        ::-webkit-scrollbar-track{background:transparent}
        ::-webkit-scrollbar-thumb{background:${T.border};border-radius:4px}
      `}</style>

      <Sidebar />

      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-30 h-[76px] py-0 px-6 bg-bg-deep backdrop-blur-md border-b border-border flex items-center justify-between gap-4 flex-shrink-0">
          <div>
            <h1 className="font-black tracking-tight text-[17px] text-text-pri">Dashboard</h1>
            <p className="text-xs mt-0.5 text-text-mut">
              Welcome back, {user?.displayName?.split(" ")[0] || "User"} —{" "}
              {datasets.length > 0
                ? `${datasets.length} dataset(s) · ${totalRowsAll.toLocaleString()} total rows`
                : "upload a dataset to see live metrics"}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative hidden md:flex items-center">
              <Search size={13} className="absolute left-3 pointer-events-none text-text-mut" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search datasets…"
                className="text-xs pl-9 pr-4 py-2 rounded-xl focus:outline-none transition-all bg-surface border-[0.5px] border-border text-text-pri w-[170px] focus:border-primary/50"
              />
            </div>

            {datasets.length > 0 && (
              <div className="relative">
                <select
                  value={selectedId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedId(id);
                    loadAnalyticsForId(id);
                  }}
                  className="appearance-none text-xs pl-3 pr-8 py-2 rounded-xl cursor-pointer focus:outline-none min-w-[160px] max-w-[210px] bg-surface border border-border text-text-pri"
                >
                  {datasets.map((d) => (
                    <option key={d._id} value={String(d._id)}>
                      {d.filename} {d.status === "cleaned" ? "✓" : ""}
                    </option>
                  ))}
                </select>
                <ChevronDown size={11} className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-text-mut" />
              </div>
            )}

            <button
              type="button"
              className="relative w-9 h-9 rounded-xl flex items-center justify-center bg-surface border-[0.5px] border-border text-text-sec hover:text-text-pri"
            >
              <Bell size={15} strokeWidth={2} />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-primary" style={{ animation: "pulseDot 2s ease-in-out infinite" }} />
            </button>

            <div className="w-8 h-8 rounded-xl flex items-center justify-center text-sm font-black bg-gradient-to-br from-primary to-deep text-bg">
              {user?.displayName?.charAt(0).toUpperCase() || "U"}
            </div>
          </div>
        </header>

        {/* Scrollable Body */}
        <main className="flex-1 overflow-y-auto px-6 py-6 space-y-5">
          {/* Action strip */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs text-text-sec">
              <Calendar size={13} />
              <span>
                {analytics
                  ? `${analytics.filename} · ${analytics.rowCount?.toLocaleString()} rows · ${analytics.dataSource === "cleaned" ? "✓ cleaned" : "⚠ raw"}`
                  : "No active dataset loaded"}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExport}
                disabled={datasets.length === 0}
                className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl text-text-sec bg-surface border-[0.5px] border-border hover:border-border-hi hover:text-text-pri disabled:opacity-40"
              >
                <Download size={12} /> Export
              </button>
              <button
                type="button"
                onClick={() => loadDashboard({ forceRefresh: true })}
                className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl text-text-sec bg-surface border-[0.5px] border-border hover:border-border-hi hover:text-text-pri"
              >
                <RefreshCw size={12} className={refreshing ? "animate-spin" : ""} /> Refresh
              </button>
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="h-[158px] rounded-2xl bg-surface animate-pulse border border-border" />
              ))}
            </div>
          ) : datasets.length === 0 ? (
            <div className="bg-surface border border-border rounded-2xl p-12 flex flex-col items-center justify-center text-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center">
                <FileSpreadsheet size={24} className="text-primary" />
              </div>
              <div>
                <p className="font-bold text-base text-text-pri">No datasets in your workspace yet</p>
                <p className="text-xs text-text-sec mt-1 max-w-sm">
                  Upload a CSV or Excel file to populate your live dashboard KPIs, charts, and ML forecasts.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate("/upload")}
                className="inline-flex items-center gap-2 bg-primary hover:bg-primary-hi text-bg font-black text-xs px-5 py-2.5 rounded-xl"
              >
                <Upload size={14} /> Upload Dataset
              </button>
            </div>
          ) : (
            <>
              {/* Live KPI Grid */}
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
                {(liveKpis.length > 0 ? liveKpis.slice(0, 4) : [
                  { label: "Total Datasets", value: datasets.length, format: "number" },
                  { label: "Cleaned Ready", value: cleanedCount, format: "number" },
                  { label: "Total Rows", value: totalRowsAll, format: "number" },
                  { label: "Active Columns", value: datasets[0]?.cols || 0, format: "number" },
                ]).map((k, i) => (
                  <KPICard
                    key={i}
                    label={k.label}
                    valueText={fmtCompact(k.value, k.format === "currency")}
                    badge={analytics?.dataSource === "cleaned" ? "Cleaned" : "Live"}
                    accent={CAT8[i % CAT8.length]}
                    spark={getSparkForKpi(k.label)}
                  />
                ))}
              </div>

              {/* Trend + Composition Donut */}
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                <div className="xl:col-span-2 rounded-2xl p-5 bg-surface border-[0.5px] border-border">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <p className="text-sm font-bold text-text-pri">
                        {lineSpec?.title || "Metric Trend Over Time"}
                      </p>
                      <p className="text-xs mt-0.5 text-text-sec">
                        {analytics?.filename} · {trendPoints.length} periods
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(`/analytics?datasetId=${selectedId}`)}
                      className="text-xs font-bold text-primary hover:text-primary-hi flex items-center gap-1"
                    >
                      Full Analytics <ChevronRight size={12} />
                    </button>
                  </div>
                  <LiveTrendChart
                    points={trendPoints}
                    valueKey={trendSeriesKey}
                    seriesLabel={lineSpec?.meta?.series?.[0]?.label || lineSpec?.title || "Value"}
                  />
                </div>

                <div className="rounded-2xl p-5 bg-surface border-[0.5px] border-border">
                  <p className="text-sm font-bold text-text-pri mb-4">
                    {pieSpec?.title || "Top Distribution"}
                  </p>
                  <LiveDonut items={pieSpec?.data || []} />
                </div>
              </div>

              {/* Live AI Insight Banner */}
              <div className="rounded-2xl p-5 relative overflow-hidden bg-gradient-to-br from-bg-deep to-surface-mid border-[0.5px] border-primary/25">
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 bg-primary/10 border-[0.5px] border-primary/30">
                    <Sparkles size={18} className="text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <p className="text-sm font-bold text-text-pri">
                        {topInsight?.title || "Live Dataset Summary"}
                      </p>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/15 text-primary">
                        MongoDB Live
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-text-sec">
                      {topInsight?.body ||
                        topInsight?.description ||
                        `${analytics?.filename || datasets[0]?.filename} is loaded with ${(analytics?.rowCount || datasets[0]?.rows || 0).toLocaleString()} records. Open Analytics or Forecasting to explore deeper trends.`}
                    </p>
                    <div className="flex items-center gap-3 mt-3">
                      <button
                        type="button"
                        onClick={() => navigate(`/analytics?datasetId=${selectedId}`)}
                        className="flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg bg-primary hover:bg-primary-hi text-bg"
                      >
                        <BarChart3 size={12} /> Open Analytics
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate("/insights")}
                        className="text-xs font-semibold text-text-sec hover:text-text-pri"
                      >
                        View all AI insights →
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Top Groups + Real Workspace Datasets */}
              <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
                <div className="xl:col-span-2 rounded-2xl p-5 bg-surface border-[0.5px] border-border">
                  <div className="flex items-center justify-between mb-4">
                    <p className="text-sm font-bold text-text-pri">
                      {barSpec?.title || "Top Performers"}
                    </p>
                  </div>
                  {topGroups.length === 0 ? (
                    <p className="text-xs text-text-mut py-6 text-center">No ranking data available yet.</p>
                  ) : (
                    <div className="space-y-3.5">
                      {topGroups.map((g, i) => (
                        <div key={i} className="flex items-center gap-3">
                          <p className="text-xs w-28 truncate text-text-sec">{g.name}</p>
                          <div className="flex-1 h-1.5 rounded-full overflow-hidden bg-border">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-primary to-deep"
                              style={{ width: `${Math.max(4, ((Number(g.value) || 0) / maxGroupVal) * 100)}%` }}
                            />
                          </div>
                          <p className="text-xs font-bold w-16 text-right text-text-pri">
                            {fmtCompact(g.value, true)}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="xl:col-span-3 rounded-2xl p-5 bg-surface border-[0.5px] border-border">
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-sm font-bold text-text-pri">Your Datasets</p>
                    <button
                      type="button"
                      onClick={() => navigate("/upload")}
                      className="flex items-center gap-1 text-xs font-bold text-primary hover:text-primary-hi"
                    >
                      Manage All <ChevronRight size={12} />
                    </button>
                  </div>
                  <div className="divide-y divide-border/40">
                    {filteredDatasets.slice(0, 5).map((d) => (
                      <div key={d._id} className="flex items-center justify-between gap-3 py-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${
                            d.status === "cleaned" ? "bg-success/10 text-success" : "bg-warn/10 text-warn"
                          }`}>
                            {d.status === "cleaned" ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-text-pri truncate">{d.filename}</p>
                            <p className="text-[11px] text-text-sec">
                              {d.rows?.toLocaleString()} rows · {d.cols} cols
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            navigate(
                              d.status === "cleaned"
                                ? `/analytics?datasetId=${d._id}`
                                : `/cleaning?datasetId=${d._id}&autoClean=1`
                            )
                          }
                          className="text-[11px] font-bold px-3 py-1.5 rounded-lg bg-bg border border-border hover:border-primary/40 text-text-pri transition-colors flex-shrink-0"
                        >
                          {d.status === "cleaned" ? "Analytics →" : "Clean →"}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Quick Actions */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pb-4">
            {[
              { icon: Upload,     label: "Upload New Data", desc: "Import CSV / Excel",       iconClass: "text-primary", bgClass: "bg-primary/10", to: "upload" },
              { icon: Wand2,      label: "Clean Dataset",   desc: "Fix issues automatically", iconClass: "text-success", bgClass: "bg-success/10", to: "cleaning" },
              { icon: TrendingUp, label: "Run Forecast",    desc: "ML sales prediction",      iconClass: "text-deep",    bgClass: "bg-deep/20",    to: selectedId ? `forecasting/${selectedId}` : "forecasting" },
              { icon: Sparkles,   label: "Get AI Insights", desc: "Plain-English analysis",   iconClass: "text-primary", bgClass: "bg-primary/10", to: "insights" },
            ].map((a) => (
              <button
                key={a.label}
                type="button"
                onClick={() => navigate(`/${a.to}`)}
                className="flex items-center gap-3 p-4 rounded-2xl text-left bg-surface border-[0.5px] border-border hover:border-border-hi hover:bg-surface-mid transition-all"
              >
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${a.bgClass}`}>
                  <a.icon size={15} className={a.iconClass} strokeWidth={2} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold truncate text-text-pri">{a.label}</p>
                  <p className="text-[10px] mt-0.5 truncate text-text-mut">{a.desc}</p>
                </div>
                <ArrowUpRight size={12} className="text-text-mut flex-shrink-0" />
              </button>
            ))}
          </div>
        </main>
      </div>
    </div>
  );
}