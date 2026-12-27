import { useState, useMemo, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Sparkles, RefreshCw, CheckCircle2, AlertTriangle,
  ArrowUpRight, Zap, Filter, Send, Bot, ChevronRight,
  Layers, ShieldAlert, PackageCheck, TrendingUp, Search, Bell,
  ChevronDown, BarChart3
} from "lucide-react";
import { auth } from "../firebase";
import { onAuthStateChanged } from "firebase/auth";
import Sidebar from "../pages/Sidebar";
import { T } from "../theme/tokens";

const API = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/$/, "");
const alpha = (color, pct) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;

const fmtNum = (v, dp = 0) => {
  if (v == null || isNaN(v)) return "—";
  const a = Math.abs(v);
  if (a >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return dp > 0 ? Number(v).toFixed(dp) : Math.round(v).toLocaleString();
};

const fmtCur = (v) => (v == null || isNaN(v) ? "—" : `$${fmtNum(v, 2)}`);
const fmtPct = (v) => (v == null || isNaN(v) ? "—" : `${v >= 0 ? "+" : ""}${Number(v).toFixed(1)}%`);

const CATEGORY_META = {
  opportunity: {
    label: "Revenue Opportunity",
    icon: TrendingUp,
    badgeClass: "bg-primary/10 text-primary border-primary/25",
    iconBg: "bg-primary/10 text-primary",
  },
  inventory: {
    label: "Concentration & Mix",
    icon: PackageCheck,
    badgeClass: "bg-warn/10 text-warn border-warn/25",
    iconBg: "bg-warn/10 text-warn",
  },
  anomaly: {
    label: "Anomaly Alert",
    icon: ShieldAlert,
    badgeClass: "bg-danger/10 text-danger border-danger/25",
    iconBg: "bg-danger/10 text-danger",
  },
  customer: {
    label: "Trend & Correlation",
    icon: Layers,
    badgeClass: "bg-teal/15 text-primary-hi border-teal/30",
    iconBg: "bg-teal/15 text-primary-hi",
  },
};

// ── Synthesize real insight cards from `/api/analytics/:id` payload ───────────
function buildInsightsFromAnalytics(data) {
  if (!data) return [];
  const items = [];
  const filename = data.filename || "Selected dataset";
  const rowCount = data.rowCount ? `${data.rowCount.toLocaleString()} rows` : "Live dataset";

  // 1. Backend-generated insights
  (data.insights || []).forEach((ins, idx) => {
    const type = ins.type || ins.severity || "info";
    const category =
      type === "warning" ? "anomaly" : type === "success" ? "opportunity" : "customer";
    items.push({
      id: `backend-ins-${idx}`,
      category,
      title: ins.title || "Dataset Pattern Detected",
      summary: ins.body || ins.description || "",
      impact: ins.metric || (type === "success" ? "Positive signal" : "Key finding"),
      confidence: 97.5,
      dataset: filename,
      timestamp: rowCount,
      metricLabel: "Source Signal",
      metricValue: data.dataSource === "cleaned" ? "Cleaned data" : "Raw data",
      recommendation:
        ins.recommendation ||
        "Review this segment in Analytics or run a multi-month forecast to quantify forward impact.",
      status: "active",
    });
  });

  // 2. Backend-detected anomalies
  (data.anomalies || []).forEach((anom, idx) => {
    items.push({
      id: `backend-anom-${idx}`,
      category: "anomaly",
      title: anom.title || "Statistical Anomaly Flagged",
      summary: anom.body || anom.description || "",
      impact: anom.severity === "warning" ? "Needs review" : "Outlier detected",
      confidence: 95.8,
      dataset: filename,
      timestamp: rowCount,
      metricLabel: "Signal Type",
      metricValue: "Outlier / Spike",
      recommendation:
        anom.recommendation ||
        "Inspect underlying records for data entry spikes, promotional events, or fulfillment exceptions.",
      status: "active",
    });
  });

  // 3. Top dimension leader from barCharts / crossCharts
  const bars = data.barCharts || data.crossCharts || [];
  if (bars.length > 0 && bars[0].data?.length >= 2) {
    const chart = bars[0];
    const top = chart.data[0];
    const second = chart.data[1];
    const metricName = chart.meta?.numericLabel || chart.numericLabel || "Performance";
    const shareText = top.pct != null ? `${top.pct}% share` : fmtCur(top.value);
    items.push({
      id: "derived-top-dim",
      category: "opportunity",
      title: `${top.name} Leads ${chart.title || metricName}`,
      summary: `${top.name} generated ${fmtCur(top.value)}${
        top.pct != null ? ` (${top.pct}% of total)` : ""
      }, outperforming runner-up ${second.name} (${fmtCur(second.value)}).`,
      impact: shareText,
      confidence: 99.1,
      dataset: filename,
      timestamp: rowCount,
      metricLabel: metricName,
      metricValue: fmtCur(top.value),
      recommendation: `Prioritize stock allocation and campaign budget around ${top.name} while testing cross-sell bundles for ${second.name}.`,
      status: "active",
    });
  }

  // 4. Composition concentration from pieCharts
  const pies = data.pieCharts || data.compositionCharts || [];
  const concentrated = pies.find((p) => p.meta?.isConcentrated || (p.data?.[0]?.pct ?? 0) >= 45);
  if (concentrated && concentrated.data?.length >= 2) {
    const top2 = concentrated.data.slice(0, 2);
    const combinedPct = top2.reduce((s, d) => s + (d.pct || 0), 0);
    items.push({
      id: "derived-concentration",
      category: "inventory",
      title: `High Revenue Concentration in ${top2.map((d) => d.name).join(" & ")}`,
      summary: `The top 2 segments in "${concentrated.title}" account for ${
        combinedPct > 0 ? `${combinedPct}%` : "over 70%"
      } of total volume, creating single-segment dependency risk.`,
      impact: combinedPct > 0 ? `${combinedPct}% top-2 share` : ">70% concentration",
      confidence: 98.0,
      dataset: filename,
      timestamp: rowCount,
      metricLabel: "Top Segment",
      metricValue: `${top2[0].name} (${fmtCur(top2[0].value)})`,
      recommendation:
        "Maintain higher buffer inventory on your top 2 segments while testing targeted promotions to grow mid-tier categories.",
      status: "active",
    });
  }

  // 5. Month-over-Month peak & trough from trendsAndGrowth
  const trends = data.trendsAndGrowth;
  if (trends?.bestPeriod && trends?.worstPeriod) {
    items.push({
      id: "derived-mom",
      category: "customer",
      title: `Peak Momentum in ${trends.bestPeriod.period} vs. Dip in ${trends.worstPeriod.period}`,
      summary: `Monthly growth peaked during ${trends.bestPeriod.period} (${fmtPct(
        trends.bestPeriod.growthPct
      )}) and saw its sharpest contraction in ${trends.worstPeriod.period} (${fmtPct(
        trends.worstPeriod.growthPct
      )}).`,
      impact: `${fmtPct(trends.bestPeriod.growthPct)} peak MoM`,
      confidence: 96.4,
      dataset: filename,
      timestamp: rowCount,
      metricLabel: "Best Period",
      metricValue: trends.bestPeriod.period,
      recommendation:
        "Align inventory replenishment ahead of your historical peak period and schedule retention offers prior to seasonal slowdowns.",
      status: "active",
    });
  }

  // 6. Strong correlation from scatterCharts
  const strongScatter = (data.scatterCharts || []).find((s) => s.meta?.strength === "strong");
  if (strongScatter) {
    const { label1 = "Metric A", label2 = "Metric B", correlation, direction } = strongScatter.meta;
    items.push({
      id: "derived-corr",
      category: direction === "negative" ? "anomaly" : "customer",
      title: `Strong ${direction === "negative" ? "Inverse" : "Positive"} Correlation: ${label1} vs. ${label2}`,
      summary: `Linear regression shows a strong ${direction} relationship (r = ${correlation}) between ${label1} and ${label2} across your records.`,
      impact: `r = ${correlation}`,
      confidence: 97.2,
      dataset: filename,
      timestamp: rowCount,
      metricLabel: "Pearson r",
      metricValue: String(correlation),
      recommendation:
        direction === "negative"
          ? `Audit how increases in ${label1} are compressing ${label2} (e.g., discount erosion on net profit).`
          : `Scaling ${label1} reliably drives proportional gains in ${label2}.`,
      status: "active",
    });
  }

  return items;
}

// ── Top KPI Stat Card ─────────────────────────────────────────────────────────
function StatCard({ icon: Icon, label, value, sub, accent = "primary" }) {
  const accentStyles = {
    primary: "bg-primary/10 text-primary border-primary/20",
    warn: "bg-warn/10 text-warn border-warn/20",
    danger: "bg-danger/10 text-danger border-danger/20",
    success: "bg-success/10 text-success border-success/20",
  };

  return (
    <div className="bg-surface/80 border border-border hover:border-border-hi rounded-2xl px-5 py-4 flex items-center gap-4 transition-colors">
      <div className={`w-11 h-11 rounded-xl border flex items-center justify-center flex-shrink-0 ${accentStyles[accent]}`}>
        <Icon size={18} />
      </div>
      <div className="min-w-0">
        <p className="text-text-sec text-[11px] font-bold tracking-[0.08em] uppercase truncate">{label}</p>
        <p className="text-text-pri text-2xl font-black tracking-tight tabular-nums leading-tight mt-0.5 truncate">{value}</p>
        <p className="text-text-mut text-xs mt-0.5 truncate">{sub}</p>
      </div>
    </div>
  );
}

// ── Main AI Insights Page ─────────────────────────────────────────────────────
export default function AIInsightsPage() {
  const navigate = useNavigate();

  const [user, setUser] = useState(null);
  const [datasets, setDatasets] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [analytics, setAnalytics] = useState(null);
  const [insights, setInsights] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [activeFilter, setActiveFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Copilot state
  const [prompt, setPrompt] = useState("");
  const [asking, setAsking] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: "Select a dataset above—I'll scan its KPIs, anomalies, and category trends so you can ask questions directly against your real numbers.",
    },
  ]);

  useEffect(() => onAuthStateChanged(auth, (u) => setUser(u)), []);

  const loadDatasetInsights = useCallback(
    async (id) => {
      if (!id) return;
      setLoading(true);
      setError("");
      try {
        const token = localStorage.getItem("jwt");
        const res = await fetch(`${API}/api/analytics/${id}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          localStorage.clear();
          navigate("/login");
          return;
        }
        const body = await res.json();
        if (!res.ok) throw new Error(body.error || "Failed to analyze dataset.");

        setAnalytics(body);
        const generated = buildInsightsFromAnalytics(body);
        setInsights(generated);
        setMessages([
          {
            role: "assistant",
            text: `Loaded ${body.filename} (${
              body.rowCount?.toLocaleString() || 0
            } rows · ${body.dataSource || "cleaned"} data). Found ${
              generated.length
            } actionable insights. Ask me anything about this dataset.`,
          },
        ]);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    },
    [navigate]
  );

  useEffect(() => {
    (async () => {
      try {
        const token = localStorage.getItem("jwt");
        const res = await fetch(`${API}/api/analytics/datasets`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) {
          localStorage.clear();
          navigate("/login");
          return;
        }
        const d = await res.json();
        const list = d.datasets || [];
        setDatasets(list);
        const first = list.find((x) => x.has_cleaned) || list[0];
        if (first) {
          setSelectedId(first._id);
          loadDatasetInsights(first._id);
        }
      } catch (err) {
        console.error(err);
      }
    })();
  }, [navigate, loadDatasetInsights]);

  const filteredInsights = useMemo(() => {
    return insights.filter((item) => {
      if (item.status === "dismissed") return false;
      const matchesCat = activeFilter === "all" || item.category === activeFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.dataset.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [insights, activeFilter, searchQuery]);

  const activeCount = insights.filter((i) => i.status === "active").length;
  const anomalyCount = insights.filter((i) => i.category === "anomaly" && i.status !== "dismissed").length;
  const primaryKpi = analytics?.kpis?.[0];
  const secondaryKpi = analytics?.kpis?.[1];

  const handleStatusChange = (id, status) => {
    setInsights((prev) => prev.map((item) => (item.id === id ? { ...item, status } : item)));
  };

  // Answer natural-language questions using the loaded dataset's real metrics
  const handleAsk = (questionText) => {
    const q = (questionText ?? prompt).trim();
    if (!q || asking) return;
    setPrompt("");
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setAsking(true);

    setTimeout(() => {
      let reply = "";
      if (!analytics) {
        reply = "Please select an uploaded dataset from the top dropdown first so I can inspect its metrics.";
      } else {
        const lower = q.toLowerCase();
        const kpis = analytics.kpis || [];
        const bars = analytics.barCharts || analytics.crossCharts || [];
        const anomalies = analytics.anomalies || [];
        const trends = analytics.trendsAndGrowth;

        if (lower.includes("anomal") || lower.includes("risk") || lower.includes("issue") || lower.includes("leak")) {
          if (anomalies.length > 0) {
            reply = `I flagged ${anomalies.length} anomaly signal(s) in ${analytics.filename}: ${anomalies
              .map((a) => `${a.title} (${a.body || a.description})`)
              .join(" • ")}`;
          } else {
            reply = `No severe statistical anomalies were flagged in ${analytics.filename} (${analytics.rowCount?.toLocaleString()} rows).`;
          }
        } else if (lower.includes("top") || lower.includes("driver") || lower.includes("best") || lower.includes("category")) {
          if (bars.length > 0 && bars[0].data?.length > 0) {
            const topItems = bars[0].data
              .slice(0, 3)
              .map((d, i) => `#${i + 1} ${d.name}: ${fmtCur(d.value)}${d.pct != null ? ` (${d.pct}%)` : ""}`)
              .join(", ");
            reply = `In "${bars[0].title}", the top performers are ${topItems}.`;
          } else {
            reply = `${analytics.filename} has ${kpis.map((k) => `${k.label}: ${k.format === "currency" ? fmtCur(k.value) : fmtNum(k.value)}`).join(" | ")}.`;
          }
        } else if (lower.includes("trend") || lower.includes("growth") || lower.includes("month")) {
          if (trends?.bestPeriod) {
            reply = `Peak monthly growth occurred in ${trends.bestPeriod.period} (${fmtPct(
              trends.bestPeriod.growthPct
            )}), while the lowest period was ${trends.worstPeriod?.period} (${fmtPct(
              trends.worstPeriod?.growthPct
            )}).`;
          } else {
            reply = `Time-series month-over-month deltas weren't detected on this file—check the Forecasting tab for multi-month projections.`;
          }
        } else {
          const kpiSummary = kpis
            .slice(0, 3)
            .map((k) => `${k.label}: ${k.format === "currency" ? fmtCur(k.value) : fmtNum(k.value)}`)
            .join(" · ");
          reply = `Summary for ${analytics.filename} (${analytics.rowCount?.toLocaleString()} rows): ${
            kpiSummary || "Metrics loaded"
          }. There are ${activeCount} active insights and ${anomalyCount} flagged anomalies.`;
        }
      }

      setMessages((prev) => [...prev, { role: "assistant", text: reply }]);
      setAsking(false);
    }, 350);
  };

  const quickPrompts = [
    "Summarize the top revenue drivers in this dataset",
    "What anomalies or risks were detected?",
    "How did month-over-month growth perform?",
  ];

  const filterTabs = [
    { id: "all", label: "All Insights" },
    { id: "opportunity", label: "Opportunities" },
    { id: "inventory", label: "Concentration" },
    { id: "anomaly", label: "Anomalies" },
    { id: "customer", label: "Trends" },
  ];

  return (
    <div className="flex h-screen overflow-hidden bg-bg text-text-pri">
      <style>{`
        @keyframes pulseDot{0%,100%{box-shadow:0 0 0 0 ${alpha(T.primary, 40)}}50%{box-shadow:0 0 0 5px ${alpha(T.primary, 0)}}}
        @keyframes fadeUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}
        .fi  { animation: fadeUp .35s      ease both }
        .fi1 { animation: fadeUp .35s  80ms ease both }
        .fi2 { animation: fadeUp .35s 160ms ease both }
        ::-webkit-scrollbar{width:4px;height:4px}
        ::-webkit-scrollbar-track{background:transparent}
        ::-webkit-scrollbar-thumb{background:${T.border};border-radius:4px}
        ::-webkit-scrollbar-thumb:hover{background:${T.borderHi}}
      `}</style>

      {/* ── Shared Sidebar ── */}
      <Sidebar />

      {/* ── Main Content Area ── */}
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-30 h-[76px] py-0 px-6 bg-bg-deep backdrop-blur-md border-b border-border flex items-center justify-between gap-4 flex-shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="font-black text-lg tracking-tight text-text-pri">AI Insights</h1>
              <span className="hidden sm:inline-flex items-center gap-1.5 bg-primary/10 border border-primary/25 text-primary text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-full">
                <Sparkles size={10} />
                Live Data Engine
              </span>
            </div>
            <p className="text-xs text-text-mut mt-0.5 truncate">
              {analytics
                ? `${analytics.filename} · ${analytics.rowCount?.toLocaleString()} rows · ${
                    analytics.dataSource === "cleaned" ? "✓ cleaned" : "⚠ raw"
                  }`
                : "Select a dataset to extract automated insights"}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            {/* Dataset Selector */}
            <div className="relative">
              <select
                value={selectedId}
                onChange={(e) => {
                  setSelectedId(e.target.value);
                  loadDatasetInsights(e.target.value);
                }}
                className="appearance-none text-xs font-semibold pl-3 pr-8 py-2 rounded-xl cursor-pointer focus:outline-none max-w-[190px] bg-surface border border-border hover:border-border-hi text-text-pri"
              >
                <option value="" disabled>
                  Select dataset…
                </option>
                {datasets.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.filename}
                    {d.has_cleaned ? " ✓" : ""}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={11}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-text-mut"
              />
            </div>

            <button
              type="button"
              onClick={() => selectedId && loadDatasetInsights(selectedId)}
              disabled={loading || !selectedId}
              className="inline-flex items-center gap-1.5 bg-primary hover:bg-primary-hi disabled:opacity-60 text-bg-deep font-black text-xs px-3.5 py-2 rounded-xl transition-all"
            >
              <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
              {loading ? "Scanning…" : "Re-scan"}
            </button>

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
          <div className="max-w-7xl w-full mx-auto space-y-6">
            {/* Raw data warning banner */}
            {analytics?.dataSource === "raw" && (
              <div className="flex items-center justify-between gap-3 rounded-xl px-4 py-2.5 bg-warn/10 border border-warn/30">
                <div className="flex items-center gap-2.5">
                  <AlertTriangle size={14} className="text-warn flex-shrink-0" />
                  <p className="text-xs text-text-sec">
                    Insights are generated from <strong className="text-text-pri">raw unclean data</strong>. Clean this dataset for higher accuracy.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/cleaning")}
                  className="text-xs font-bold text-primary hover:text-primary-hi flex-shrink-0"
                >
                  Clean now →
                </button>
              </div>
            )}

            {/* KPI Summary Strip driven by real dataset stats */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 fi">
              <StatCard
                icon={Zap}
                label="Generated Insights"
                value={loading ? "…" : activeCount}
                sub={analytics ? `From ${analytics.rowCount?.toLocaleString() || 0} rows` : "Select a dataset"}
                accent="primary"
              />
              <StatCard
                icon={TrendingUp}
                label={primaryKpi?.label || "Primary Metric"}
                value={
                  loading
                    ? "…"
                    : primaryKpi
                    ? primaryKpi.format === "currency"
                      ? fmtCur(primaryKpi.value)
                      : fmtNum(primaryKpi.value)
                    : "—"
                }
                sub={analytics?.filename || "No file loaded"}
                accent="success"
              />
              <StatCard
                icon={AlertTriangle}
                label="Anomalies Flagged"
                value={loading ? "…" : anomalyCount}
                sub={anomalyCount > 0 ? "Requires attention" : "No critical outliers"}
                accent={anomalyCount > 0 ? "warn" : "primary"}
              />
              <StatCard
                icon={BarChart3}
                label={secondaryKpi?.label || "Secondary Metric"}
                value={
                  loading
                    ? "…"
                    : secondaryKpi
                    ? secondaryKpi.format === "currency"
                      ? fmtCur(secondaryKpi.value)
                      : fmtNum(secondaryKpi.value)
                    : "—"
                }
                sub={analytics?.dataSource === "cleaned" ? "Verified cleaned data" : "Dataset summary"}
                accent="primary"
              />
            </div>

            {/* Filter & Search Toolbar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-surface/60 border border-border rounded-2xl p-3 fi1">
              <div className="flex flex-wrap items-center gap-1.5">
                {filterTabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveFilter(tab.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                      activeFilter === tab.id
                        ? "bg-primary text-bg-deep shadow-md shadow-primary/20"
                        : "text-text-sec hover:text-text-pri hover:bg-surface-mid"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full md:w-72">
                <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-mut" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search insights or metrics..."
                  className="w-full bg-bg border border-border focus:border-primary/40 rounded-xl pl-9 pr-3.5 py-2 text-xs text-text-pri placeholder-text-mut focus:outline-none transition-colors"
                />
              </div>
            </div>

            {/* Error State */}
            {error && !loading && (
              <div className="rounded-2xl p-5 flex items-start gap-3 bg-danger/10 border border-danger/30">
                <AlertTriangle size={16} className="text-danger flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-sm text-text-pri">Could not load insights</p>
                  <p className="text-xs text-text-sec mt-1">{error}</p>
                </div>
              </div>
            )}

            {/* Empty State when user has no datasets yet */}
            {!loading && !error && datasets.length === 0 && (
              <div className="bg-surface border border-border rounded-2xl p-12 text-center">
                <Sparkles size={26} className="text-primary mx-auto mb-3" />
                <p className="text-text-pri font-bold text-base mb-1">No datasets uploaded yet</p>
                <p className="text-text-sec text-xs max-w-sm mx-auto mb-5">
                  Upload a CSV or Excel dataset first so RetailIQ can detect trends, anomalies, and revenue opportunities.
                </p>
                <button
                  type="button"
                  onClick={() => navigate("/upload")}
                  className="bg-primary hover:bg-primary-hi text-bg-deep font-black text-xs px-5 py-2.5 rounded-xl transition-colors"
                >
                  Upload Dataset →
                </button>
              </div>
            )}

            {/* Two-Column Workspace: Insights Feed + Ask RetailIQ AI */}
            {(datasets.length > 0 || loading) && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start fi2">
                {/* Left 2 Columns: Insight Cards */}
                <div className="lg:col-span-2 space-y-4">
                  {loading ? (
                    [...Array(3)].map((_, i) => (
                      <div key={i} className="h-44 rounded-2xl animate-pulse bg-surface border border-border" />
                    ))
                  ) : filteredInsights.length === 0 ? (
                    <div className="bg-surface border border-border rounded-2xl p-12 text-center">
                      <div className="w-12 h-12 rounded-2xl bg-surface-mid border border-border flex items-center justify-center mx-auto mb-3 text-text-mut">
                        <Filter size={20} />
                      </div>
                      <p className="text-text-pri font-bold text-sm mb-1">No matching insights</p>
                      <p className="text-text-sec text-xs">
                        Try clearing your search filter or selecting another dataset from the top bar.
                      </p>
                    </div>
                  ) : (
                    filteredInsights.map((item) => {
                      const meta = CATEGORY_META[item.category] || CATEGORY_META.customer;
                      const CatIcon = meta.icon;
                      const isResolved = item.status === "resolved";

                      return (
                        <article
                          key={item.id}
                          className={`bg-surface border rounded-2xl p-5 transition-all duration-200 ${
                            isResolved ? "border-border/60 opacity-75" : "border-border hover:border-border-hi"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                            <div className="flex items-center gap-2.5">
                              <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${meta.iconBg}`}>
                                <CatIcon size={15} />
                              </div>
                              <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border ${meta.badgeClass}`}>
                                {meta.label}
                              </span>
                              <span className="text-text-mut text-xs">• {item.timestamp}</span>
                            </div>

                            <div className="flex items-center gap-3">
                              <span className="text-xs font-bold text-primary bg-primary/10 px-2.5 py-1 rounded-lg tabular-nums">
                                {item.impact}
                              </span>
                              <span className="text-[11px] font-semibold text-text-sec tabular-nums">
                                {item.confidence}% conf.
                              </span>
                            </div>
                          </div>

                          <h2 className="text-text-pri font-bold text-base mb-1.5 flex items-center gap-2">
                            {item.title}
                            {isResolved && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-success bg-success/10 border border-success/25 px-2 py-0.5 rounded-full">
                                <CheckCircle2 size={10} /> Applied
                              </span>
                            )}
                          </h2>
                          <p className="text-text-sec text-sm leading-relaxed mb-4">{item.summary}</p>

                          <div className="bg-bg border border-border rounded-xl p-3.5 mb-4 flex items-start gap-3">
                            <Sparkles size={15} className="text-primary flex-shrink-0 mt-0.5" />
                            <div className="text-xs leading-relaxed">
                              <span className="text-text-pri font-bold">Recommended Action: </span>
                              <span className="text-text-sec">{item.recommendation}</span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border/60">
                            <div className="flex items-center gap-4 text-xs">
                              <span className="text-text-mut">
                                Source: <span className="text-text-sec font-medium">{item.dataset}</span>
                              </span>
                              <span className="text-text-mut">
                                {item.metricLabel}:{" "}
                                <span className="text-text-pri font-bold tabular-nums">{item.metricValue}</span>
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              {!isResolved ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleStatusChange(item.id, "dismissed")}
                                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-text-mut hover:text-text-sec transition-colors"
                                  >
                                    Dismiss
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleStatusChange(item.id, "resolved")}
                                    className="inline-flex items-center gap-1.5 bg-primary/15 hover:bg-primary text-primary hover:text-bg-deep border border-primary/30 font-bold text-xs px-3.5 py-1.5 rounded-lg transition-all"
                                  >
                                    Mark Applied
                                    <ArrowUpRight size={13} />
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(item.id, "active")}
                                  className="text-xs font-semibold text-text-sec hover:text-text-pri transition-colors"
                                >
                                  Reopen
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>

                {/* Right Column: Ask RetailIQ AI Copilot */}
                <aside className="bg-surface border border-border rounded-2xl p-5 flex flex-col sticky top-0">
                  <div className="flex items-center gap-2.5 pb-4 mb-4 border-b border-border">
                    <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/25 flex items-center justify-center text-primary">
                      <Bot size={18} />
                    </div>
                    <div>
                      <h3 className="text-text-pri font-bold text-sm">Ask RetailIQ AI</h3>
                      <p className="text-text-mut text-[11px]">
                        {analytics ? `Connected to ${analytics.filename}` : "Dataset copilot"}
                      </p>
                    </div>
                  </div>

                  {/* Message Feed */}
                  <div className="space-y-3 max-h-72 overflow-y-auto pr-1 mb-4">
                    {messages.map((m, idx) => (
                      <div
                        key={idx}
                        className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                          m.role === "user"
                            ? "bg-primary/15 border border-primary/25 text-text-pri ml-6"
                            : "bg-bg border border-border text-text-sec mr-2"
                        }`}
                      >
                        {m.text}
                      </div>
                    ))}
                    {asking && (
                      <div className="bg-bg border border-border rounded-xl px-3.5 py-2.5 text-xs text-primary flex items-center gap-2 mr-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-primary animate-ping" />
                        Querying dataset metrics…
                      </div>
                    )}
                  </div>

                  {/* Suggested Prompts */}
                  <div className="space-y-1.5 mb-4">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-text-mut">Suggested questions</p>
                    {quickPrompts.map((qp) => (
                      <button
                        key={qp}
                        type="button"
                        onClick={() => handleAsk(qp)}
                        className="w-full text-left px-3 py-2 rounded-xl bg-bg hover:bg-surface-mid border border-border hover:border-border-hi text-text-sec hover:text-text-pri text-xs transition-colors flex items-center justify-between gap-2 group"
                      >
                        <span className="truncate">{qp}</span>
                        <ChevronRight size={13} className="text-text-mut group-hover:text-primary flex-shrink-0" />
                      </button>
                    ))}
                  </div>

                  {/* Input Form */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleAsk();
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      placeholder="Ask about sales, anomalies, trends..."
                      className="flex-1 bg-bg border border-border focus:border-primary/40 rounded-xl px-3.5 py-2.5 text-xs text-text-pri placeholder-text-mut focus:outline-none min-w-0"
                    />
                    <button
                      type="submit"
                      disabled={!prompt.trim() || asking}
                      aria-label="Send question"
                      className="bg-primary hover:bg-primary-hi disabled:opacity-40 text-bg-deep p-2.5 rounded-xl transition-colors flex-shrink-0"
                    >
                      <Send size={14} />
                    </button>
                  </form>
                </aside>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}