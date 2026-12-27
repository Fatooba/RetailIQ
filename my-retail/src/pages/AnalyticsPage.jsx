/**
- AnalyticsPage.jsx · RetailIQ · Power BI–Grade Dashboard
- ────────────────────────────────────────────────────────
- Implements all 10 requirements:
-  1. Interactive donut charts (composition)
-  2. Horizontal bar charts (rankings, animated)
-  3. Heatmap with metric switcher (Category × Region etc.)
-  4. Semantic profit color rules (green/red/blue/violet/orange)
-  5. Scatter + linear regression line
-  6. Rich tooltips everywhere
-  7. Power BI–style grid layout
-  8. Animations, skeletons, empty states, dark theme
-  9. Backend logic untouched (reads existing API shape)
- 10. Recharts only
 */

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  BarChart3, TrendingUp, Sparkles, Bell, RefreshCw, ChevronDown,
  AlertTriangle, ChevronRight, Package, DollarSign, Receipt, Target,
  Users, TrendingDown, AlertCircle, Activity, MapPin, CreditCard,
  Award, Zap, PieChart as PieIcon, Grid,
} from "lucide-react";
import {
  ResponsiveContainer,
  PieChart, Pie, Cell, Sector,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  AreaChart, Area,
  Line,
  ScatterChart, Scatter, ZAxis,
  ReferenceLine,
  Tooltip as RTooltip,
  Legend,
} from "recharts";
import { auth } from "../firebase";
import { onAuthStateChanged } from "firebase/auth";
import { useNavigate, useSearchParams } from "react-router-dom";
import Sidebar from "../pages/Sidebar";
import { T, CAT8, HEAT, TIP_STYLE } from "../theme/tokens";

const API = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/$/, "");

// Helper for translucent backgrounds using CSS variables
const alpha = (color, pct) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;

// ─────────────────────────────────────────────────────────────────────────────
// FORMAT HELPERS
// ─────────────────────────────────────────────────────────────────────────────
const fmtNum = (v, dp = 0) => {
  if (v == null || isNaN(v)) return "—";
  const a = Math.abs(v);
  if (a >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return dp > 0 ? v.toFixed(dp) : Math.round(v).toLocaleString();
};
const fmtCur  = v => v == null ? "—" : `$${fmtNum(v, 2)}`;
const fmtPct  = v => v == null ? "—" : `${v >= 0 ? "+" : ""}${Number(v).toFixed(1)}%`;
const truncate = (s, n = 16) => s && s.length > n ? s.slice(0, n - 1) + "…" : s;

// Derive semantic color for a numeric column name
const colColor = (name = "") => {
  const l = name.toLowerCase();
  if (/profit|margin|gain/.test(l)) return T.profit;
  if (/qty|quantity|units|sold/.test(l)) return T.quantity;
  if (/discount/.test(l)) return T.discount;
  return T.revenue;
};

// ─────────────────────────────────────────────────────────────────────────────
// TINY PRIMITIVES
// ─────────────────────────────────────────────────────────────────────────────
function TipRow({ label, value, color }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 20, padding: "1px 0" }}>
      <span style={{ color: T.textSec, fontSize: 11 }}>{label}</span>
      <span style={{ color: color || T.textPri, fontWeight: 700, fontSize: 11 }}>{value}</span>
    </div>
  );
}

function Card({ children, p = "20px", className = "", style = {} }) {
  const [hov, setHov] = useState(false);
  return (
    <div onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}
      className={`rounded-2xl transition-colors duration-200 bg-surface ${className}`}
      style={{ border: `1px solid ${hov ? T.borderHi : T.border}`, padding: p, ...style }}>
      {children}
    </div>
  );
}

function SectionHead({ icon: Icon, eyebrow, title, color, right }) {
  const c = color || T.primary;
  return (
    <div className="flex items-center justify-between mb-4">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: alpha(c, 12) }}>
          <Icon size={14} style={{ color: c }} strokeWidth={2} />
        </div>
        <div>
          <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-text-mut">{eyebrow}</p>
          <p className="font-bold text-sm leading-tight text-text-pri">{title}</p>
        </div>
      </div>
      {right}
    </div>
  );
}

function ChipBadge({ label, color }) {
  return (
    <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg flex-shrink-0"
      style={{ background: alpha(color, 12), color }}>
      {label}
    </span>
  );
}

function Skeleton({ h = 200, className = "" }) {
  return <div className={`rounded-2xl animate-pulse bg-surface ${className}`} style={{ height: h }} />;
}

// ─────────────────────────────────────────────────────────────────────────────
// KPI CARD
// ─────────────────────────────────────────────────────────────────────────────
const KPI_ICON_MAP = { receipt: Receipt, trending_up: TrendingUp, target: Target, package: Package, dollar: DollarSign, users: Users };
const KPI_COLORS   = [T.revenue, T.profit, T.quantity, T.discount];

function KPICard({ kpi, index }) {
  const color = KPI_COLORS[index % KPI_COLORS.length];
  const Icon  = KPI_ICON_MAP[kpi.icon] || Target;
  const isCur = kpi.format === "currency";
  const val   = kpi.value;
  return (
    <Card p="18px 20px">
      <div className="flex items-center justify-between mb-3">
        <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: alpha(color, 12) }}>
          <Icon size={15} style={{ color }} strokeWidth={2} />
        </div>
        <div className="h-8 w-1 rounded-full" style={{ background: alpha(color, 20) }} />
      </div>
      <p className="text-[10px] font-bold uppercase tracking-[0.13em] truncate mb-1 text-text-mut">{kpi.label}</p>
      <p className="text-[28px] font-black leading-none tabular-nums text-text-pri">
        {val == null ? <span className="text-text-mut">—</span>
          : isCur ? fmtCur(val)
          : Number.isInteger(val) ? val.toLocaleString()
          : fmtNum(val)}
      </p>
    </Card>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. INTERACTIVE DONUT CHART
// ─────────────────────────────────────────────────────────────────────────────
function DonutChart({ spec }) {
  const [activeIdx, setActiveIdx] = useState(null);
  const { data = [], meta = {}, title, description } = spec;
  if (!data.length) return null;

  const total = data.reduce((s, d) => s + (d.value || 0), 0) || 1;

  const ActiveShape = (props) => {
    const { cx, cy, innerRadius, outerRadius, startAngle, endAngle, fill } = props;
    return (
      <g>
        <Sector cx={cx} cy={cy} innerRadius={innerRadius - 4} outerRadius={outerRadius + 10}
          startAngle={startAngle} endAngle={endAngle} fill={fill} />
        <text x={cx} y={cy - 11} textAnchor="middle" fill={T.textPri} fontSize={15} fontWeight={800}>
          {data[activeIdx]?.pct != null ? `${data[activeIdx].pct}%`
            : `${Math.round((data[activeIdx]?.value || 0) / total * 100)}%`}
        </text>
        <text x={cx} y={cy + 8} textAnchor="middle" fill={T.textSec} fontSize={10}>
          {truncate(String(data[activeIdx]?.name || ""), 15)}
        </text>
        <text x={cx} y={cy + 22} textAnchor="middle" fill={T.textMut} fontSize={9}>
          {fmtCur(data[activeIdx]?.value)}
        </text>
      </g>
    );
  };

  const CustomTip = ({ active, payload }) => {
    if (!active || !payload?.length) return null;
    const d   = payload[0].payload;
    const pct = d.pct ?? Math.round((d.value || 0) / total * 100);
    return (
      <div style={TIP_STYLE}>
        <p className="font-extrabold mb-1.5 text-text-pri">{d.name}</p>
        <TipRow label={meta.metricLabel || "Value"} value={fmtCur(d.value)} color={T.revenue} />
        <TipRow label="Share"    value={`${pct}%`}   color={T.primary} />
        <TipRow label="Of total" value={fmtCur(total)} />
      </div>
    );
  };

  return (
    <div>
      <div className="mb-3">
        <p className="font-bold text-sm leading-snug text-text-pri">{title}</p>
        {description && <p className="text-[11px] mt-0.5 leading-relaxed text-text-sec">{description}</p>}
      </div>

      <ResponsiveContainer width="100%" height={230}>
        <PieChart>
          <Pie
            data={data} dataKey="value" nameKey="name"
            cx="50%" cy="50%" innerRadius={62} outerRadius={92}
            paddingAngle={2}
            activeIndex={activeIdx ?? undefined}
            activeShape={activeIdx !== null ? <ActiveShape /> : undefined}
            onMouseEnter={(_, i) => setActiveIdx(i)}
            onMouseLeave={() => setActiveIdx(null)}>
            {data.map((_, i) => (
              <Cell key={i} fill={CAT8[i % CAT8.length]}
                opacity={activeIdx === null || activeIdx === i ? 1 : 0.38}
                stroke="none" style={{ cursor: "pointer", transition: "opacity .15s" }} />
            ))}
          </Pie>
          <RTooltip content={<CustomTip />} />
          <Legend iconType="circle" iconSize={7}
            formatter={v => <span className="text-text-sec text-[11px]">{truncate(String(v), 20)}</span>} />
        </PieChart>
      </ResponsiveContainer>

      {meta.isConcentrated && (
        <div className="flex items-center gap-2 mt-2 px-3 py-2 rounded-lg bg-warn/10 border border-warn/20">
          <AlertCircle size={11} className="text-warn" />
          <p className="text-[10px] text-text-sec">
            Top 2 groups account for &gt;70% — high concentration.
          </p>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. HORIZONTAL BAR CHART
// ─────────────────────────────────────────────────────────────────────────────
function HBarChart({ spec }) {
  const { data = [], meta = {}, title, description } = spec;
  if (!data.length) return null;

  const isProfitL = meta?.isProfitLike;
  const baseColor = colColor(meta?.numericLabel || meta?.numericCol || "");
  const height    = Math.max(220, Math.min(data.length * 38 + 44, 480));

  const CustomTip = ({ active, payload }) => {
    if (!active || !payload?.length) return null;
    const d = payload[0].payload;
    const isNeg = (d.value ?? 0) < 0;
    return (
      <div style={TIP_STYLE}>
        <p className="font-extrabold mb-1.5 text-text-pri">{d.name}</p>
        <TipRow label={meta.numericLabel || "Value"} value={fmtCur(d.value)} color={isNeg ? T.profitNeg : baseColor} />
        {d.avg   != null && <TipRow label="Avg / order" value={fmtCur(d.avg)} />}
        {d.count != null && <TipRow label="Orders"      value={d.count?.toLocaleString()} />}
        {d.pct   != null && <TipRow label="Share"       value={`${d.pct}%`} color={T.primary} />}
      </div>
    );
  };

  return (
    <div>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <p className="font-bold text-sm leading-snug text-text-pri">{title}</p>
          {description && <p className="text-[11px] mt-0.5 text-text-sec">{description}</p>}
        </div>
        <ChipBadge label={`${meta.totalGroups ?? data.length}`} color={baseColor} />
      </div>

      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} layout="vertical" margin={{ top: 2, right: 56, bottom: 2, left: 4 }}>
          <CartesianGrid horizontal={false} stroke={T.border} strokeDasharray="3 6" />
          <XAxis type="number" tick={{ fill: T.textMut, fontSize: 9 }} tickFormatter={fmtNum}
            axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="name" width={118}
            tick={{ fill: T.textSec, fontSize: 10 }}
            tickFormatter={v => truncate(String(v), 17)}
            axisLine={false} tickLine={false} />
          <RTooltip content={<CustomTip />} cursor={{ fill: alpha(T.borderHi, 25) }} />
          {isProfitL && <ReferenceLine x={0} stroke={T.borderHi} strokeWidth={1} />}
          <Bar dataKey="value" radius={[0, 5, 5, 0]} maxBarSize={26}
            isAnimationActive animationDuration={750} animationEasing="ease-out">
            {data.map((_, i) => (
              <Cell key={i} fill={T.primary} fillOpacity={i === 0 ? 1 : 0.62} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. HEATMAP
// ─────────────────────────────────────────────────────────────────────────────
function Heatmap({ crossCharts = [] }) {
  const byMetric = useMemo(() => {
    const m = {};
    crossCharts.forEach(c => {
      const k = c.numericCol || c.numericLabel || "value";
      if (!m[k]) m[k] = [];
      m[k].push(c);
    });
    return m;
  }, [crossCharts]);

  const metricKeys = Object.keys(byMetric);
  const [metricIdx, setMetricIdx] = useState(0);
  const [hovCell,   setHovCell]   = useState(null);

  if (!metricKeys.length) return (
    <p className="text-sm text-center py-8 text-text-mut">
      No cross-dimensional data found for heatmap.
    </p>
  );

  const selectedKey  = metricKeys[metricIdx % metricKeys.length];
  const charts       = byMetric[selectedKey] || [];
  const numericLabel = charts[0]?.numericLabel || selectedKey;

  const rowNames = (charts[0]?.items || []).map(d => d.name).slice(0, 12);
  const colNames = charts.map(c => c.categoryLabel || c.categoryCol).slice(0, 8);

  const lookup = charts.map(c => {
    const m = {};
    (c.items || []).forEach(d => { m[d.name] = d.value; });
    return m;
  });

  const allVals = charts.flatMap(c => (c.items || []).map(d => Math.abs(d.value || 0)));
  const hMax    = Math.max(...allVals) || 1;
  const hMin    = Math.min(...allVals.filter(v => v > 0)) || 0;

  const isProfit = /profit|margin/i.test(numericLabel);

  const cellStyle = (v) => {
    if (v == null) return { bg: T.border, fg: T.textMut };
    if (isProfit && v < 0) {
      const r = Math.min(Math.abs(v) / hMax, 1);
      return { bg: `rgba(239,68,68,${0.15 + r * 0.75})`, fg: r > 0.5 ? "#fff" : T.textSec };
    }
    const r   = Math.max(0, Math.min((Math.abs(v) - hMin) / (hMax - hMin || 1), 1));
    const idx = Math.floor(r * (HEAT.length - 1));
    return { bg: HEAT[idx], fg: r > 0.55 ? T.textPri : T.textSec };
  };

  const use2D = rowNames.length > 0 && colNames.length > 1;

  return (
    <div>
      <div className="flex items-center gap-2 mb-4 flex-wrap">
        {metricKeys.map((k, i) => (
          <button key={k} type="button" onClick={() => setMetricIdx(i)}
            className="text-[10px] font-bold px-3 py-1.5 rounded-lg transition-all"
            style={{
              background: metricIdx === i ? colColor(k) : T.surfaceMid,
              color:      metricIdx === i ? T.bgDeep : T.textSec,
              border:     `1px solid ${metricIdx === i ? colColor(k) : T.border}`,
            }}>
            {k}
          </button>
        ))}
      </div>

      {use2D ? (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse" style={{ fontSize: 11, borderSpacing: 3 }}>
            <thead>
              <tr>
                <th className="text-left py-2 pr-3 text-text-mut text-[10px] min-w-[110px]">
                  {charts[0]?.categoryLabel || ""}
                </th>
                {colNames.map((col, ci) => (
                  <th key={ci} className="text-center py-2 px-1 text-text-sec text-[10px] min-w-[72px]">
                    {truncate(col, 12)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rowNames.map((row, ri) => (
                <tr key={ri}>
                  <td className="py-1 pr-3 font-semibold whitespace-nowrap text-text-sec text-[11px]">
                    {truncate(row, 16)}
                  </td>
                  {charts.map((_, ci) => {
                    const v    = lookup[ci][row];
                    const { bg, fg } = cellStyle(v);
                    const isHov = hovCell?.r === ri && hovCell?.c === ci;
                    return (
                      <td key={ci}
                        onMouseEnter={() => setHovCell({ r: ri, c: ci })}
                        onMouseLeave={() => setHovCell(null)}
                        title={`${row} × ${colNames[ci]}: ${fmtCur(v)}`}
                        className="py-1 px-1 text-center rounded cursor-default"
                        style={{
                          background: isHov ? alpha(T.primary, 35) : bg,
                          color:      fg,
                          fontWeight: 700,
                          transition: "background .15s",
                          outline:    isHov ? `2px solid ${T.primary}` : "none",
                        }}>
                        {v != null ? fmtNum(v) : "—"}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>

          <div className="flex items-center gap-1 mt-3">
            <span className="text-[9px] text-text-mut">Low</span>
            {HEAT.map((c, i) => (
              <div key={i} className="flex-1 h-2 rounded-sm" style={{ background: c }} />
            ))}
            <span className="text-[9px] text-text-mut">High</span>
          </div>
          {isProfit && (
            <p className="text-[9px] mt-1 text-text-mut">
              Red = negative profit
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-1.5">
          {(charts[0]?.items || []).slice(0, 12).map((item, i) => {
            const { bg, fg } = cellStyle(item.value);
            return (
              <div key={i} className="flex items-center gap-3">
                <span className="text-xs w-32 text-right truncate flex-shrink-0 text-text-sec">
                  {item.name}
                </span>
                <div className="flex-1 h-7 rounded-lg flex items-center px-3"
                  style={{ background: bg, transition: "background .2s" }}>
                  <span style={{ color: fg, fontSize: 11, fontWeight: 700 }}>{fmtCur(item.value)}</span>
                </div>
                <span className="text-[10px] w-9 text-right flex-shrink-0 text-text-mut">
                  {item.pct}%
                </span>
              </div>
            );
          })}
          <div className="flex items-center gap-1 mt-2">
            <span className="text-[9px] text-text-mut">Low</span>
            {HEAT.map((c, i) => <div key={i} className="flex-1 h-1.5 rounded-sm" style={{ background: c }} />)}
            <span className="text-[9px] text-text-mut">High</span>
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. COMBINED MULTI-METRIC AREA CHART
// ─────────────────────────────────────────────────────────────────────────────
function TrendChart({ lineCharts = [] }) {
  const multiSpec = lineCharts.find(s => s.meta?.multiSeries);
  const singles   = lineCharts.filter(s => !s.meta?.multiSeries);
  const spec      = multiSpec || singles[0];
  if (!spec) return null;

  const isMulti = spec.meta?.multiSeries && spec.meta?.series?.length >= 2;
  const series  = isMulti
    ? spec.meta.series
    : [{ key: "value", label: spec.meta?.seriesLabel || "Value", growth: spec.meta?.overallGrowthPct, verdict: spec.meta?.verdict }];
  const data    = spec.data || [];

  const CustomTip = ({ active, payload, label: lbl }) => {
    if (!active || !payload?.length) return null;
    return (
      <div style={TIP_STYLE}>
        <p className="text-text-mut text-[10px] mb-1.5">{lbl}</p>
        {payload.map((p, i) => (
          <TipRow key={i} label={p.name} value={fmtCur(p.value)} color={p.stroke} />
        ))}
      </div>
    );
  };

  return (
    <div>
      <div className="flex items-center gap-4 mb-4 flex-wrap">
        {series.map((s, i) => {
          const c  = colColor(s.label || s.key);
          const up = (s.growth ?? 0) >= 0;
          return (
            <div key={i} className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: c }} />
              <span className="text-xs font-semibold text-text-sec">{s.label || s.key}</span>
              {s.growth != null && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                  style={{
                    background: up ? alpha(T.profit, 12) : alpha(T.profitNeg, 12),
                    color: up ? T.profit : T.profitNeg,
                  }}>
                  {fmtPct(s.growth)}
                </span>
              )}
            </div>
          );
        })}
      </div>

      <ResponsiveContainer width="100%" height={220}>
        <AreaChart data={data} margin={{ top: 4, right: 16, bottom: 4, left: 4 }}>
          <defs>
            {series.map((s, i) => {
              const c = colColor(s.label || s.key);
              return (
                <linearGradient key={i} id={`tg${i}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%"   stopColor={c} stopOpacity={0.22} />
                  <stop offset="100%" stopColor={c} stopOpacity={0} />
                </linearGradient>
              );
            })}
          </defs>
          <CartesianGrid stroke={T.border} strokeDasharray="4 8" vertical={false} />
          <XAxis dataKey="date" tick={{ fill: T.textMut, fontSize: 9 }}
            tickFormatter={v => String(v).slice(5)} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: T.textMut, fontSize: 9 }} tickFormatter={fmtNum}
            axisLine={false} tickLine={false} width={44} />
          <RTooltip content={<CustomTip />} />
          {series.map((s, i) => {
            const c = colColor(s.label || s.key);
            return (
              <Area key={i} type="monotone" dataKey={s.key} name={s.label || s.key}
                stroke={c} strokeWidth={2.5}
                fill={`url(#tg${i})`} dot={false}
                activeDot={{ r: 5, fill: c, stroke: T.bgDeep, strokeWidth: 2 }}
                isAnimationActive animationDuration={900} />
            );
          })}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. SCATTER + LINEAR REGRESSION
// ─────────────────────────────────────────────────────────────────────────────
function ScatterRegression({ spec }) {
  const { data = [], meta = {}, title, description } = spec;
  if (data.length < 4) return null;

  const n  = data.length;
  const xs = data.map(d => d.x || 0);
  const ys = data.map(d => d.y || 0);
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  const num = xs.reduce((s, v, i) => s + (v - mx) * (ys[i] - my), 0);
  const den = xs.reduce((s, v) => s + (v - mx) ** 2, 0);
  const b   = den ? num / den : 0;
  const a   = my - b * mx;
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const regData = [
    { x: minX, regY: a + b * minX },
    { x: maxX, regY: a + b * maxX },
  ];

  const dotColor = meta.strength === "strong"
    ? (meta.direction === "positive" ? T.profit : T.profitNeg)
    : T.neutral;
  const r = meta.correlation;

  const CustomTip = ({ active, payload }) => {
    if (!active || !payload?.length) return null;
    const d = payload[0]?.payload || {};
    if (d.regY !== undefined) return null;
    return (
      <div style={TIP_STYLE}>
        {d.label && <p className="font-extrabold mb-1.5 text-text-pri">{d.label}</p>}
        <TipRow label={meta.label1 || "X"} value={fmtCur(d.x)} color={T.revenue} />
        <TipRow label={meta.label2 || "Y"} value={fmtCur(d.y)}
          color={(d.y ?? 0) < 0 ? T.profitNeg : T.profit} />
        {r != null && <TipRow label="Pearson r" value={r} />}
      </div>
    );
  };

  return (
    <div>
      <div className="mb-3">
        <p className="font-bold text-sm text-text-pri">{title}</p>
        {description && <p className="text-[11px] mt-0.5 text-text-sec">{description}</p>}
      </div>
      <div className="flex items-center gap-2 mb-3 flex-wrap">
        <ChipBadge label={`${meta.strength} ${meta.direction}`} color={dotColor} />
        {r != null && <span className="text-[10px] text-text-mut">r = {r}</span>}
        <span className="text-[10px] text-text-mut">
          — dashed = regression line
        </span>
      </div>

      <ResponsiveContainer width="100%" height={260}>
        <ScatterChart margin={{ top: 8, right: 20, bottom: 28, left: 4 }}>
          <CartesianGrid stroke={T.border} strokeDasharray="3 8" />
          <XAxis type="number" dataKey="x" name={meta.label1}
            tick={{ fill: T.textMut, fontSize: 9 }} tickFormatter={fmtNum}
            axisLine={false} tickLine={false}
            label={{ value: meta.label1 || "X", position: "insideBottom", offset: -14, fill: T.textMut, fontSize: 10 }} />
          <YAxis type="number" dataKey="y" name={meta.label2}
            tick={{ fill: T.textMut, fontSize: 9 }} tickFormatter={fmtNum}
            axisLine={false} tickLine={false} width={46}
            label={{ value: meta.label2 || "Y", angle: -90, position: "insideLeft", fill: T.textMut, fontSize: 10 }} />
          <ZAxis range={[35, 35]} />
          <RTooltip content={<CustomTip />} cursor={{ stroke: T.border, strokeDasharray: "3 3" }} />
          <Scatter data={data} fill={dotColor} fillOpacity={0.52}
            isAnimationActive animationDuration={600} />
          <Line data={regData} type="linear" dataKey="regY"
            stroke={dotColor} strokeWidth={1.8} strokeDasharray="6 4"
            dot={false} activeDot={false} isAnimationActive={false}
            legendType="none" />
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MONTH-OVER-MONTH BAR STRIP
// ─────────────────────────────────────────────────────────────────────────────
function MoMChart({ trendsAndGrowth }) {
  const mom = trendsAndGrowth?.monthOverMonth?.slice(-18) || [];
  if (mom.length < 3) return null;

  const CustomTip = ({ active, payload }) => {
    if (!active || !payload?.length) return null;
    const d = payload[0].payload;
    return (
      <div style={TIP_STYLE}>
        <TipRow label="Period" value={d.period} />
        <TipRow label="MoM growth" value={fmtPct(d.growthPct)}
          color={(d.growthPct ?? 0) >= 0 ? T.profit : T.profitNeg} />
        <TipRow label="Value" value={fmtCur(d.value)} />
      </div>
    );
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <p className="text-[10px] font-bold uppercase tracking-wider text-text-mut">
          Month-over-month change
        </p>
        <div className="flex gap-4 text-[10px] text-text-mut">
          {trendsAndGrowth.bestPeriod  && <span>Peak: <b className="text-profit">{trendsAndGrowth.bestPeriod.period}</b></span>}
          {trendsAndGrowth.worstPeriod && <span>Low: <b className="text-profit-neg">{trendsAndGrowth.worstPeriod.period}</b></span>}
        </div>
      </div>
      <ResponsiveContainer width="100%" height={90}>
        <BarChart data={mom} margin={{ top: 4, right: 4, bottom: 16, left: 4 }}>
          <XAxis dataKey="period" tick={{ fill: T.textMut, fontSize: 8 }}
            tickFormatter={v => String(v).slice(0, 7)} axisLine={false} tickLine={false}
            interval="preserveStartEnd" />
          <ReferenceLine y={0} stroke={T.border} strokeWidth={1} />
          <RTooltip content={<CustomTip />} />
          <Bar dataKey="growthPct" radius={[3, 3, 0, 0]} maxBarSize={20}
            isAnimationActive animationDuration={700}>
            {mom.map((d, i) => (
              <Cell key={i}
                fill={(d.growthPct ?? 0) >= 0 ? T.profit : T.profitNeg}
                fillOpacity={0.85} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// ANOMALY / INSIGHT CARDS
// ─────────────────────────────────────────────────────────────────────────────
const INS_ICONS = {
  trending_up: TrendingUp, trending_down: TrendingDown, trophy: Award,
  alert: AlertCircle, users: Users, map: MapPin, card: CreditCard, sparkles: Sparkles,
};
const INS_COLS = { success: T.profit, warning: T.warn, info: T.info, neutral: T.textSec };

function InsightCard({ item }) {
  const Icon = INS_ICONS[item.icon] || Zap;
  const col  = INS_COLS[item.type || item.severity] || T.info;
  return (
    <div className="flex gap-3 p-3.5 rounded-xl"
      style={{ background: alpha(col, 6), border: `1px solid ${alpha(col, 16)}` }}>
      <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
        style={{ background: alpha(col, 12) }}>
        <Icon size={13} style={{ color: col }} strokeWidth={2} />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-bold mb-0.5 text-text-pri">{item.title}</p>
        <p className="text-xs leading-relaxed text-text-sec">{item.body ?? item.description}</p>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN PAGE
// ─────────────────────────────────────────────────────────────────────────────
export default function AnalyticsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryDatasetId = searchParams.get("datasetId") || "";

  const [user,       setUser]       = useState(null);
  const [datasets,   setDatasets]   = useState([]);
  const [selectedId, setSelectedId] = useState(queryDatasetId || null);
  const [data,       setData]       = useState(null);
  const [loading,    setLoading]    = useState(Boolean(queryDatasetId));
  const [error,      setError]      = useState(null);

  useEffect(() => onAuthStateChanged(auth, u => setUser(u)), []);

  const fetchData = useCallback(async (id, { forceRefresh = false } = {}) => {
    if (!id) return;
    const cacheKey = `retailiq_analytics_${id}`;

    if (!forceRefresh) {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        try {
          setData(JSON.parse(cached));
          setError(null);
          setLoading(false);
          return;
        } catch {
          sessionStorage.removeItem(cacheKey);
        }
      }
    }

    setLoading(true);
    setError(null);
    setData(null);
    try {
      const token = localStorage.getItem("jwt");
      const res   = await fetch(`${API}/api/analytics/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) { localStorage.clear(); navigate("/login"); return; }
      if (!res.ok) { const e = await res.json(); throw new Error(e.error || "Failed to load analytics"); }
      const analytics = await res.json();
      setData(analytics);
      sessionStorage.setItem(cacheKey, JSON.stringify(analytics));
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, [navigate]);

  useEffect(() => {
    if (queryDatasetId) {
      setSelectedId(queryDatasetId);
      fetchData(queryDatasetId);
    }

    (async () => {
      try {
        const token = localStorage.getItem("jwt");
        const res   = await fetch(`${API}/api/analytics/datasets`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401) { localStorage.clear(); navigate("/login"); return; }
        const d    = await res.json();
        const list = d.datasets || [];
        setDatasets(list);

        if (!queryDatasetId && list.length > 0) {
          const first = list.find(x => x.has_cleaned) || list[0];
          setSelectedId(first._id);
          setSearchParams({ datasetId: first._id }, { replace: true });
          fetchData(first._id);
        }
      } catch (e) { console.error(e); }
    })();
  }, [queryDatasetId, navigate, fetchData, setSearchParams]);

  const kpis          = data?.kpis            || [];
  const lineCharts    = data?.lineCharts       || data?.multiTimeSeries  || [];
  const pieCharts     = data?.pieCharts        || data?.compositionCharts || [];
  const barCharts     = data?.barCharts        || data?.crossCharts?.slice(0, 8) || [];
  const scatterCharts = data?.scatterCharts    || [];
  const crossCharts   = data?.crossCharts      || [];
  const anomalies     = data?.anomalies        || [];
  const insights      = data?.insights         || [];
  const trends        = data?.trendsAndGrowth  || null;

  const heatData = crossCharts.length > 0 ? crossCharts : barCharts;
  const hasData  = !!data && !loading && !error;

  return (
    <div className="flex h-screen overflow-hidden bg-bg">
      <style>{`
        @keyframes pulseDot{0%,100%{box-shadow:0 0 0 0 ${alpha(T.primary, 40)}}50%{box-shadow:0 0 0 5px ${alpha(T.primary, 0)}}}
        @keyframes fadeUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}
        .fi  { animation: fadeUp .35s      ease both }
        .fi1 { animation: fadeUp .35s  80ms ease both }
        .fi2 { animation: fadeUp .35s 160ms ease both }
        .fi3 { animation: fadeUp .35s 240ms ease both }
        .fi4 { animation: fadeUp .35s 320ms ease both }
        .fi5 { animation: fadeUp .35s 400ms ease both }
        ::-webkit-scrollbar{width:4px;height:4px}
        ::-webkit-scrollbar-track{background:transparent}
        ::-webkit-scrollbar-thumb{background:${T.border};border-radius:4px}
        ::-webkit-scrollbar-thumb:hover{background:${T.borderHi}}
      `}</style>

      {/* ── Sidebar ── */}
      <Sidebar />

      {/* ── Main column ── */}
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">

        {/* Topbar */}
        <header className="sticky top-0 z-30 h-[76px] py-0 px-6 bg-bg-deep backdrop-blur-md border-b border-border flex items-center justify-between gap-4 flex-shrink-0">
          <div>
            <h1 className="font-black text-lg tracking-tight text-text-pri">Analytics</h1>
            <p className="text-xs text-text-mut mt-0.5">
              {data
                ? `${data.filename} · ${data.rowCount?.toLocaleString()} rows · ${data.dataSource === "cleaned" ? "✓ cleaned" : "⚠ raw"}`
                : "Select a dataset to begin"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <select
                value={selectedId || ""}
                onChange={e => {
                  const id = e.target.value;
                  setSelectedId(id);
                  setSearchParams({ datasetId: id });
                  fetchData(id);
                }}
                className="appearance-none text-sm pl-3 pr-8 py-2 rounded-xl cursor-pointer focus:outline-none max-w-[200px] bg-surface border border-border text-text-pri"
              >
                <option value="" disabled>Select dataset…</option>
                {datasets.map(d => (
                  <option key={d._id} value={d._id}>{d.filename}{d.has_cleaned ? " ✓" : ""}</option>
                ))}
              </select>
              <ChevronDown size={11} className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-text-mut" />
            </div>
            <button
              type="button"
              onClick={() => selectedId && fetchData(selectedId, { forceRefresh: true })}
              className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl bg-surface border border-border text-text-sec hover:text-text-pri hover:border-border-hi transition-colors"
            >
              <RefreshCw size={12} className={loading ? "animate-spin" : ""} /> Refresh
            </button>
            <button
              type="button"
              className="relative w-9 h-9 rounded-xl flex items-center justify-center bg-surface border border-border text-text-sec hover:text-text-pri hover:border-border-hi transition-colors"
            >
              <Bell size={14} strokeWidth={2} />
              <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-primary"
                style={{ animation: "pulseDot 2s ease infinite" }} />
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

        {/* ── Scrollable dashboard body ── */}
        <main className="flex-1 overflow-y-auto" style={{ padding: "20px 20px 36px" }}>

          {/* Loading skeletons */}
          {loading && (
            <div className="space-y-4">
              <div className="grid grid-cols-4 gap-4">
                {[...Array(4)].map((_, i) => <Skeleton key={i} h={96} />)}
              </div>
              <Skeleton h={240} />
              <div className="grid grid-cols-2 gap-4">
                {[...Array(2)].map((_, i) => <Skeleton key={i} h={250} />)}
              </div>
              <div className="grid grid-cols-2 gap-4">
                {[...Array(2)].map((_, i) => <Skeleton key={i} h={350} />)}
              </div>
              <Skeleton h={240} />
              <div className="grid grid-cols-2 gap-4">
                {[...Array(2)].map((_, i) => <Skeleton key={i} h={280} />)}
              </div>
              <p className="text-center text-xs pt-3 text-text-mut">Building your dashboard…</p>
            </div>
          )}

          {/* Error */}
          {error && !loading && (
            <div className="rounded-2xl p-6 flex items-start gap-4 bg-profit-neg/10 border border-profit-neg/30">
              <AlertTriangle size={18} className="text-profit-neg flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-bold mb-1 text-text-pri">Could not load analytics</p>
                <p className="text-sm mb-3 text-text-sec">{error}</p>
                <button type="button" onClick={() => navigate("/cleaning")} className="text-sm font-bold text-primary">
                  Clean dataset first →
                </button>
              </div>
            </div>
          )}

          {/* Empty state */}
          {!loading && !error && !data && (
            <div className="flex flex-col items-center justify-center h-72 gap-5">
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center bg-surface border border-border">
                <BarChart3 size={28} className="text-text-mut" />
              </div>
              <div className="text-center">
                <p className="font-bold text-base mb-1 text-text-pri">No dataset selected</p>
                <p className="text-sm max-w-xs text-text-mut">
                  Upload a CSV or Excel file. RetailIQ detects columns automatically and builds your charts.
                </p>
              </div>
              <button type="button" onClick={() => navigate("/upload")}
                className="text-sm font-bold px-5 py-2.5 rounded-xl bg-primary text-bg-deep hover:bg-primary-hi transition-colors">
                Upload data →
              </button>
            </div>
          )}

          {/* Dashboard Grid */}
          {hasData && (
            <div className="space-y-5">

              {/* Raw data banner */}
              {data.dataSource === "raw" && (
                <div className="flex items-center gap-3 rounded-xl px-4 py-2.5 bg-warn/10 border border-warn/30">
                  <AlertTriangle size={13} className="text-warn" />
                  <p className="text-xs text-text-sec">
                    Showing <strong className="text-text-pri">raw unclean data</strong> — results may be inaccurate.{" "}
                    <button type="button" onClick={() => navigate("/cleaning")} className="text-primary font-bold">
                      Clean it first →
                    </button>
                  </p>
                </div>
              )}

              {/* ROW 1 — KPI Cards */}
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 fi">
                {kpis.map((k, i) => <KPICard key={i} kpi={k} index={i} />)}
              </div>

              {/* ROW 2 — Combined trend chart */}
              {lineCharts.length > 0 && (
                <Card className="fi1">
                  <SectionHead icon={TrendingUp} eyebrow="Trends" title="Key metrics over time" color={T.revenue} />
                  <TrendChart lineCharts={lineCharts} />
                </Card>
              )}

              {/* ROW 3 — Donut charts */}
              {pieCharts.length > 0 && (
                <section className="fi2">
                  <SectionHead icon={PieIcon} eyebrow="Composition" title="How is the business distributed?" color={T.neutral} />
                  <div className={`grid gap-4 ${
                    pieCharts.length === 1 ? "grid-cols-1 max-w-sm" :
                    pieCharts.length === 2 ? "grid-cols-1 xl:grid-cols-2" :
                    pieCharts.length <= 4  ? "grid-cols-1 xl:grid-cols-2 2xl:grid-cols-4" :
                    "grid-cols-1 xl:grid-cols-2 2xl:grid-cols-3"
                  }`}>
                    {pieCharts.map((spec, i) => (
                      <Card key={i} p="20px">
                        <DonutChart spec={spec} />
                      </Card>
                    ))}
                  </div>
                </section>
              )}

              {/* ROW 4+5 — Horizontal bar charts */}
              {barCharts.length > 0 && (
                <section className="fi3">
                  <SectionHead icon={BarChart3} eyebrow="Rankings" title="Which dimensions drive performance?" color={T.revenue} />
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                    {barCharts.slice(0, 6).map((spec, i) => (
                      <Card key={i} p="20px">
                        <HBarChart spec={spec} />
                      </Card>
                    ))}
                  </div>
                </section>
              )}

              {/* ROW 6 — Heatmap */}
              {heatData.length > 0 && (
                <Card className="fi3">
                  <SectionHead icon={Grid} eyebrow="Heatmap" title="Performance across two dimensions" color={T.quantity}
                    right={<ChipBadge label="colour = magnitude" color={T.quantity} />} />
                  <Heatmap crossCharts={heatData} />
                </Card>
              )}

              {/* ROW 7 — Scatter + regression */}
              {scatterCharts.length > 0 && (
                <section className="fi4">
                  <SectionHead icon={Activity} eyebrow="Correlations" title="How do key metrics relate to each other?" color={T.info} />
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                    {scatterCharts.slice(0, 4).map((spec, i) => (
                      <Card key={i} p="20px">
                        <ScatterRegression spec={spec} />
                      </Card>
                    ))}
                  </div>
                </section>
              )}

              {/* ROW 8 — MoM growth strip */}
              {trends?.monthOverMonth?.length > 2 && (
                <Card className="fi4">
                  <SectionHead icon={BarChart3} eyebrow="Month over month" title="Growth rate per period" color={T.profit} />
                  <MoMChart trendsAndGrowth={trends} />
                </Card>
              )}

              {/* ROW 9 — Anomalies + AI insights */}
              {(anomalies.length > 0 || insights.length > 0) && (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 fi5">
                  {anomalies.length > 0 && (
                    <Card p="20px">
                      <SectionHead icon={AlertCircle} eyebrow="Anomalies" title="Patterns that need attention" color={T.warn} />
                      <div className="space-y-2.5">
                        {anomalies.map((a, i) => <InsightCard key={i} item={a} />)}
                      </div>
                    </Card>
                  )}
                  {insights.length > 0 && (
                    <Card p="20px">
                      <SectionHead icon={Sparkles} eyebrow="AI Insights" title="What matters most" color={T.primary} />
                      <div className="space-y-2.5">
                        {insights.slice(0, 5).map((ins, i) => <InsightCard key={i} item={ins} />)}
                      </div>
                    </Card>
                  )}
                </div>
              )}

              {/* ROW 10 — Forecast CTA */}
              <div className="rounded-2xl p-5 flex items-center justify-between flex-wrap gap-4 relative overflow-hidden fi5 bg-gradient-to-br from-bg-deep to-surface-mid border border-primary/25">
                <div className="absolute inset-0 pointer-events-none"
                  style={{ background: `radial-gradient(ellipse at 0% 50%, ${alpha(T.primary, 6)} 0%, transparent 65%)` }} />
                <div className="absolute top-0 left-0 right-0 h-px"
                  style={{ background: `linear-gradient(90deg, transparent, ${alpha(T.primary, 30)}, transparent)` }} />
                <div>
                  <p className="font-bold mb-1 text-text-pri">Ready to forecast?</p>
                  <p className="text-sm text-text-sec">Use ML models to predict future trends from this data.</p>
                </div>
                <button type="button"
                  onClick={() => {
                    if (!selectedId) {
                      alert("Please select a dataset first.");
                      return;
                    }
                    navigate(`/forecasting/${selectedId}`);
                  }}
                  className="flex items-center gap-2 font-black text-sm px-5 py-2.5 rounded-xl flex-shrink-0 transition-all bg-primary text-bg-deep hover:bg-primary-dim"
                  style={{ boxShadow: `0 4px 20px ${alpha(T.primary, 20)}` }}>
                  <TrendingUp size={14} /> Run Forecast <ChevronRight size={12} />
                </button>
              </div>

            </div>
          )}
        </main>
      </div>
    </div>
  );
}