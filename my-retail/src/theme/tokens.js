// src/theme/tokens.js
export const T = {
  bg:         "var(--color-bg)",
  bgDeep:     "var(--color-bg-deep)",
  surface:    "var(--color-surface)",
  surfaceMid: "var(--color-surface-mid)",
  surfaceHi:  "var(--color-surface-hi)",
  border:     "var(--color-border)",
  borderHi:   "var(--color-border-hi)",
  primary:    "var(--color-primary)",
  primaryHi:  "var(--color-primary-hi)",
  primaryDim: "var(--color-primary-dim)",
  teal:       "var(--color-teal)",
  deep:       "var(--color-deep)",
  glow:       "var(--color-glow)",
  textPri:    "var(--color-text-pri)",
  textSec:    "var(--color-text-sec)",
  textMut:    "var(--color-text-mut)",
  revenue:    "var(--color-revenue)",
  profit:     "var(--color-profit)",
  profitNeg:  "var(--color-profit-neg)",
  quantity:   "var(--color-quantity)",
  discount:   "var(--color-discount)",
  neutral:    "var(--color-neutral)",
  success:    "var(--color-success)",
  danger:     "var(--color-danger)",
  warn:       "var(--color-warn)",
  info:       "var(--color-info)",
};

export const CAT8 = [
  "#3B82F6", "#10B981", "#8B5CF6", "#F59E0B",
  "#EF4444", "#06B6D4", "#EC4899", "#84CC16",
];

export const HEAT = [
  "#0D2028", "#0C3D4A", "#0A5668", "#077088",
  "#048EAA", "#02AECA", "#00CDE0", "#00D47E",
];

export const TIP_STYLE = {
  background:   T.bgDeep,
  border:       `1px solid ${T.borderHi}`,
  borderRadius: 12,
  padding:      "10px 14px",
  color:        T.textPri,
  fontSize:     12,
  boxShadow:    "0 12px 40px rgba(0,0,0,.7)",
  lineHeight:   1.6,
};