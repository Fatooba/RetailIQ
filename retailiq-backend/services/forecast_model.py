"""
services/forecast_model.py

Preprocessing utilities for the RetailIQ Predictive Analytics module.

This module is responsible ONLY for transforming an already-cleaned
pandas DataFrame into a standardized time-series format suitable for
downstream forecasting models (e.g. Prophet, ARIMA, etc.) in later
stages of the project.

Responsibilities:
    - Detect the date column automatically.
    - Detect the sales/revenue column automatically.
    - Rename the detected columns to the standard ``ds`` / ``y`` schema.
    - Aggregate the data into monthly revenue totals.
    - Validate the resulting DataFrame before it is handed off to any
      forecasting engine.

This module deliberately has NO knowledge of Flask, MongoDB, or any
forecasting library. It is a pure, framework-agnostic data-preparation
layer that can be unit tested in isolation from the rest of the stack.
"""

import logging
from typing import List, Optional

import pandas as pd

logger = logging.getLogger(__name__)


class ForecastDataError(Exception):
    """Raised when the input DataFrame cannot be prepared or validated
    for forecasting."""


# Column-name hints used for automatic detection. These are matched
# case-insensitively against DataFrame column names. Order matters:
# earlier hints are treated as stronger signals.
_DATE_COLUMN_HINTS: List[str] = [
    "date", "order_date", "orderdate", "transaction_date", "sale_date",
    "invoice_date", "purchase_date", "day", "timestamp", "period",
]

_SALES_COLUMN_HINTS: List[str] = [
    "sales", "revenue", "total_sales", "total_revenue", "amount",
    "total_amount", "total", "price", "sale_amount", "net_sales",
    "gross_sales", "value",
]


def _find_column_by_hints(df: pd.DataFrame, hints: List[str]) -> Optional[str]:
    """Return the first column whose name matches one of the given hints.

    Matching is case-insensitive. Exact (whitespace-trimmed) matches are
    preferred over substring matches.

    Args:
        df: The DataFrame to search.
        hints: A list of lowercase substrings to match against column
            names, ordered from strongest to weakest signal.

    Returns:
        The matching column name, or ``None`` if no match is found.
    """
    lower_columns = {col: str(col).lower().strip() for col in df.columns}

    # Prefer exact matches first.
    for hint in hints:
        for original, lowered in lower_columns.items():
            if lowered == hint:
                return original

    # Fall back to substring matches.
    for hint in hints:
        for original, lowered in lower_columns.items():
            if hint in lowered:
                return original

    return None


def _detect_date_column(df: pd.DataFrame) -> str:
    """Automatically detect the date column in a DataFrame.

    Detection strategy (in order of precedence):
        1. A column already typed as ``datetime64``.
        2. A column name matching known date-related hints.
        3. Any object/string column where at least 80% of values parse
           successfully as dates.

    Args:
        df: The input DataFrame.

    Returns:
        The name of the detected date column.

    Raises:
        ForecastDataError: If no suitable date column can be found.
    """
    datetime_columns = [
        col for col in df.columns if pd.api.types.is_datetime64_any_dtype(df[col])
    ]
    if datetime_columns:
        logger.info("Detected date column by dtype: %s", datetime_columns[0])
        return datetime_columns[0]

    hinted_column = _find_column_by_hints(df, _DATE_COLUMN_HINTS)
    if hinted_column is not None:
        logger.info("Detected date column by name hint: %s", hinted_column)
        return hinted_column

    for col in df.columns:
        if df[col].dtype == object:
            parsed = pd.to_datetime(df[col], errors="coerce")
            success_ratio = parsed.notna().mean()
            if success_ratio >= 0.8:
                logger.info(
                    "Detected date column by parse success (%.0f%%): %s",
                    success_ratio * 100,
                    col,
                )
                return col

    raise ForecastDataError(
        "Unable to automatically detect a date column in the provided dataset."
    )


def _detect_sales_column(df: pd.DataFrame, date_column: str) -> str:
    """Automatically detect the sales/revenue column in a DataFrame.

    Detection strategy (in order of precedence):
        1. A column name matching known sales-related hints.
        2. The numeric column (excluding the date column) with the
           highest total sum, assuming it represents revenue.

    Args:
        df: The input DataFrame.
        date_column: The name of the already-detected date column, so
            it can be excluded from consideration.

    Returns:
        The name of the detected sales column.

    Raises:
        ForecastDataError: If no suitable numeric sales column can be
            found.
    """
    hinted_column = _find_column_by_hints(df, _SALES_COLUMN_HINTS)
    if hinted_column is not None and hinted_column != date_column:
        logger.info("Detected sales column by name hint: %s", hinted_column)
        return hinted_column

    numeric_columns = [
        col
        for col in df.select_dtypes(include="number").columns
        if col != date_column
    ]

    if not numeric_columns:
        raise ForecastDataError(
            "Unable to automatically detect a sales/revenue column in the "
            "provided dataset."
        )

    best_column = df[numeric_columns].sum(numeric_only=True).idxmax()
    logger.info("Detected sales column by highest numeric total: %s", best_column)
    return best_column


def prepare_forecast_data(df: pd.DataFrame) -> pd.DataFrame:
    """Transform a cleaned DataFrame into a standardized monthly
    time-series format ready for forecasting.

    Pipeline:
        1. Detect the date and sales columns.
        2. Rename them to ``ds`` and ``y`` respectively.
        3. Convert ``ds`` to datetime and ``y`` to numeric, coercing
           invalid values to NaT/NaN.
        4. Drop rows with missing ``ds`` or ``y`` values.
        5. Sort chronologically.
        6. Group by calendar month (month start) and sum ``y``.

    Args:
        df: The cleaned input DataFrame (as produced by
            ``services.data_cleaner`` and stored in ``db.cleaned_data``).

    Returns:
        A DataFrame with exactly two columns, ``ds`` and ``y``,
        aggregated to monthly granularity and sorted chronologically.

    Raises:
        ForecastDataError: If the input is invalid or cannot be
            transformed into a usable time series.
    """
    if df is None or not isinstance(df, pd.DataFrame):
        raise ForecastDataError("Input must be a valid pandas DataFrame.")

    if df.empty:
        raise ForecastDataError("Cannot prepare forecast data from an empty DataFrame.")

    working_df = df.copy()

    date_column = _detect_date_column(working_df)
    sales_column = _detect_sales_column(working_df, date_column)

    working_df = working_df.rename(columns={date_column: "ds", sales_column: "y"})
    working_df = working_df[["ds", "y"]]

    working_df["ds"] = pd.to_datetime(working_df["ds"], errors="coerce")
    working_df["y"] = pd.to_numeric(working_df["y"], errors="coerce")

    working_df = working_df.dropna(subset=["ds", "y"])

    if working_df.empty:
        raise ForecastDataError(
            "No valid rows remain after cleaning date/sales values."
        )

    working_df = working_df.sort_values("ds")

    monthly_df = (
        working_df
        .set_index("ds")
        .resample("MS")["y"]
        .sum()
        .reset_index()
    )

    monthly_df = monthly_df.sort_values("ds").reset_index(drop=True)

    logger.info(
        "Prepared forecast data: %d monthly data points (from %s to %s).",
        len(monthly_df),
        monthly_df["ds"].min(),
        monthly_df["ds"].max(),
    )

    return monthly_df


def validate_forecast_dataframe(df: pd.DataFrame) -> bool:
    """Validate that a DataFrame conforms to the expected forecast
    input schema.

    A valid forecast DataFrame must:
        - Be a non-empty pandas DataFrame.
        - Contain exactly the columns ``ds`` and ``y`` (order-independent).
        - Have ``ds`` values that are datetime-typed with no nulls.
        - Have ``y`` values that are numeric-typed with no nulls.
        - Contain at least two data points (required for any future
          time-series modeling).

    Args:
        df: The DataFrame to validate.

    Returns:
        ``True`` if the DataFrame is valid.

    Raises:
        ForecastDataError: If any validation rule fails, with a
            message describing the specific violation.
    """
    if df is None or not isinstance(df, pd.DataFrame):
        raise ForecastDataError("Validation failed: input is not a pandas DataFrame.")

    if df.empty:
        raise ForecastDataError("Validation failed: DataFrame is empty.")

    expected_columns = {"ds", "y"}
    actual_columns = set(df.columns)
    if actual_columns != expected_columns:
        raise ForecastDataError(
            f"Validation failed: expected columns {sorted(expected_columns)}, "
            f"got {sorted(actual_columns)}."
        )

    if df["ds"].isna().any():
        raise ForecastDataError("Validation failed: 'ds' column contains null values.")

    if df["y"].isna().any():
        raise ForecastDataError("Validation failed: 'y' column contains null values.")

    if not pd.api.types.is_datetime64_any_dtype(df["ds"]):
        raise ForecastDataError("Validation failed: 'ds' column is not datetime typed.")

    if not pd.api.types.is_numeric_dtype(df["y"]):
        raise ForecastDataError("Validation failed: 'y' column is not numeric typed.")

    if len(df) < 2:
        raise ForecastDataError(
            "Validation failed: at least 2 monthly data points are required "
            f"for forecasting, got {len(df)}."
        )

    logger.info("Forecast DataFrame validated successfully (%d rows).", len(df))
    return True