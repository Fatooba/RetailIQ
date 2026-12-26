"""
analytics_routes.py  ·  RetailIQ  ·  Visualization-First Analytics Engine
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Every detected business question resolves to a chart specification:

  {
    "chartType": "pie" | "bar" | "line" | "scatter",
    "title":     str,
    "description": str,     ← one-sentence supporting insight
    "xKey":      str | None, ← field name for x-axis / label
    "yKey":      str | None, ← field name for y-axis / value
    "data":      list[dict], ← ready to pass to Recharts / Chart.js
    "meta":      dict,       ← extras (color hints, secondary series, etc.)
  }

Chart-type selection rules
──────────────────────────
  pie     → composition / part-of-whole  (≤ 8 categories, part of 100 %)
  bar     → rankings, comparisons, distributions  (ordinal or nominal x-axis)
  line    → time series, trends  (datetime x-axis)
  scatter → relationships / correlations  (numeric x + numeric y)

Bug fixes applied (2025-07):
  FIX-1  Numeric columns (Sales, Profit) were misclassified as "id" because
         the id-reclassification block ran on kind=="numeric" too.
         The high-cardinality u_ratio > 0.95 guard is now ONLY applied when
         kind == "text" so continuous numeric columns are never demoted to id.

  FIX-2  After the cleaning pipeline, string columns have dtype "str" (not
         "object" or pandas StringDtype).  The old checks
             s.dtype == object
             str(s.dtype).startswith("string")
         both evaluate to False for dtype "str", so the categorical-vs-text
         branch was never reached.  Replaced with
             pd.api.types.is_object_dtype(s) or pd.api.types.is_string_dtype(s)
         which correctly matches object, string, and str dtypes.

  FIX-3  Numeric columns whose names look like IDs (Row ID, Postal Code) are
         excluded from chart axes via an explicit keyword blocklist so they
         never appear as a y-axis metric.
"""

from flask import Blueprint, request, jsonify
from middleware.auth_middleware import require_jwt
from config import get_db
from bson import ObjectId
import pandas as pd
import numpy as np

analytics_bp = Blueprint("analytics", __name__)


# ═════════════════════════════════════════════════════════════════════════════
# HELPERS
# ═════════════════════════════════════════════════════════════════════════════

def load_df(dataset_id, user_id):
    db = get_db()
    cleaned = db.cleaned_data.find_one({"dataset_id": dataset_id, "user_id": user_id})
    if cleaned:
        df = pd.DataFrame(cleaned["rows"]).replace("", pd.NA)
        return df, "cleaned"
    raw = db.raw_data.find_one({"dataset_id": dataset_id, "user_id": user_id})
    if raw:
        df = pd.DataFrame(raw["rows"]).replace("NULL", pd.NA).replace("", pd.NA)
        return df, "raw"
    return None, None


def safe(v, decimals=2):
    try:
        if v is None or (isinstance(v, float) and np.isnan(v)):
            return None
        return round(float(v), decimals)
    except Exception:
        return None


def si(v):
    try:
        return int(v)
    except Exception:
        return None


def _pct(part, total):
    try:
        return safe(part / total * 100, 1) if total else None
    except Exception:
        return None


def human_label(col):
    if not col:
        return col
    return col.lstrip("_").replace("_", " ").strip().title()


def fmt_value(v):
    """Human-readable number for chart tooltips."""
    if v is None:
        return "—"
    av = abs(v)
    if av >= 1_000_000:
        return f"{v / 1_000_000:.2f}M"
    if av >= 1_000:
        return f"{v / 1_000:.1f}K"
    return f"{v:.2f}" if v % 1 != 0 else str(int(v))


# ─── Keyword blocklist: numeric columns whose names suggest they are IDs ───
# These are excluded from chart y-axes even though they are numeric.
_NUMERIC_ID_KEYWORDS = [
    "rowid", "row_id", "postalcode", "postal_code", "zipcode", "zip",
    "orderid", "order_id", "invoiceid", "invoice_id",
]

def _is_numeric_id_col(col: str) -> bool:
    """Return True if a numeric column is an identifier, not a metric."""
    cl = col.lower().replace(" ", "").replace("_", "")
    return any(kw.replace("_", "") in cl for kw in _NUMERIC_ID_KEYWORDS)


def _is_str_like(series: pd.Series) -> bool:
    """
    FIX-2: Return True for object, pandas StringDtype, and bare Python str dtype.
    The cleaning pipeline's .map() call converts StringDtype → bare "str" dtype,
    which is not caught by `dtype == object` or `str(dtype).startswith('string')`.
    pd.api.types helpers correctly handle all three cases.
    """
    return pd.api.types.is_object_dtype(series) or pd.api.types.is_string_dtype(series)


# ═════════════════════════════════════════════════════════════════════════════
# COLUMN DETECTION
# ═════════════════════════════════════════════════════════════════════════════

def detect_columns(df):
    kinds = {}
    n = len(df)

    for col in df.columns:
        s = df[col]
        cl = col.lower().replace(" ", "").replace("_", "")
        kind = "text"
        n_uniq = int(s.nunique(dropna=True))
        u_ratio = n_uniq / max(n, 1)

        # ── datetime ──────────────────────────────────────────────────────
        if s.dtype.kind == "M":
            valid = s.dropna()
            if len(valid) and ((valid.dt.year >= 1990) & (valid.dt.year <= 2100)).mean() > 0.4:
                kind = "datetime"
        elif any(k in cl for k in ["date", "time", "day", "month", "year"]):
            try:
                c = pd.to_datetime(s, errors="coerce")
                valid = c.dropna()
                if len(valid) and ((valid.dt.year >= 1990) & (valid.dt.year <= 2100)).mean() > 0.4:
                    df[col] = c.where((c.dt.year >= 1990) & (c.dt.year <= 2100))
                    kind = "datetime"
            except Exception:
                pass

        # ── numeric ───────────────────────────────────────────────────────
        if kind == "text":
            if pd.api.types.is_numeric_dtype(s):
                kind = "numeric"
            elif _is_str_like(s):  # FIX-2: robust dtype check
                tried = pd.to_numeric(s, errors="coerce")
                non_null = s.notna().sum()
                if non_null > 0 and tried.notna().sum() / non_null > 0.8:
                    df[col] = tried
                    kind = "numeric"

        # ── id detection ──────────────────────────────────────────────────
        # FIX-1: only reclassify text/string cols as id, never numeric ones.
        # Previously `if kind in ("numeric", "text")` caused continuous numeric
        # columns like Sales and Profit (u_ratio ≈ 1.0 with thousands of rows)
        # to be demoted to "id", removing them from all chart logic.
        if kind == "text":
            is_id_name = any(k in cl for k in ["id", "code", "no", "number", "key", "uuid", "sku", "invoice"])
            if (is_id_name and u_ratio > 0.6) or (u_ratio > 0.95 and n > 20):
                kind = "id"

        # ── categorical vs text ───────────────────────────────────────────
        if kind == "text" and _is_str_like(s):  # FIX-2: robust dtype check
            kind = "categorical" if u_ratio <= 0.5 else "text"

        # ── numeric_categorical ───────────────────────────────────────────
        if kind == "numeric" and 2 <= int(s.nunique(dropna=True)) <= 10:
            kind = "numeric_categorical"

        kinds[col] = kind

    groups = {
        "datetime": [c for c, k in kinds.items() if k == "datetime"],
        "numeric":  [c for c, k in kinds.items() if k == "numeric"],
        "numeric_categorical": [c for c, k in kinds.items() if k == "numeric_categorical"],
        "categorical": [c for c, k in kinds.items() if k == "categorical"],
        "id":   [c for c, k in kinds.items() if k == "id"],
        "text": [c for c, k in kinds.items() if k == "text"],
    }

    def find(cols, keywords):
        return [c for c in cols if any(k in c.lower().replace(" ", "").replace("_", "") for k in keywords)]

    roles = {
        "revenue":  find(groups["numeric"], ["totalspent","revenue","sales","total","amount","income","spent","linetotal"]),
        "profit":   find(groups["numeric"], ["profit","margin","earnings","gain","net"]),
        "quantity": find(groups["numeric"], ["qty","quantity","count","units","sold"]),
        "discount": find(groups["numeric"], ["discount","discountpct","off","reduction","rebate"]),
        "price":    find(groups["numeric"], ["unitprice","price","cost","rate"]),
        "product":  find(groups["categorical"], ["product","item","description","name","sku"]),
        "region":   find(groups["categorical"] + groups["id"], ["region","city","state","location","country","area","zone","branch","store"]),
        "payment":  find(groups["categorical"], ["payment","paymentmethod","paymenttype","modeofpayment","paytype"]),
        "customer": find(groups["categorical"] + groups["id"], ["customer","customerid","client","buyer","user","userid"]),
        "category": find(groups["categorical"], ["category","type","dept","department","segment","class","subcat","subcategory"]),
        "shipmode": find(groups["categorical"], ["ship","shipmode","shippingmode","delivery","courier"]),
    }

    return kinds, groups, roles


def pick_revenue_metric(df, groups, roles):
    qty_col   = roles["quantity"][0] if roles["quantity"] else None
    price_col = roles["price"][0]    if roles["price"]    else None

    if roles["revenue"]:
        return roles["revenue"][0], qty_col, price_col, False

    if qty_col and price_col:
        df["_revenue"] = (
            pd.to_numeric(df[qty_col],   errors="coerce") *
            pd.to_numeric(df[price_col], errors="coerce")
        )
        groups["numeric"].append("_revenue")
        return "_revenue", qty_col, price_col, True

    # FIX-3: exclude numeric-ID columns (Row ID, Postal Code, etc.) from metric selection
    metric_candidates = [
        c for c in groups["numeric"]
        if not c.startswith("_") and not _is_numeric_id_col(c)
    ]
    if metric_candidates:
        best = max(metric_candidates, key=lambda c: pd.to_numeric(df[c], errors="coerce").abs().sum())
        return best, qty_col, price_col, False

    return None, qty_col, price_col, False


# ═════════════════════════════════════════════════════════════════════════════
# CHART SPEC FACTORY
# ═════════════════════════════════════════════════════════════════════════════

def chart(chart_type, title, description, data,
          x_key=None, y_key=None, meta=None):
    """Return a canonical chart-spec dict."""
    return {
        "chartType":   chart_type,
        "title":       title,
        "description": description,
        "xKey":        x_key,
        "yKey":        y_key,
        "data":        data,
        "meta":        meta or {},
    }


# ═════════════════════════════════════════════════════════════════════════════
# PIE CHARTS — composition / part-of-whole
# ═════════════════════════════════════════════════════════════════════════════

def build_pie_charts(df, groups, roles, revenue_col, max_charts=6):
    """
    Returns pie-chart specs for every meaningful categorical dimension.
    Each slice: { "name": str, "value": float, "pct": float }
    """
    specs = []
    used  = set()

    candidates = []
    def _add(cols, q_template):
        for c in cols:
            if c not in used and c not in [x[0] for x in candidates]:
                candidates.append((c, q_template))

    _add(roles["category"], "How is {metric} distributed across {dim}?")
    _add(roles["region"],   "How is {metric} distributed by {dim}?")
    _add(roles["payment"],  "Which payment methods account for the most {metric}?")
    _add(roles["shipmode"], "How is {metric} split across shipping modes?")

    # Any remaining low-cardinality categoricals not already covered
    for c in groups["categorical"]:
        n_uniq = df[c].nunique(dropna=True)
        if 2 <= n_uniq <= 8 and c not in used and c not in [x[0] for x in candidates]:
            candidates.append((c, "How is {metric} distributed across {dim}?"))

    metric_label = human_label(revenue_col) if revenue_col else "Transactions"

    for col, q_tpl in candidates[:max_charts]:
        try:
            n_uniq = df[col].nunique(dropna=True)
            if n_uniq < 2 or n_uniq > 8:
                continue

            if revenue_col:
                tmp = df[[col, revenue_col]].copy()
                tmp["_m"] = pd.to_numeric(tmp[revenue_col], errors="coerce")
                g = tmp.groupby(col)["_m"].sum().reset_index()
                g.columns = ["name", "value"]
            else:
                g = df[col].value_counts().reset_index()
                g.columns = ["name", "value"]

            g = g.dropna(subset=["value"])
            g = g[g["value"] > 0].sort_values("value", ascending=False).head(8)
            if len(g) < 2:
                continue

            total = g["value"].sum()
            rows  = [
                {
                    "name":  str(r["name"]),
                    "value": safe(r["value"]),
                    "pct":   _pct(r["value"], total),
                }
                for _, r in g.iterrows()
            ]

            top      = rows[0]
            dim_lbl  = human_label(col)
            title    = q_tpl.replace("{metric}", metric_label).replace("{dim}", dim_lbl)
            desc     = (
                f"{top['name']} leads with {top['pct']}% of {metric_label.lower()} "
                f"(${fmt_value(top['value'])}). "
                + (f"Top 2 groups hold {rows[0]['pct'] + rows[1]['pct']:.0f}%."
                   if len(rows) >= 2 else "")
            )

            specs.append(chart(
                "pie", title, desc, rows,
                x_key="name", y_key="value",
                meta={
                    "column":       col,
                    "dimension":    dim_lbl,
                    "metricLabel":  metric_label,
                    "totalValue":   safe(total),
                    "dominantSlice": top["name"],
                    "dominantPct":  top["pct"],
                    "isConcentrated": (top["pct"] or 0) + (rows[1]["pct"] or 0 if len(rows) > 1 else 0) > 70,
                }
            ))
            used.add(col)

        except Exception:
            continue

    return specs


# ═════════════════════════════════════════════════════════════════════════════
# BAR CHARTS — rankings, comparisons, top-N
# ═════════════════════════════════════════════════════════════════════════════

def build_bar_charts(df, groups, roles, revenue_col, max_charts=10, top_n=10):
    """
    One bar chart per meaningful (numeric × categorical) pair.
    Each bar: { "name": str, "value": float, "pct": float }
    """
    specs = []

    PRIORITY_NUM = ["sales","revenue","profit","quantity","discount","amount","total","units","income"]
    def score_num(c):
        cl = c.lower().replace("_","")
        for i, k in enumerate(PRIORITY_NUM):
            if k in cl: return i
        return 99

    PRIORITY_CAT = ["subcategory","sub-category","subcat","category","state","city","region",
                    "segment","shipmode","ship mode","product","brand","type"]
    def score_cat(c):
        cl = c.lower().replace("_","").replace("-","").replace(" ","")
        for i, k in enumerate(PRIORITY_CAT):
            if k == cl or k in cl: return i
        return 99

    # FIX-3: exclude numeric-ID columns from bar chart y-axes
    numerics = sorted(
        [c for c in groups["numeric"] if not c.startswith("_") and not _is_numeric_id_col(c)],
        key=score_num
    )[:5]
    cats = sorted(
        [c for c in groups["categorical"] if 2 <= df[c].nunique(dropna=True) <= 50],
        key=score_cat
    )[:6]

    if not numerics or not cats:
        return specs

    seen = set()
    for num_col in numerics:
        for cat_col in cats:
            key = f"{num_col}×{cat_col}"
            if key in seen:
                continue
            seen.add(key)

            try:
                tmp  = df[[cat_col, num_col]].copy()
                tmp["_m"] = pd.to_numeric(tmp[num_col], errors="coerce")
                g = tmp.groupby(cat_col)["_m"].agg(["sum","mean","count"]).reset_index()
                g.columns = [cat_col, "value", "avg", "count"]
                g = g.dropna(subset=["value"]).sort_values("value", ascending=False)
                g = g[g["value"] != 0]
                if len(g) < 2:
                    continue

                grand_total = g["value"].sum()
                rows = [
                    {
                        "name":  str(row[cat_col]),
                        "value": safe(row["value"]),
                        "avg":   safe(row["avg"]),
                        "count": si(row["count"]),
                        "pct":   _pct(row["value"], grand_total),
                    }
                    for _, row in g.head(top_n).iterrows()
                ]

                num_lbl = human_label(num_col)
                cat_lbl = human_label(cat_col)
                is_profit = any(k in num_col.lower() for k in ["profit","margin","gain"])
                is_sales  = any(k in num_col.lower() for k in ["sales","revenue","amount","total"])
                is_qty    = any(k in num_col.lower() for k in ["qty","quantity","units","sold"])
                is_disc   = any(k in num_col.lower() for k in ["discount"])

                if is_sales:    title = f"Which {cat_lbl} generates the most sales?"
                elif is_profit: title = f"Which {cat_lbl} is most profitable?"
                elif is_qty:    title = f"Which {cat_lbl} sells the most units?"
                elif is_disc:   title = f"How does discount vary by {cat_lbl}?"
                else:           title = f"{num_lbl} by {cat_lbl}"

                top = rows[0]
                desc = (
                    f"{top['name']} leads with {num_lbl.lower()} of "
                    f"${fmt_value(top['value'])} ({top['pct']}% of total). "
                    + (f"Bottom performer: {rows[-1]['name']} at ${fmt_value(rows[-1]['value'])}."
                       if len(rows) > 3 else "")
                )

                specs.append(chart(
                    "bar", title, desc, rows,
                    x_key="name", y_key="value",
                    meta={
                        "numericCol":    num_col,
                        "categoryCol":   cat_col,
                        "numericLabel":  num_lbl,
                        "categoryLabel": cat_col,
                        "grandTotal":    safe(grand_total),
                        "totalGroups":   int(df[cat_col].nunique(dropna=True)),
                        "isProfitLike":  is_profit,
                        "showAvg":       True,
                    }
                ))

                if len(specs) >= max_charts:
                    return specs

            except Exception:
                continue

    return specs


# ═════════════════════════════════════════════════════════════════════════════
# LINE CHARTS — time series / trends
# ═════════════════════════════════════════════════════════════════════════════

def build_line_charts(df, groups, revenue_col, max_series=4, max_points=36):
    """
    One line chart per meaningful numeric column that can be trended over time.
    Each point: { "date": str, "value": float }
    """
    if not groups["datetime"]:
        return []

    date_col = groups["datetime"][0]
    specs    = []

    PRIORITY_KW = ["sales","revenue","profit","quantity","amount","total","income","units","discount"]
    def score(c):
        cl = c.lower().replace("_","")
        for i, k in enumerate(PRIORITY_KW):
            if k in cl: return i
        return 99

    # FIX-3: exclude numeric-ID columns from line charts too
    numerics = sorted(
        [c for c in groups["numeric"] if not c.startswith("_") and not _is_numeric_id_col(c)],
        key=score
    )[:max_series]

    series_out = []

    for col in numerics:
        try:
            tmp = df[[date_col, col]].dropna(subset=[date_col]).copy()
            tmp["_m"] = pd.to_numeric(tmp[col], errors="coerce")
            tmp = tmp.dropna(subset=["_m"])
            if len(tmp) < 4:
                continue

            date_range = (tmp[date_col].max() - tmp[date_col].min()).days
            if date_range <= 90:
                tmp["_period"] = tmp[date_col].dt.date
                granularity = "daily"
            elif date_range <= 730:
                tmp["_period"] = tmp[date_col].dt.to_period("W").dt.start_time.dt.date
                granularity = "weekly"
            else:
                tmp["_period"] = tmp[date_col].dt.to_period("M").dt.start_time.dt.date
                granularity = "monthly"

            agg = tmp.groupby("_period")["_m"].sum().reset_index()
            agg.columns = ["date", "value"]
            agg = agg.sort_values("date")
            if len(agg) > max_points:
                agg = agg.tail(max_points)

            points = [{"date": str(r["date"]), "value": safe(r["value"])} for _, r in agg.iterrows()]

            monthly = tmp.copy()
            monthly["_month"] = tmp[date_col].dt.to_period("M")
            magg = monthly.groupby("_month")["_m"].sum().reset_index()
            magg["_month"] = magg["_month"].astype(str)
            magg = magg.sort_values("_month")

            overall_growth = None
            if len(magg) >= 2 and magg.iloc[0]["_m"]:
                overall_growth = safe(
                    (float(magg.iloc[-1]["_m"]) - float(magg.iloc[0]["_m"])) / float(magg.iloc[0]["_m"]) * 100, 1
                )

            verdict = (
                "growing"   if (overall_growth or 0) > 5  else
                "declining" if (overall_growth or 0) < -5 else
                "stable"
            )

            lbl = human_label(col)
            desc = (
                f"{lbl} is {verdict}. "
                + (f"Overall change: {'+' if (overall_growth or 0) >= 0 else ''}{overall_growth}% "
                   f"over {granularity} periods shown." if overall_growth is not None else "")
            )

            specs.append(chart(
                "line",
                f"{lbl} Over Time",
                desc,
                points,
                x_key="date",
                y_key="value",
                meta={
                    "column":           col,
                    "seriesLabel":      lbl,
                    "granularity":      granularity,
                    "overallGrowthPct": overall_growth,
                    "verdict":          verdict,
                }
            ))

            series_out.append({
                "label":       lbl,
                "column":      col,
                "points":      points,
                "growth":      overall_growth,
                "verdict":     verdict,
                "granularity": granularity,
            })

        except Exception:
            continue

    # Bonus: combined multi-series line chart
    if len(series_out) >= 2:
        combined = {}
        for s in series_out:
            for pt in s["points"]:
                combined.setdefault(pt["date"], {"date": pt["date"]})[s["label"]] = pt["value"]
        combined_rows = sorted(combined.values(), key=lambda r: r["date"])

        verdicts = ", ".join(f"{s['label']} {s['verdict']}" for s in series_out)
        specs.insert(0, chart(
            "line",
            "All Key Metrics Over Time",
            f"Combined trend view: {verdicts}.",
            combined_rows,
            x_key="date",
            y_key=None,
            meta={
                "multiSeries": True,
                "series": [
                    {"key": s["label"], "label": s["label"], "growth": s["growth"], "verdict": s["verdict"]}
                    for s in series_out
                ],
                "granularity": series_out[0]["granularity"] if series_out else "monthly",
            }
        ))

    return specs


# ═════════════════════════════════════════════════════════════════════════════
# SCATTER CHARTS — relationships / correlations
# ═════════════════════════════════════════════════════════════════════════════

def build_scatter_charts(df, groups, roles, max_pairs=4, max_points=400):
    """
    Scatter chart for every numeric pair with |r| ≥ 0.2.
    Each point: { "x": float, "y": float, "label": str (optional) }
    """
    # FIX-3: exclude numeric-ID columns from scatter axes
    numerics = [
        c for c in groups["numeric"]
        if not c.startswith("_") and not _is_numeric_id_col(c)
    ]
    if len(numerics) < 2:
        return []

    specs = []

    try:
        sub  = df[numerics].apply(pd.to_numeric, errors="coerce")
        corr = sub.corr()
    except Exception:
        return []

    seen = set()
    pairs = []
    for c1 in numerics:
        for c2 in numerics:
            if c1 == c2:
                continue
            key = tuple(sorted([c1, c2]))
            if key in seen:
                continue
            seen.add(key)
            try:
                v = float(corr.loc[c1, c2])
                if np.isnan(v) or abs(v) < 0.2:
                    continue
                pairs.append((abs(v), v, c1, c2))
            except Exception:
                continue

    pairs.sort(reverse=True)

    label_col = None
    for role in ["product", "customer"]:
        if roles.get(role):
            label_col = roles[role][0]
            break

    for _, r_val, c1, c2 in pairs[:max_pairs]:
        try:
            tmp = df[[c1, c2]].copy()
            if label_col and label_col in df.columns:
                tmp["_lbl"] = df[label_col].astype(str)
            tmp["_x"] = pd.to_numeric(tmp[c1], errors="coerce")
            tmp["_y"] = pd.to_numeric(tmp[c2], errors="coerce")
            tmp = tmp.dropna(subset=["_x","_y"])

            if len(tmp) > max_points:
                tmp = tmp.sample(max_points, random_state=42)

            rows = []
            for _, row in tmp.iterrows():
                pt = {"x": safe(row["_x"]), "y": safe(row["_y"])}
                if "_lbl" in tmp.columns:
                    pt["label"] = str(row["_lbl"])
                rows.append(pt)

            l1, l2 = human_label(c1), human_label(c2)
            direction = "positive" if r_val > 0 else "negative"
            strength  = "strong" if abs(r_val) > 0.6 else "moderate" if abs(r_val) > 0.35 else "weak"

            if r_val > 0:
                desc = f"When {l1.lower()} is higher, {l2.lower()} also tends to be higher. ({strength}, r={safe(r_val,3)})"
            else:
                desc = f"When {l1.lower()} is higher, {l2.lower()} tends to be lower. ({strength}, r={safe(r_val,3)})"

            specs.append(chart(
                "scatter",
                f"{l1} vs {l2}",
                desc,
                rows,
                x_key="x",
                y_key="y",
                meta={
                    "col1":        c1,
                    "col2":        c2,
                    "label1":      l1,
                    "label2":      l2,
                    "correlation": safe(r_val, 3),
                    "direction":   direction,
                    "strength":    strength,
                    "hasLabel":    label_col is not None,
                }
            ))

        except Exception:
            continue

    return specs


# ═════════════════════════════════════════════════════════════════════════════
# KPI CARDS
# ═════════════════════════════════════════════════════════════════════════════

def build_kpis(df, groups, roles, revenue_col, qty_col):
    kpis = [{"label": "Total Records", "value": si(len(df)), "format": "number", "icon": "receipt"}]

    if revenue_col:
        s = pd.to_numeric(df[revenue_col], errors="coerce")
        kpis.append({"label": "Total Revenue",       "value": safe(s.sum()),  "format": "currency", "icon": "trending_up"})
        kpis.append({"label": "Average Order Value", "value": safe(s.mean()), "format": "currency", "icon": "target"})
    else:
        kpis += [{"label": "—", "value": None, "format": "number", "icon": "target"}] * 2

    if qty_col:
        s = pd.to_numeric(df[qty_col], errors="coerce")
        kpis.append({"label": "Units Sold",       "value": si(s.sum()), "format": "number", "icon": "package"})
    elif roles.get("profit") and roles["profit"]:
        s = pd.to_numeric(df[roles["profit"][0]], errors="coerce")
        kpis.append({"label": "Total Profit",     "value": safe(s.sum()), "format": "currency", "icon": "dollar"})
    elif roles["customer"]:
        kpis.append({"label": "Unique Customers", "value": si(df[roles["customer"][0]].nunique()), "format": "number", "icon": "users"})
    else:
        kpis.append({"label": "—", "value": None, "format": "number", "icon": "target"})

    return kpis[:4]


# ═════════════════════════════════════════════════════════════════════════════
# ANOMALY FLAGS
# ═════════════════════════════════════════════════════════════════════════════

def build_anomalies(df, groups, revenue_col, line_charts):
    flags = []

    if revenue_col:
        try:
            s = pd.to_numeric(df[revenue_col], errors="coerce").dropna()
            if len(s) >= 8:
                q1, q3 = s.quantile(0.25), s.quantile(0.75)
                iqr = q3 - q1
                if iqr > 0:
                    upper = q3 + 1.5 * iqr
                    high  = s[s > upper]
                    if len(high) > 0:
                        flags.append({
                            "severity": "info",
                            "title":    f"{len(high)} unusually large transaction(s)",
                            "body":     (
                                f"{len(high)} value(s) in {human_label(revenue_col)} exceed "
                                f"${fmt_value(upper)} (IQR upper fence). "
                                f"Largest: ${fmt_value(high.max())}. Worth reviewing for data quality or standout sales."
                            ),
                        })
        except Exception:
            pass

    for lc in line_charts:
        if lc.get("meta", {}).get("multiSeries"):
            continue
        growth = lc.get("meta", {}).get("overallGrowthPct")
        if growth is not None and abs(growth) > 40:
            direction = "spike" if growth > 0 else "drop"
            flags.append({
                "severity": "warning" if direction == "drop" else "success",
                "title":    f"Significant {direction}: {lc['title']}",
                "body":     (
                    f"{lc['meta']['seriesLabel']} {'increased' if growth > 0 else 'decreased'} "
                    f"by {abs(growth)}% across the observed period. "
                    + ("Worth investigating the cause." if direction == "drop"
                       else "Consider what drove this and replicate it.")
                ),
            })

    return flags[:5]


# ═════════════════════════════════════════════════════════════════════════════
# MAIN ROUTE
# ═════════════════════════════════════════════════════════════════════════════

@analytics_bp.route("/api/analytics/<dataset_id>", methods=["GET"])
@require_jwt
def get_analytics(current_user, dataset_id):
    try:
        db  = get_db()
        uid = str(current_user["_id"])
        ds  = db.datasets.find_one({"_id": ObjectId(dataset_id), "user_id": uid})
        if not ds:
            return jsonify({"error": "Dataset not found"}), 404

        df, source = load_df(dataset_id, uid)
        if df is None:
            return jsonify({"error": "No data found. Upload and clean a dataset first."}), 404

        kinds, groups, roles = detect_columns(df)
        revenue_col, qty_col, price_col, is_computed = pick_revenue_metric(df, groups, roles)

        # ── Build chart specs ────────────────────────────────────────────────
        pie_charts     = build_pie_charts(df, groups, roles, revenue_col)
        bar_charts     = build_bar_charts(df, groups, roles, revenue_col)
        line_charts    = build_line_charts(df, groups, revenue_col)
        scatter_charts = build_scatter_charts(df, groups, roles)

        # ── Supporting data ──────────────────────────────────────────────────
        kpis      = build_kpis(df, groups, roles, revenue_col, qty_col)
        anomalies = build_anomalies(df, groups, revenue_col, line_charts)

        # Order: line (trends first) → pie (composition) → bar (rankings) → scatter
        all_charts = line_charts + pie_charts + bar_charts + scatter_charts

        available_sections = {
            "line":      len(line_charts) > 0,
            "pie":       len(pie_charts) > 0,
            "bar":       len(bar_charts) > 0,
            "scatter":   len(scatter_charts) > 0,
            "anomalies": len(anomalies) > 0,
        }

        return jsonify({
            # ── Dataset metadata ─────────────────────────────────────────────
            "datasetId":     dataset_id,
            "filename":      ds["filename"],
            "dataSource":    source,
            "rowCount":      len(df),
            "colCount":      len(df.columns),
            "revenueColumn": human_label(revenue_col) if revenue_col else None,

            # ── KPI headline numbers ─────────────────────────────────────────
            "kpis": kpis,

            # ── Primary visualization-first payload ──────────────────────────
            "charts": all_charts,

            # Grouped by type for pages that want type-sections
            "lineCharts":    line_charts,
            "pieCharts":     pie_charts,
            "barCharts":     bar_charts,
            "scatterCharts": scatter_charts,

            # ── Supporting text ──────────────────────────────────────────────
            "anomalies":         anomalies,
            "availableSections": available_sections,
        })

    except Exception as e:
        import traceback; traceback.print_exc()
        return jsonify({"error": str(e)}), 500


@analytics_bp.route("/api/analytics/datasets", methods=["GET"])
@require_jwt
def get_analytics_datasets(current_user):
    db  = get_db()
    uid = str(current_user["_id"])
    datasets = list(
        db.datasets.find(
            {"user_id": uid},
            {"_id": 1, "filename": 1, "rows": 1, "cols": 1, "status": 1, "uploaded_at": 1}
        ).sort("uploaded_at", -1)
    )
    for d in datasets:
        d["_id"] = str(d["_id"])
        d["has_cleaned"] = db.cleaned_data.find_one({"dataset_id": d["_id"]}) is not None
    return jsonify({"datasets": datasets})