import re
from datetime import datetime

import numpy as np
import pandas as pd


MISSING_MARKERS = {
    "",
    " ",
    "null",
    "none",
    "n/a",
    "na",
    "nan",
    "?",
    "*",
    "---",
}

NUMERIC_KEYWORDS = {
    "revenue": ["revenue", "sales", "amount", "total", "income", "spent", "gross", "net", "value"],
    "quantity": ["qty", "quantity", "units", "count", "sold", "stock"],
    "price": ["price", "cost", "rate", "mrp", "unitprice", "unit_price"],
}

SEMANTIC_KEYWORDS = {
    "category": ["category", "department", "dept", "segment", "class", "type"],
    "product": ["product", "item", "sku", "barcode", "description", "name"],
    "customer": ["customer", "client", "buyer", "member", "user"],
    "region": ["region", "city", "state", "country", "area", "zone", "branch", "store", "location"],
}


def _clean_name(value):
    return re.sub(r"[^a-z0-9]", "", str(value).lower())


def _matches(col, keywords):
    normalized = _clean_name(col)
    return any(_clean_name(word) in normalized for word in keywords)


def _safe_pct(part, total):
    return round((part / total) * 100, 2) if total else 0.0


def _quality_category(score):
    if score >= 90:
        return "Excellent"
    if score >= 75:
        return "Good"
    if score >= 60:
        return "Fair"
    return "Poor"


def standardize_missing_values(df):
    """Convert common missing-value spellings to pd.NA before any other cleaning."""
    cleaned = df.copy()
    replacements = 0

    for col in cleaned.columns:
        if not (pd.api.types.is_object_dtype(cleaned[col]) or pd.api.types.is_string_dtype(cleaned[col])):
            continue

        before = int(cleaned[col].isna().sum())
        text = cleaned[col].astype("string")
        stripped = text.str.strip()
        missing_mask = stripped.str.lower().isin(MISSING_MARKERS) | stripped.isna()
        cleaned.loc[missing_mask, col] = pd.NA
        after = int(cleaned[col].isna().sum())
        replacements += max(0, after - before)

    return cleaned, replacements


def _standardize_text_value(value, title_case=True):
    if pd.isna(value):
        return pd.NA

    text = str(value)
    text = re.sub(r"[\x00-\x1f\x7f-\x9f]+", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    if not text:
        return pd.NA

    if title_case:
        return text.title()
    return text


def clean_text_columns(df, profile=None):
    cleaned = df.copy()
    changes = {}

    for col in cleaned.columns:
        if not (pd.api.types.is_object_dtype(cleaned[col]) or pd.api.types.is_string_dtype(cleaned[col])):
            continue

        original = cleaned[col].copy()
        unique_ratio = cleaned[col].nunique(dropna=True) / max(len(cleaned), 1)
        semantic_category = any(_matches(col, words) for words in SEMANTIC_KEYWORDS.values())
        title_case = unique_ratio <= 0.6 or semantic_category

        cleaned[col] = cleaned[col].map(lambda value: _standardize_text_value(value, title_case=title_case))
        changed = int((original.fillna("<NA>") != cleaned[col].fillna("<NA>")).sum())
        if changed:
            changes[col] = changed

    return cleaned, changes


def _numeric_candidate(series):
    if pd.api.types.is_numeric_dtype(series):
        return series, 1.0

    text = series.astype("string").str.strip()
    text = text.str.replace(r"[\$,£€₹,%]", "", regex=True)
    text = text.str.replace(",", "", regex=False)
    converted = pd.to_numeric(text, errors="coerce")
    non_null = int(series.notna().sum())
    confidence = float(converted.notna().sum() / non_null) if non_null else 0.0
    return converted, confidence


def _date_candidate(series):
    if pd.api.types.is_datetime64_any_dtype(series):
        return pd.to_datetime(series, errors="coerce"), 1.0

    converted = pd.to_datetime(series, errors="coerce")
    non_null = int(series.notna().sum())
    confidence = float(converted.notna().sum() / non_null) if non_null else 0.0
    return converted, confidence


def detect_column_roles(df):
    roles = {
        "revenue": [],
        "quantity": [],
        "price": [],
        "category": [],
        "product": [],
        "customer": [],
        "region": [],
    }

    for col in df.columns:
        for role, keywords in {**NUMERIC_KEYWORDS, **SEMANTIC_KEYWORDS}.items():
            if _matches(col, keywords):
                roles[role].append(col)

    return roles


def detect_and_correct_types(df, confidence_threshold=0.85, user_fix_types=None):
    """
    Detect columns that need type correction (text -> numeric / datetime) and
    apply the correction.

    IMPORTANT: `type_issues` and `conversions` must only ever contain columns
    that genuinely needed fixing. A column that is *already* numeric will
    trivially satisfy the numeric-confidence checks below (confidence == 1.0),
    so we explicitly track `was_already_numeric` and skip flagging/logging for
    those columns. Without this guard, already-clean numeric columns (e.g.
    Row ID, Sales, Quantity) get permanently re-flagged as "type issues" on
    every single scan, even after cleaning, which is what caused the stuck
    6-column type-issue bug.
    """
    corrected = df.copy()
    conversions = []
    warnings = []
    type_issues = []
    user_fix_types = set(user_fix_types or [])

    for col in corrected.columns:
        series = corrected[col]
        non_null = int(series.notna().sum())
        if non_null == 0:
            continue

        was_already_numeric = pd.api.types.is_numeric_dtype(series)

        name_date_hint = _matches(col, ["date", "time", "day", "month", "year"])
        name_numeric_hint = any(_matches(col, words) for words in NUMERIC_KEYWORDS.values())
        date_values = None
        date_conf = 0.0
        if pd.api.types.is_datetime64_any_dtype(series) or name_date_hint:
            date_values, date_conf = _date_candidate(series)
        numeric_values, numeric_conf = _numeric_candidate(series)

        if pd.api.types.is_datetime64_any_dtype(series) or (name_date_hint and date_conf >= 0.4):
            corrected[col] = date_values
            conversions.append({"column": col, "from": str(series.dtype), "to": "datetime", "confidence": round(date_conf, 3)})
            if name_date_hint and date_conf < 0.7:
                warnings.append(f"Column '{col}' was converted to dates, but some records contain corrupted or ambiguous date values.")
            continue

        if (
            col in user_fix_types
            or numeric_conf >= confidence_threshold
            or (name_numeric_hint and numeric_conf >= 0.65)
        ) and numeric_conf >= 0.6:
            corrected[col] = numeric_values
            if not was_already_numeric:
                conversions.append({"column": col, "from": str(series.dtype), "to": "numeric", "confidence": round(numeric_conf, 3)})
                type_issues.append(col)
            continue

        if 0.55 <= numeric_conf < confidence_threshold and pd.api.types.is_object_dtype(series):
            warnings.append(f"Column '{col}' may contain numbers but conversion confidence is only {numeric_conf:.0%}.")
            type_issues.append(col)
        elif name_date_hint and 0 < date_conf < 0.7:
            warnings.append(f"Column '{col}' looks date-related but contains ambiguous or invalid date values.")

    return corrected, conversions, warnings, type_issues


def classify_columns(df):
    numeric_cols = []
    categorical_cols = []
    datetime_cols = []
    id_cols = []

    for col in df.columns:
        series = df[col]
        unique_count = int(series.nunique(dropna=True))
        unique_ratio = unique_count / max(len(df), 1)
        normalized = _clean_name(col)

        if pd.api.types.is_datetime64_any_dtype(series):
            datetime_cols.append(col)
        elif pd.api.types.is_numeric_dtype(series):
            numeric_cols.append(col)
        elif unique_ratio <= 0.5 or any(_matches(col, words) for words in SEMANTIC_KEYWORDS.values()):
            categorical_cols.append(col)

        if (
            any(token in normalized for token in ["id", "code", "sku", "barcode", "invoice", "orderno", "number", "key"])
            and unique_ratio > 0.6
        ) or (len(df) >= 20 and unique_ratio > 0.95):
            id_cols.append(col)

    return {
        "numeric_columns": numeric_cols,
        "categorical_columns": [col for col in categorical_cols if col not in id_cols],
        "datetime_columns": datetime_cols,
        "potential_id_columns": list(dict.fromkeys(id_cols)),
    }


def validate_dates(df, future_days=1):
    report = {}
    now = pd.Timestamp(datetime.utcnow()).tz_localize(None)
    future_cutoff = now + pd.Timedelta(days=future_days)

    for col in df.columns:
        if not pd.api.types.is_datetime64_any_dtype(df[col]):
            continue

        series = pd.to_datetime(df[col], errors="coerce")
        invalid = int(series.isna().sum())
        impossible = int(((series.dt.year < 1900) | (series.dt.year > 2200)).fillna(False).sum())
        future = int((series > future_cutoff).fillna(False).sum())

        report[col] = {
            "invalid_dates": invalid,
            "impossible_dates": impossible,
            "future_dates": future,
            "valid_dates": int(series.notna().sum()),
        }

    return report


def detect_outliers(df):
    report = {}

    for col in df.columns:
        if not pd.api.types.is_numeric_dtype(df[col]):
            continue

        series = pd.to_numeric(df[col], errors="coerce").dropna()
        if len(series) < 4:
            continue

        q1 = series.quantile(0.25)
        q3 = series.quantile(0.75)
        iqr = q3 - q1
        iqr_mask = pd.Series(False, index=df.index)
        if iqr > 0:
            lower = q1 - 1.5 * iqr
            upper = q3 + 1.5 * iqr
            iqr_mask = (pd.to_numeric(df[col], errors="coerce") < lower) | (pd.to_numeric(df[col], errors="coerce") > upper)

        std = series.std()
        z_mask = pd.Series(False, index=df.index)
        if std and not np.isnan(std):
            z_scores = (pd.to_numeric(df[col], errors="coerce") - series.mean()) / std
            z_mask = z_scores.abs() > 3

        combined = (iqr_mask | z_mask).fillna(False)
        count = int(combined.sum())
        report[col] = {
            "iqr_outliers": int(iqr_mask.fillna(False).sum()),
            "z_score_outliers": int(z_mask.fillna(False).sum()),
            "total_outliers": count,
            "outlier_percentage": _safe_pct(count, len(df)),
            "flagged_record_indices": [int(i) for i in combined[combined].index[:100]],
        }

    return report


def validate_business_rules(df, roles=None):
    roles = roles or detect_column_roles(df)
    violations = []

    checks = [
        ("revenue", "Revenue cannot be negative"),
        ("quantity", "Quantity cannot be negative"),
        ("price", "Price cannot be negative"),
    ]

    for role, message in checks:
        for col in roles.get(role, []):
            if col not in df.columns:
                continue
            numeric = pd.to_numeric(df[col], errors="coerce")
            mask = numeric < 0
            count = int(mask.fillna(False).sum())
            if count:
                violations.append({
                    "column": col,
                    "rule": message,
                    "violations": count,
                    "record_indices": [int(i) for i in mask[mask].index[:100]],
                })

    future_cutoff = pd.Timestamp(datetime.utcnow()).tz_localize(None) + pd.Timedelta(days=1)
    for col in df.columns:
        if pd.api.types.is_datetime64_any_dtype(df[col]) and _matches(col, ["order", "sale", "transaction", "date"]):
            series = pd.to_datetime(df[col], errors="coerce")
            mask = series > future_cutoff
            count = int(mask.fillna(False).sum())
            if count:
                violations.append({
                    "column": col,
                    "rule": "Order dates cannot be in unrealistic future periods",
                    "violations": count,
                    "record_indices": [int(i) for i in mask[mask].index[:100]],
                })

    return violations


def build_profile(df, type_warnings=None, date_report=None, outliers=None, business_violations=None):
    missing = df.isna().sum()
    classifications = classify_columns(df)
    roles = detect_column_roles(df)
    duplicate_rows = int(df.duplicated().sum())
    total_rows = int(len(df))

    missing_by_column = {
        col: {
            "count": int(count),
            "percentage": _safe_pct(int(count), total_rows),
        }
        for col, count in missing.items()
    }

    return {
        "total_rows": total_rows,
        "total_columns": int(len(df.columns)),
        "column_names": list(df.columns),
        "data_types": df.dtypes.astype(str).to_dict(),
        "missing_values": missing_by_column,
        "duplicate_rows": duplicate_rows,
        "unique_value_counts": {col: int(df[col].nunique(dropna=True)) for col in df.columns},
        **classifications,
        "potential_revenue_columns": roles["revenue"],
        "potential_quantity_columns": roles["quantity"],
        "potential_price_columns": roles["price"],
        "potential_category_columns": roles["category"],
        "potential_product_columns": roles["product"],
        "potential_customer_columns": roles["customer"],
        "potential_region_columns": roles["region"],
        "date_validation": date_report or {},
        "outlier_report": outliers or {},
        "business_rule_violations": business_violations or [],
        "warnings": type_warnings or [],
    }


def calculate_quality_score(df, profile, type_issue_count=0):
    rows = max(len(df), 1)
    cells = max(rows * max(len(df.columns), 1), 1)
    missing_cells = sum(item["count"] for item in profile["missing_values"].values())
    duplicate_rows = profile["duplicate_rows"]
    invalid_dates = sum(item.get("invalid_dates", 0) + item.get("future_dates", 0) for item in profile["date_validation"].values())
    outlier_count = sum(item.get("total_outliers", 0) for item in profile["outlier_report"].values())
    business_violations = sum(item.get("violations", 0) for item in profile["business_rule_violations"])

    penalties = {
        "missing_values": min(30, (missing_cells / cells) * 100),
        "duplicates": min(15, (duplicate_rows / rows) * 100),
        "invalid_dates": min(15, (invalid_dates / rows) * 100),
        "outliers": min(15, (outlier_count / rows) * 50),
        "type_inconsistencies": min(15, type_issue_count * 3),
        "business_rule_violations": min(20, (business_violations / rows) * 100),
    }

    score = max(0, round(100 - sum(penalties.values())))
    return {
        "score": score,
        "category": _quality_category(score),
        "penalties": {key: round(value, 2) for key, value in penalties.items()},
    }


def analytics_readiness(profile, quality_score, min_rows=10, min_score=60):
    warnings = []
    required_detected = {
        "numeric": bool(profile["numeric_columns"] or profile["potential_revenue_columns"] or profile["potential_price_columns"]),
        "dimension": bool(profile["categorical_columns"] or profile["potential_product_columns"] or profile["potential_region_columns"]),
        "date": bool(profile["datetime_columns"]),
    }

    if profile["total_rows"] < min_rows:
        warnings.append(f"Dataset has only {profile['total_rows']} rows; analytics may be unreliable.")
    if quality_score["score"] < min_score:
        warnings.append(f"Dataset quality score is {quality_score['score']}/100, below the recommended {min_score}/100.")
    if not required_detected["numeric"]:
        warnings.append("No reliable numeric metric was detected for KPIs or summaries.")
    if not required_detected["dimension"]:
        warnings.append("No reliable category, product, customer, or region dimension was detected.")

    return {
        "ready": not warnings,
        "required_columns_detected": required_detected,
        "sufficient_data_volume": profile["total_rows"] >= min_rows,
        "acceptable_quality_score": quality_score["score"] >= min_score,
        "warnings": warnings,
    }


def scan_issues(df):
    """
    Build a professional profiling report while preserving the legacy issue keys
    currently used by the frontend.

    NOTE on total_issues: this intentionally aggregates FIVE categories
    (missing values, duplicates, type issues, outliers, business rule
    violations). The current frontend only renders three of them (missing,
    duplicates, type). That's expected/by design, not a bug — total_issues
    will legitimately be larger than the sum of the three visible cards
    whenever outliers or business rule violations are present. If you want
    the displayed total to match the visible cards exactly, either surface
    the other two categories in the UI or compute a separate
    "displayed_issues" subtotal in the route layer.
    """
    standardized, missing_replacements = standardize_missing_values(df)
    typed, conversions, type_warnings, type_issues = detect_and_correct_types(standardized)
    text_cleaned, _ = clean_text_columns(typed)
    date_report = validate_dates(text_cleaned)
    outliers = detect_outliers(text_cleaned)
    business_violations = validate_business_rules(text_cleaned)
    profile = build_profile(text_cleaned, type_warnings, date_report, outliers, business_violations)
    quality = calculate_quality_score(text_cleaned, profile, type_issue_count=len(type_issues))
    readiness = analytics_readiness(profile, quality)

    missing_cols = {
        col: int(info["count"])
        for col, info in profile["missing_values"].items()
        if info["count"] > 0
    }

    total_issues = (
        sum(missing_cols.values())
        + profile["duplicate_rows"]
        + len(type_issues)
        + sum(item.get("total_outliers", 0) for item in outliers.values())
        + sum(item.get("violations", 0) for item in business_violations)
    )

    return {
        "missing_columns": missing_cols,
        "duplicate_rows": profile["duplicate_rows"],
        "type_issues": list(dict.fromkeys(type_issues)),
        "total_issues": int(total_issues),
        "profile": profile,
        "type_conversions_recommended": conversions,
        "missing_values_standardized": missing_replacements,
        "outliers": outliers,
        "business_rule_violations": business_violations,
        "quality_score": quality,
        "analytics_readiness": readiness,
        "warnings": list(dict.fromkeys(type_warnings + readiness["warnings"])),
    }


def _fill_missing(cleaned, col, strategy, user_value=None):
    null_count = int(cleaned[col].isna().sum())
    if null_count == 0:
        return cleaned, None

    if strategy == "drop":
        cleaned = cleaned.dropna(subset=[col])
        return cleaned, f"'{col}': dropped {null_count} rows with missing values"

    if strategy == "mean" and pd.api.types.is_numeric_dtype(cleaned[col]):
        val = round(float(cleaned[col].mean()), 4)
        cleaned[col] = cleaned[col].fillna(val)
        return cleaned, f"'{col}': filled {null_count} missing values with mean ({val})"

    if strategy == "median" and pd.api.types.is_numeric_dtype(cleaned[col]):
        val = round(float(cleaned[col].median()), 4)
        cleaned[col] = cleaned[col].fillna(val)
        return cleaned, f"'{col}': filled {null_count} missing values with median ({val})"

    if strategy == "mode":
        val = cleaned[col].mode(dropna=True)
        if not val.empty:
            cleaned[col] = cleaned[col].fillna(val.iloc[0])
            return cleaned, f"'{col}': filled {null_count} missing values with mode ({val.iloc[0]})"

    if strategy == "zero":
        cleaned[col] = cleaned[col].fillna(0)
        return cleaned, f"'{col}': filled {null_count} missing values with 0"

    if strategy == "unknown":
        cleaned[col] = cleaned[col].fillna("Unknown")
        return cleaned, f"'{col}': filled {null_count} missing values with Unknown"

    if strategy == "user_value":
        cleaned[col] = cleaned[col].fillna(user_value)
        return cleaned, f"'{col}': filled {null_count} missing values with user-defined value"

    if strategy == "empty":
        # If the column contains numeric data, fill with 0 instead of a blank string text
        if pd.api.types.is_numeric_dtype(cleaned[col]):
            cleaned[col] = cleaned[col].fillna(0)
            return cleaned, f"'{col}': numeric column filled with 0 instead of empty string"
        else:
            cleaned[col] = cleaned[col].fillna("")
            return cleaned, f"'{col}': filled {null_count} missing values with empty string"

    return cleaned, None


def clean(df, options):
    """
    Apply the RetailIQ cleaning pipeline.

    Supported options:
      drop_duplicates: bool
      missing_strategy: {"column": "drop|mean|median|mode|zero|empty|unknown|user_value"}
      user_values: {"column": any}
      fix_types: ["column"]
      missing_threshold: percentage number, default 40
    """
    options = options or {}
    cleaning_log = []
    warnings = []

    cleaned, standardized_count = standardize_missing_values(df)
    if standardized_count:
        cleaning_log.append(f"Standardized {standardized_count} missing-value markers to a unified null format")

    cleaned, conversions, type_warnings, type_issues = detect_and_correct_types(cleaned, user_fix_types=options.get("fix_types", []))
    warnings.extend(type_warnings)
    for conversion in conversions:
        cleaning_log.append(
            f"Converted '{conversion['column']}' to {conversion['to']} type "
            f"({int(conversion['confidence'] * 100)}% confidence)"
        )

    cleaned, text_changes = clean_text_columns(cleaned)
    for col, count in text_changes.items():
        cleaning_log.append(f"Standardized text values in '{col}' ({count} changed)")

    duplicate_total = int(cleaned.duplicated().sum())
    duplicates_removed = 0
    if options.get("drop_duplicates"):
        before = len(cleaned)
        cleaned = cleaned.drop_duplicates()
        duplicates_removed = before - len(cleaned)
        cleaning_log.append(f"Removed {duplicates_removed} exact duplicate rows")
    elif duplicate_total:
        cleaning_log.append(f"Retained {duplicate_total} exact duplicate rows for user review")

    missing_threshold = float(options.get("missing_threshold", 40))
    missing_strategy = options.get("missing_strategy", {})
    user_values = options.get("user_values", {})

    for col in cleaned.columns:
        missing_pct = _safe_pct(int(cleaned[col].isna().sum()), len(cleaned))
        if missing_pct > missing_threshold:
            warnings.append(
                f"Column '{col}' has {missing_pct}% missing values and should be reviewed before analytics."
            )

    for col, strategy in missing_strategy.items():
        if col not in cleaned.columns:
            continue
        cleaned, log_entry = _fill_missing(cleaned, col, strategy, user_values.get(col))
        if log_entry:
            cleaning_log.append(log_entry)

    date_report = validate_dates(cleaned)
    for col, item in date_report.items():
        if item["invalid_dates"] or item["future_dates"] or item["impossible_dates"]:
            warnings.append(
                f"Column '{col}' has {item['invalid_dates']} invalid, "
                f"{item['future_dates']} future, and {item['impossible_dates']} impossible date values."
            )

    outliers = detect_outliers(cleaned)
    for col, item in outliers.items():
        if item["total_outliers"]:
            cleaning_log.append(f"Flagged {item['total_outliers']} outliers in '{col}' for review")

    roles = detect_column_roles(cleaned)
    business_violations = validate_business_rules(cleaned, roles)
    for violation in business_violations:
        warnings.append(
            f"{violation['violations']} record(s) in '{violation['column']}' failed rule: {violation['rule']}."
        )

    profile = build_profile(cleaned, warnings, date_report, outliers, business_violations)
    quality = calculate_quality_score(cleaned, profile, type_issue_count=len(type_issues))
    readiness = analytics_readiness(profile, quality)
    warnings.extend(readiness["warnings"])

    report = {
        "profile": profile,
        "duplicate_management": {
            "exact_duplicates_found": duplicate_total,
            "duplicates_removed": int(duplicates_removed),
            "duplicates_retained": int(max(0, duplicate_total - duplicates_removed)),
        },
        "type_conversions": conversions,
        "outliers": outliers,
        "business_rule_violations": business_violations,
        "quality_score": quality,
        "analytics_readiness": readiness,
        "warnings": list(dict.fromkeys(warnings)),
        "audit_trail": cleaning_log,
    }

    return cleaned, cleaning_log, report


def dataframe_to_records(df, fill_value=None):
    """JSON/Mongo-friendly records with pd.NA, NaN and timestamps normalized."""
    safe_df = df.replace({np.nan: pd.NA})
    records = []
    for row in safe_df.to_dict(orient="records"):
        clean_row = {}
        for key, value in row.items():
            if pd.isna(value):
                clean_row[key] = fill_value
            elif isinstance(value, (pd.Timestamp, datetime)):
                clean_row[key] = value.isoformat()
            elif isinstance(value, (np.integer,)):
                clean_row[key] = int(value)
            elif isinstance(value, (np.floating,)):
                clean_row[key] = float(value)
            else:
                clean_row[key] = value
        records.append(clean_row)
    return records