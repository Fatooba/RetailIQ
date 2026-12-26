"""Monthly forecasting with chronological model comparison and transparent errors."""
import numpy as np
import pandas as pd
from services.forecast_model import _detect_date_column, _find_column_by_hints, _SALES_COLUMN_HINTS, ForecastDataError

class ForecastServiceError(ValueError):
    pass

def _predict(values, steps, model):
    n = len(values)
    if model == 'Last observed month':
        return np.repeat(values[-1], steps)
    if model == 'Recent average':
        return np.repeat(np.mean(values[-3:]), steps)
    if model == 'Seasonal baseline':
        return np.array([values[n - 12 + i % 12] for i in range(steps)])
    # Least-squares regression learned only from the supplied training period.
    x = np.arange(n, dtype=float)
    coefficients = np.polyfit(x, values, 1)
    return np.polyval(coefficients, np.arange(n, n + steps))

def generate_forecast(frame, horizon=3, date_column=None, sales_column=None, missing_months='error'):
    if isinstance(horizon, bool) or not isinstance(horizon, int) or not 1 <= horizon <= 12:
        raise ForecastServiceError('Forecast horizon must be 1 to 12 months.')
    if missing_months not in ('error', 'zero'):
        raise ForecastServiceError('Choose whether missing months should be treated as zero sales.')
    if frame.empty:
        raise ForecastServiceError('The cleaned dataset is empty.')
    try:
        date_column = date_column or _detect_date_column(frame)
    except ForecastDataError as exc:
        raise ForecastServiceError(str(exc)) from exc
    sales_column = sales_column or _find_column_by_hints(frame, _SALES_COLUMN_HINTS)
    if date_column not in frame or sales_column not in frame or date_column == sales_column:
        raise ForecastServiceError('Select separate date and sales columns from your dataset.')
    if pd.api.types.is_numeric_dtype(frame[date_column]):
        raise ForecastServiceError('The selected date column contains numbers. Convert it to dates first.')
    dates = pd.to_datetime(frame[date_column], errors='coerce', format='mixed', utc=True).dt.tz_convert(None)
    sales = pd.to_numeric(frame[sales_column], errors='coerce')
    valid = dates.notna() & sales.notna() & np.isfinite(sales)
    excluded = int((~valid).sum())
    if not valid.any():
        raise ForecastServiceError('No valid dated sales records were found.')
    data = pd.DataFrame({'ds': dates[valid], 'y': sales[valid]})
    monthly = data.set_index('ds')['y'].resample('MS').sum(min_count=1)
    missing = int(monthly.isna().sum())
    if missing and missing_months == 'error':
        raise ForecastServiceError(f'{missing} months have no records. Confirm zero sales for missing months, or correct the dataset.')
    monthly = monthly.fillna(0)
    if len(monthly) < 6:
        raise ForecastServiceError('At least 6 months of history are required for forecasting and validation.')
    values = monthly.to_numpy(dtype=float)
    nonnegative = bool((values >= 0).all())
    # Earlier validation months select the model; the final holdout evaluates it independently.
    test_size = min(3, max(1, len(values) // 5))
    train_end = len(values) - test_size
    origins = range(max(3, train_end - 6), train_end)
    models = ['Last observed month', 'Recent average', 'Linear trend regression']
    if min(origins) >= 12:
        models.append('Seasonal baseline')
    scores = {}
    residuals = {}
    for model in models:
        errors = []
        for origin in origins:
            prediction = float(_predict(values[:origin], 1, model)[0])
            if nonnegative:
                prediction = max(0, prediction)
            errors.append(float(values[origin] - prediction))
        residuals[model] = errors
        scores[model] = float(np.mean(np.abs(errors)))
    selected = min(scores, key=scores.get)
    def predict(training, steps, model):
        result = _predict(training, steps, model)
        return np.maximum(result, 0) if nonnegative else result
    held_prediction = predict(values[:train_end], test_size, selected)
    baseline = predict(values[:train_end], test_size, 'Last observed month')
    actual = values[train_end:]
    errors = actual - held_prediction
    mae = float(np.mean(np.abs(errors)))
    rmse = float(np.sqrt(np.mean(errors ** 2)))
    denominator = float(np.sum(np.abs(actual)))
    wape = float(np.sum(np.abs(errors)) / denominator * 100) if denominator else None
    future = predict(values, horizon, selected)
    scale = max(rmse, float(np.sqrt(np.mean(np.square(residuals[selected])))))
    future_dates = pd.date_range(monthly.index[-1] + pd.offsets.MonthBegin(1), periods=horizon, freq='MS')
    forecast = []
    for i, (date, value) in enumerate(zip(future_dates, future)):
        width = 1.96 * scale * np.sqrt(i + 1)
        lower = max(0, value - width) if nonnegative else value - width
        forecast.append({'ds': date.strftime('%Y-%m-%d'), 'yhat': round(float(value), 2),
                         'lower': round(float(lower), 2), 'upper': round(float(value + width), 2)})
    warnings = ['The first and last recorded months may be incomplete; review their coverage.',
                'Ranges are approximate error-based estimates, not guaranteed confidence intervals.']
    if len(values) < 24:
        warnings.append('Less than two years of history: annual seasonality cannot be assessed reliably.')
    if excluded:
        warnings.append(f'{excluded} records with invalid dates or sales were excluded.')
    if missing:
        warnings.append(f'{missing} missing months were explicitly treated as zero sales.')
    if horizon > test_size:
        warnings.append('The forecast horizon exceeds the holdout evaluation period; longer-range accuracy is unverified.')
    baseline_mae = float(np.mean(np.abs(actual - baseline)))
    if mae > baseline_mae:
        warnings.append('The selected model performed worse than the last-month baseline on the final holdout.')
    history = [{'ds': d.strftime('%Y-%m-%d'), 'y': round(float(v), 2)} for d, v in monthly.items()]
    return {'history': history, 'forecast': forecast, 'model': selected, 'horizon': horizon,
            'date_column': date_column, 'sales_column': sales_column,
            'warnings': warnings, 'excluded_rows': excluded, 'missing_months': missing,
            'evaluation': {'mae': round(mae, 2), 'rmse': round(rmse, 2),
                'wape': round(wape, 2) if wape is not None else None,
                'baseline_mae': round(baseline_mae, 2), 'test_months': test_size,
                'selection_mae': {k: round(v, 2) for k, v in scores.items()},
                'holdout': [{'ds': monthly.index[train_end+i].strftime('%Y-%m-%d'),
                    'actual': round(float(a), 2), 'predicted': round(float(p), 2)}
                    for i, (a, p) in enumerate(zip(actual, held_prediction))]}}
