# RetailIQ sales forecasting

Open Forecasting, choose a cleaned dataset, and select 1, 3, 6, or 12 future months. Forecasts are generated on demand; no database migration is needed. Restart the backend after updating.

The date and sales fields are detected automatically. Use the selectors to override them, especially when the dataset contains multiple dates or financial measures. Sales values retain the units of the selected column. At least six calendar months are required.

Monthly totals are forecast using a last-month baseline, recent three-month average, learned linear trend regression, and a seasonal baseline when sufficient training history exists. Earlier rolling one-month validation errors select the model. A separate final chronological holdout (one to three months) reports MAE, RMSE, WAPE, and baseline MAE. The selected model is refitted on all history for future predictions. A simple baseline can win; no fixed accuracy percentage is claimed.

Missing calendar months are rejected unless the user explicitly confirms that they represent zero sales. Invalid dated/numeric rows are excluded and counted. The first and last recorded months may be partial and should be checked. Negative net sales are supported; predictions are constrained to nonnegative values only when the entire history is nonnegative.

The shaded forecast range uses 1.96 times the larger of validation and holdout RMS error, widened by the square root of the forecast step. It is an approximate error-based range, not a calibrated confidence interval. Perfect historical fits can produce zero-width ranges and do not imply certain future sales. Longer horizons than the holdout remain unverified.

## API

GET /api/forecast/<dataset_id>?horizon=3&date_column=Order%20Date&sales_column=Sales&missing_months=error

Requires the existing Bearer JWT and a cleaned dataset belonging to that user. Optional column parameters override detection. missing_months accepts error (default) or zero. Responses contain history, forecast, model, evaluation, warnings, selected columns, and dataset metadata. Forecast rows contain ds, yhat, lower, and upper. The screen supports CSV download.

## Verification

From retailiq-backend, run:

    ..\.venv\Scripts\python.exe -m unittest discover -s tests -v

From my-retail, run:

    npm run build
    npx eslint src/pages/Forecasting.jsx

Tests use an isolated Flask app with a mocked database and signed JWTs. They cover trend/constant/zero/negative sales, aggregation, missing records, holdout separation, column overrides, invalid inputs, authentication, and user-scoped queries. Live Firebase/MongoDB and browser interactions require a configured local deployment.
