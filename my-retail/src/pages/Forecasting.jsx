import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  TrendingUp, ArrowLeft, Bell, RefreshCw, Download,
  AlertTriangle, AlertCircle, Calendar, DollarSign,
  Cpu, SlidersHorizontal, Activity,
  ChevronDown, Table2
} from "lucide-react";
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RTooltip,
  Legend,
} from "recharts";
import { auth } from "../firebase";
import { onAuthStateChanged } from "firebase/auth";
import Sidebar from "../pages/Sidebar";
import { T, TIP_STYLE } from "../theme/tokens";
import { API_BASE as API } from "../services/api";
import { getSettings } from "../utils/settings";

const alpha = (color, pct) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;

const fmtNumber = (value) =>
  value == null
    ? "Unavailable"
    : new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value);

const fmtCompact = (v) => {
  if (v == null || isNaN(v)) return "—";
  const a = Math.abs(v);
  if (a >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return Math.round(v).toLocaleString();
};

// ─── Reusable Section Header ──────────────────────────────────────────────────
function SectionHead({ icon: Icon, eyebrow, title, color = T.primary, right }) {
  return (
    <div className="flex items-center justify-between mb-4">
      <div className="flex items-center gap-3">
        <div
          className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{ background: alpha(color, 12) }}
        >
          <Icon size={14} style={{ color }} strokeWidth={2} />
        </div>
        <div>
          <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-text-mut">
            {eyebrow}
          </p>
          <p className="font-bold text-sm leading-tight text-text-pri">{title}</p>
        </div>
      </div>
      {right}
    </div>
  );
}

// ─── Loading Skeleton ─────────────────────────────────────────────────────────
function Skeleton({ h = 200, className = "" }) {
  return (
    <div
      className={`rounded-2xl animate-pulse bg-surface border border-border ${className}`}
      style={{ height: h }}
    />
  );
}

export default function Forecasting() {
  const { datasetId } = useParams();
  const navigate = useNavigate();

  const [user, setUser] = useState(null);
  const [datasets, setDatasets] = useState([]);
  const [horizon, setHorizon] = useState(
    () => Number(getSettings().defaultForecastMonths) || 6
  );
  const [dateColumn, setDateColumn] = useState("");
  const [salesColumn, setSalesColumn] = useState("");
  const [zeroMonths, setZeroMonths] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingDatasets, setLoadingDatasets] = useState(true);
  const [retry, setRetry] = useState(0);

  useEffect(() => onAuthStateChanged(auth, (u) => setUser(u)), []);

  // Load datasets
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoadingDatasets(true);
      setError("");
      try {
        const response = await fetch(`${API}/api/datasets`, {
          signal: controller.signal,
          headers: { Authorization: `Bearer ${localStorage.getItem("jwt")}` },
        });
        if (response.status === 401) {
          localStorage.removeItem("jwt");
          navigate("/login");
          return;
        }
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Could not load datasets.");
        setDatasets(body.datasets || []);
      } catch (err) {
        if (err.name !== "AbortError") setError(err.message);
      } finally {
        if (!controller.signal.aborted) setLoadingDatasets(false);
      }
    }
    load();
    return () => controller.abort();
  }, [navigate, retry]);

  // Run forecast
  useEffect(() => {
    if (!datasetId) return;
    const controller = new AbortController();
    async function run() {
      setLoading(true);
      setError("");
      setResult(null);
      const query = new URLSearchParams({
        horizon,
        missing_months: zeroMonths ? "zero" : "error",
      });
      if (dateColumn) query.set("date_column", dateColumn);
      if (salesColumn) query.set("sales_column", salesColumn);
      try {
        const response = await fetch(`${API}/api/forecast/${datasetId}?${query}`, {
          signal: controller.signal,
          headers: { Authorization: `Bearer ${localStorage.getItem("jwt")}` },
        });
        if (response.status === 401) {
          localStorage.removeItem("jwt");
          navigate("/login");
          return;
        }
        const body = await response.json();
        if (!response.ok || !body.success)
          throw new Error(body.error || "Could not generate forecast.");
        setResult(body.data);
      } catch (err) {
        if (err.name !== "AbortError") setError(err.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    run();
    return () => controller.abort();
  }, [datasetId, horizon, dateColumn, salesColumn, zeroMonths, navigate, retry]);

  const selected = datasets.find((dataset) => dataset._id === datasetId);
  const columns = selected?.columns || [];

  const chartData = result
    ? [
        ...result.history.map((row, i) => ({
          month: row.ds.slice(0, 7),
          actual: row.y,
          ...(i === result.history.length - 1 ? { prediction: row.y } : {}),
        })),
        ...result.forecast.map((row) => ({
          month: row.ds.slice(0, 7),
          prediction: row.yhat,
          range: [row.lower, row.upper],
          lower: row.lower,
          upper: row.upper,
        })),
      ]
    : [];

  function download() {
    if (!result) return;
    const csv = [
      "Month,Predicted sales,Lower estimate,Upper estimate",
      ...result.forecast.map((row) => `${row.ds},${row.yhat},${row.lower},${row.upper}`),
    ].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "retailiq-sales-forecast.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  // Custom Rich Recharts Tooltip
  const CustomForecastTip = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null;
    const row = payload[0]?.payload || {};
    return (
      <div style={TIP_STYLE}>
        <p className="font-extrabold text-text-pri mb-1.5">{label}</p>
        {row.actual != null && (
          <div className="flex justify-between gap-5 py-0.5">
            <span className="text-text-sec text-[11px]">Recorded sales</span>
            <span className="font-bold text-[11px] text-revenue">
              {fmtNumber(row.actual)}
            </span>
          </div>
        )}
        {row.prediction != null && row.lower != null && (
          <div className="flex justify-between gap-5 py-0.5">
            <span className="text-text-sec text-[11px]">Predicted sales</span>
            <span className="font-bold text-[11px] text-primary">
              {fmtNumber(row.prediction)}
            </span>
          </div>
        )}
        {row.lower != null && row.upper != null && (
          <div className="flex justify-between gap-5 py-0.5 mt-1 pt-1 border-t border-border">
            <span className="text-text-mut text-[10px]">Confidence range</span>
            <span className="font-semibold text-[10px] text-text-sec">
              {fmtNumber(row.lower)} – {fmtNumber(row.upper)}
            </span>
          </div>
        )}
      </div>
    );
  };

  const hasCleanedDatasets = datasets.some((d) => d.status === "cleaned");

  return (
    <div className="flex h-screen overflow-hidden bg-bg text-text-pri">
      <style>{`
        @keyframes pulseDot{0%,100%{box-shadow:0 0 0 0 ${alpha(T.primary, 40)}}50%{box-shadow:0 0 0 5px ${alpha(T.primary, 0)}}}
        @keyframes fadeUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}
        .fi  { animation: fadeUp .35s      ease both }
        .fi1 { animation: fadeUp .35s  80ms ease both }
        .fi2 { animation: fadeUp .35s 160ms ease both }
        .fi3 { animation: fadeUp .35s 240ms ease both }
        .fi4 { animation: fadeUp .35s 320ms ease both }
        ::-webkit-scrollbar{width:4px;height:4px}
        ::-webkit-scrollbar-track{background:transparent}
        ::-webkit-scrollbar-thumb{background:${T.border};border-radius:4px}
        ::-webkit-scrollbar-thumb:hover{background:${T.borderHi}}
      `}</style>

      {/* ── Sidebar ── */}
      <Sidebar />

      {/* ── Main Column ── */}
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-30 h-[76px] py-0 px-6 bg-bg-deep backdrop-blur-md border-b border-border flex items-center justify-between gap-4 flex-shrink-0">
          <div>
            <h1 className="font-black text-lg tracking-tight text-text-pri">
              Sales Forecasting
            </h1>
            <p className="text-xs text-text-mut mt-0.5">
              {selected
                ? `${selected.filename} · ${horizon}-month horizon · ML time-series projection`
                : "Explore future monthly sales using your cleaned retail data"}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate("/analytics")}
              className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl bg-surface border border-border text-text-sec hover:text-text-pri hover:border-border-hi transition-colors"
            >
              <ArrowLeft size={12} /> Analytics
            </button>

            {datasetId && (
              <button
                type="button"
                onClick={() => setRetry((n) => n + 1)}
                className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl bg-surface border border-border text-text-sec hover:text-text-pri hover:border-border-hi transition-colors"
              >
                <RefreshCw size={12} className={loading ? "animate-spin" : ""} /> Re-run
              </button>
            )}

            <button
              type="button"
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

        {/* ── Scrollable Body ── */}
        <main className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* ── Forecast Settings Card ── */}
          <section
            aria-label="Forecast settings"
            className="rounded-2xl bg-surface border border-border hover:border-border-hi transition-colors p-5 fi"
          >
            <SectionHead
              icon={SlidersHorizontal}
              eyebrow="Configuration"
              title="Forecast parameters"
              color={T.primary}
              right={
                <span className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-primary/10 text-primary">
                  Min. 6 months history
                </span>
              }
            />

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Dataset */}
              <label className="flex flex-col gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-text-sec">
                  Dataset
                </span>
                <div className="relative">
                  <select
                    aria-label="Dataset"
                    value={datasetId || ""}
                    disabled={loadingDatasets}
                    onChange={(e) => {
                      setDateColumn("");
                      setSalesColumn("");
                      setZeroMonths(false);
                      setResult(null);
                      navigate(
                        e.target.value
                          ? `/forecasting/${e.target.value}`
                          : "/forecasting"
                      );
                    }}
                    className="w-full appearance-none bg-bg border border-border hover:border-border-hi focus:border-primary/50 focus:outline-none text-text-pri text-xs font-semibold rounded-xl px-3.5 py-2.5 pr-8 cursor-pointer transition-colors"
                  >
                    <option value="">
                      {loadingDatasets
                        ? "Loading datasets…"
                        : "Select a cleaned dataset"}
                    </option>
                    {datasets.map((dataset) => (
                      <option
                        key={dataset._id}
                        value={dataset._id}
                        disabled={dataset.status !== "cleaned"}
                      >
                        {dataset.filename}
                        {dataset.status !== "cleaned" ? " — clean first" : " ✓"}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={12}
                    className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-text-mut"
                  />
                </div>
              </label>

              {/* Forecast Period */}
              <label className="flex flex-col gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-text-sec">
                  Forecast period
                </span>
                <div className="relative">
                  <select
                    value={horizon}
                    onChange={(e) => setHorizon(Number(e.target.value))}
                    className="w-full appearance-none bg-bg border border-border hover:border-border-hi focus:border-primary/50 focus:outline-none text-text-pri text-xs font-semibold rounded-xl px-3.5 py-2.5 pr-8 cursor-pointer transition-colors"
                  >
                    {[1, 3, 6, 9, 12].map((n) => (
                      <option key={n} value={n}>
                        {n} month{n > 1 ? "s" : ""}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={12}
                    className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-text-mut"
                  />
                </div>
              </label>

              {/* Date Column */}
              <label className="flex flex-col gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-text-sec">
                  Date column
                </span>
                <div className="relative">
                  <select
                    value={dateColumn}
                    onChange={(e) => setDateColumn(e.target.value)}
                    className="w-full appearance-none bg-bg border border-border hover:border-border-hi focus:border-primary/50 focus:outline-none text-text-pri text-xs font-semibold rounded-xl px-3.5 py-2.5 pr-8 cursor-pointer transition-colors"
                  >
                    <option value="">Detect automatically</option>
                    {columns.map((col) => (
                      <option key={col} value={col}>
                        {col}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={12}
                    className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-text-mut"
                  />
                </div>
              </label>

              {/* Sales Column */}
              <label className="flex flex-col gap-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-text-sec">
                  Sales column
                </span>
                <div className="relative">
                  <select
                    value={salesColumn}
                    onChange={(e) => setSalesColumn(e.target.value)}
                    className="w-full appearance-none bg-bg border border-border hover:border-border-hi focus:border-primary/50 focus:outline-none text-text-pri text-xs font-semibold rounded-xl px-3.5 py-2.5 pr-8 cursor-pointer transition-colors"
                  >
                    <option value="">Detect automatically</option>
                    {columns.map((col) => (
                      <option key={col} value={col}>
                        {col}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={12}
                    className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-text-mut"
                  />
                </div>
              </label>
            </div>

            {/* Bottom bar inside settings */}
            <div className="flex flex-wrap items-center justify-between gap-4 mt-4 pt-4 border-t border-border/60">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={zeroMonths}
                  onChange={(e) => setZeroMonths(e.target.checked)}
                  className="w-4 h-4 rounded accent-primary bg-bg border-border cursor-pointer"
                />
                <span className="text-xs font-medium text-text-pri">
                  Treat months with no records as zero sales
                </span>
              </label>
              <p className="text-[11px] text-text-mut">
                Values use the units of your selected sales column.
              </p>
            </div>
          </section>

          {/* ── Loading Skeletons ── */}
          {loading && (
            <div className="space-y-4" role="status">
              <div className="grid sm:grid-cols-3 gap-4">
                {[...Array(3)].map((_, i) => (
                  <Skeleton key={i} h={98} />
                ))}
              </div>
              <Skeleton h={420} />
              <Skeleton h={180} />
              <p className="text-center text-xs text-text-mut pt-1">
                Training and evaluating your forecast models…
              </p>
            </div>
          )}

          {/* ── Error State ── */}
          {error && !loading && (
            <section
              role="alert"
              className="rounded-2xl p-6 flex items-start gap-4 bg-danger/10 border border-danger/30 fi"
            >
              <AlertTriangle
                size={18}
                className="text-danger flex-shrink-0 mt-0.5"
              />
              <div className="flex-1">
                <p className="font-bold text-sm text-text-pri mb-1">
                  Forecast could not be generated
                </p>
                <p className="text-xs text-text-sec mb-4 leading-relaxed">
                  {error}
                </p>
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => setRetry((n) => n + 1)}
                    className="text-xs font-bold px-3.5 py-2 rounded-xl bg-primary text-bg-deep hover:bg-primary-hi transition-colors"
                  >
                    Try again
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate("/cleaning")}
                    className="text-xs font-bold text-text-sec hover:text-text-pri transition-colors"
                  >
                    Open data cleaning →
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* ── Empty State (No dataset selected) ── */}
          {!datasetId && !loadingDatasets && !error && (
            <div className="flex flex-col items-center justify-center h-72 gap-4 rounded-2xl bg-surface border border-border p-8 text-center fi1">
              <div className="w-14 h-14 rounded-2xl flex items-center justify-center bg-bg border border-border">
                <TrendingUp size={24} className="text-primary" />
              </div>
              <div>
                <p className="font-bold text-base text-text-pri mb-1">
                  {hasCleanedDatasets
                    ? "Choose a cleaned dataset above"
                    : "No cleaned datasets available"}
                </p>
                <p className="text-xs text-text-sec max-w-sm leading-relaxed">
                  {hasCleanedDatasets
                    ? "Select any cleaned dataset from the dropdown to automatically train models and project future monthly sales."
                    : "Upload a retail CSV or Excel file and run the cleaning workflow before generating a forecast."}
                </p>
              </div>
              {!hasCleanedDatasets && (
                <button
                  type="button"
                  onClick={() => navigate("/upload")}
                  className="text-xs font-black px-5 py-2.5 rounded-xl bg-primary text-bg-deep hover:bg-primary-hi transition-colors"
                >
                  Upload data →
                </button>
              )}
            </div>
          )}

          {/* ── Forecast Results ── */}
          {result && !loading && (
            <div className="space-y-5">
              {/* 1. Summary KPI Cards */}
              <section
                className="grid sm:grid-cols-3 gap-4 fi1"
                aria-label="Forecast summary"
              >
                {[
                  {
                    label: "Next month",
                    value: fmtNumber(result.forecast[0]?.yhat),
                    sub: result.forecast[0]?.ds?.slice(0, 7) || "Upcoming period",
                    icon: Calendar,
                    color: T.primary,
                  },
                  {
                    label: `Forecast total (${horizon} mo)`,
                    value: fmtNumber(
                      result.forecast.reduce((sum, row) => sum + row.yhat, 0)
                    ),
                    sub: "Cumulative projected volume",
                    icon: DollarSign,
                    color: T.revenue,
                  },
                  {
                    label: "Selected model",
                    value: result.model,
                    sub: "Lowest validation error",
                    icon: Cpu,
                    color: T.quantity,
                  },
                ].map((card) => (
                  <div
                    key={card.label}
                    className="rounded-2xl bg-surface border border-border hover:border-border-hi transition-colors p-5"
                  >
                    <div className="flex items-center justify-between mb-3">
                      <div
                        className="w-9 h-9 rounded-xl flex items-center justify-center"
                        style={{ background: alpha(card.color, 12) }}
                      >
                        <card.icon
                          size={15}
                          style={{ color: card.color }}
                          strokeWidth={2}
                        />
                      </div>
                      <div
                        className="h-7 w-1 rounded-full"
                        style={{ background: alpha(card.color, 25) }}
                      />
                    </div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-text-mut mb-1">
                      {card.label}
                    </p>
                    <p className="text-2xl font-black leading-tight tabular-nums text-text-pri truncate">
                      {card.value}
                    </p>
                    <p className="text-[11px] text-text-sec mt-1">{card.sub}</p>
                  </div>
                ))}
              </section>

              {/* 2. Historical & Predicted Sales Chart */}
              <section className="rounded-2xl bg-surface border border-border hover:border-border-hi transition-colors p-5 fi2">
                <SectionHead
                  icon={TrendingUp}
                  eyebrow="Time-series projection"
                  title="Historical and predicted sales"
                  color={T.primary}
                  right={
                    <span className="text-[11px] text-text-sec hidden md:inline">
                      <strong className="text-text-pri">{result.filename}</strong>{" "}
                      · {result.date_column} → {result.sales_column}
                    </span>
                  }
                />
                <p className="text-xs text-text-sec mb-4">
                  Solid blue shows recorded historical sales; dashed green shows projected sales and the shaded band indicates the approximate forecast range.
                </p>

                <div style={{ height: 360, width: "100%" }}>
                  <ResponsiveContainer>
                    <ComposedChart
                      data={chartData}
                      margin={{ top: 8, right: 16, bottom: 4, left: 4 }}
                    >
                      <CartesianGrid
                        stroke={T.border}
                        strokeDasharray="3 6"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="month"
                        tick={{ fill: T.textMut, fontSize: 10 }}
                        axisLine={false}
                        tickLine={false}
                        minTickGap={35}
                      />
                      <YAxis
                        tick={{ fill: T.textMut, fontSize: 10 }}
                        tickFormatter={fmtCompact}
                        axisLine={false}
                        tickLine={false}
                        width={60}
                      />
                      <RTooltip content={<CustomForecastTip />} />
                      <Legend
                        iconType="circle"
                        iconSize={8}
                        formatter={(v) => (
                          <span className="text-text-sec text-xs">{v}</span>
                        )}
                      />
                      <Area
                        dataKey="range"
                        name="Estimated range"
                        stroke="none"
                        fill={T.primary}
                        fillOpacity={0.16}
                        isAnimationActive={false}
                      />
                      <Line
                        dataKey="actual"
                        name="Recorded sales"
                        stroke={T.revenue}
                        strokeWidth={2.2}
                        dot={false}
                        isAnimationActive={false}
                      />
                      <Line
                        dataKey="prediction"
                        name="Predicted sales"
                        stroke={T.primary}
                        strokeWidth={2.5}
                        strokeDasharray="6 4"
                        dot={{ r: 3, fill: T.primary, strokeWidth: 0 }}
                        activeDot={{
                          r: 5,
                          fill: T.primary,
                          stroke: T.bgDeep,
                          strokeWidth: 2,
                        }}
                        isAnimationActive={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </section>

              {/* 3. Model Evaluation */}
              <section className="rounded-2xl bg-surface border border-border hover:border-border-hi transition-colors p-5 fi3">
                <SectionHead
                  icon={Activity}
                  eyebrow="Backtest accuracy"
                  title="How well did it predict past sales?"
                  color={T.info}
                  right={
                    <span className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-info/10 text-info">
                      Holdout: {result.evaluation.test_months} mo
                    </span>
                  }
                />
                <p className="text-xs text-text-sec mb-4">
                  Models are compared on earlier months. These metrics evaluate the final{" "}
                  <strong className="text-text-pri">
                    {result.evaluation.test_months} month(s)
                  </strong>
                  , kept separate from model selection. Lower errors are better.
                </p>

                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {[
                    {
                      label: "Mean absolute error",
                      value: fmtNumber(result.evaluation.mae),
                    },
                    {
                      label: "Root mean squared error",
                      value: fmtNumber(result.evaluation.rmse),
                    },
                    {
                      label: "Weighted absolute error",
                      value:
                        result.evaluation.wape == null
                          ? "Unavailable (zero actual sales)"
                          : `${fmtNumber(result.evaluation.wape)}%`,
                    },
                    {
                      label: "Last-month baseline MAE",
                      value: fmtNumber(result.evaluation.baseline_mae),
                    },
                  ].map((m) => (
                    <div
                      key={m.label}
                      className="rounded-xl bg-bg border border-border p-3.5"
                    >
                      <p className="text-[11px] text-text-sec">{m.label}</p>
                      <p className="text-lg font-black text-text-pri mt-1 tabular-nums">
                        {m.value}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Expandable Historical Evaluation */}
                <details className="mt-4 group">
                  <summary className="cursor-pointer text-xs font-bold text-primary hover:text-primary-hi transition-colors select-none inline-flex items-center gap-1.5">
                    <span>View historical holdout evaluation</span>
                  </summary>
                  <div className="overflow-x-auto mt-3 rounded-xl border border-border">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="bg-bg border-b border-border">
                          <th className="px-4 py-2.5 font-bold text-text-sec">
                            Month
                          </th>
                          <th className="px-4 py-2.5 font-bold text-text-sec">
                            Actual
                          </th>
                          <th className="px-4 py-2.5 font-bold text-text-sec">
                            Predicted
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.evaluation.holdout.map((row) => (
                          <tr
                            key={row.ds}
                            className="border-b border-border/40 last:border-0 hover:bg-surface-mid/30 transition-colors"
                          >
                            <td className="px-4 py-2.5 font-mono text-text-pri">
                              {row.ds.slice(0, 7)}
                            </td>
                            <td className="px-4 py-2.5 text-revenue font-semibold tabular-nums">
                              {fmtNumber(row.actual)}
                            </td>
                            <td className="px-4 py-2.5 text-primary font-semibold tabular-nums">
                              {fmtNumber(row.predicted)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </section>

              {/* 4. Monthly Forecast Table */}
              <section className="rounded-2xl bg-surface border border-border hover:border-border-hi transition-colors p-5 fi4">
                <SectionHead
                  icon={Table2}
                  eyebrow="Schedule"
                  title="Monthly forecast breakdown"
                  color={T.success}
                  right={
                    <button
                      type="button"
                      onClick={download}
                      className="flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-xl bg-primary text-bg-deep hover:bg-primary-hi transition-colors"
                    >
                      <Download size={13} /> Download CSV
                    </button>
                  }
                />

                <div className="overflow-x-auto rounded-xl border border-border">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="bg-bg border-b border-border">
                        <th className="px-4 py-3 font-bold text-text-sec">
                          Month
                        </th>
                        <th className="px-4 py-3 font-bold text-text-sec">
                          Predicted sales
                        </th>
                        <th className="px-4 py-3 font-bold text-text-sec">
                          Lower estimate
                        </th>
                        <th className="px-4 py-3 font-bold text-text-sec">
                          Upper estimate
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.forecast.map((row) => (
                        <tr
                          key={row.ds}
                          className="border-b border-border/40 last:border-0 hover:bg-surface-mid/30 transition-colors"
                        >
                          <td className="px-4 py-3 font-mono font-semibold text-text-pri">
                            {row.ds.slice(0, 7)}
                          </td>
                          <td className="px-4 py-3 font-black text-primary tabular-nums">
                            {fmtNumber(row.yhat)}
                          </td>
                          <td className="px-4 py-3 text-text-sec tabular-nums">
                            {fmtNumber(row.lower)}
                          </td>
                          <td className="px-4 py-3 text-text-sec tabular-nums">
                            {fmtNumber(row.upper)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* 5. Warnings / Advisory Notes */}
              {result.warnings?.length > 0 && (
                <aside className="rounded-2xl bg-warn/[0.06] border border-warn/25 p-5 fi4">
                  <div className="flex items-center gap-2.5 mb-3">
                    <div className="w-7 h-7 rounded-lg bg-warn/15 flex items-center justify-center flex-shrink-0">
                      <AlertCircle size={14} className="text-warn" />
                    </div>
                    <h2 className="font-bold text-sm text-text-pri">
                      Before using this forecast
                    </h2>
                  </div>
                  <ul className="list-disc pl-5 space-y-1.5 text-xs text-text-sec leading-relaxed">
                    {result.warnings.map((warning) => (
                      <li key={warning}>{warning}</li>
                    ))}
                  </ul>
                </aside>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}