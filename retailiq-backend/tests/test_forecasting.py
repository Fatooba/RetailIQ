import os
import unittest
from unittest.mock import Mock, patch
import numpy as np
import pandas as pd
import jwt
from bson import ObjectId
from flask import Flask
from services.forecast_service import generate_forecast, ForecastServiceError
from routes.forecast_routes import forecast_bp


def dataset(values=None, months=24):
    if values is None:
        values = 100 + np.arange(months) * 10
    return pd.DataFrame({'Order Date': pd.date_range('2022-01-01', periods=len(values), freq='MS').strftime('%Y-%m-%d'), 'Sales': values})

class ForecastTests(unittest.TestCase):
    def test_trend_forecast_and_independent_holdout(self):
        result = generate_forecast(dataset(), 3)
        self.assertEqual(result['model'], 'Linear trend regression')
        self.assertEqual([r['yhat'] for r in result['forecast']], [340, 350, 360])
        self.assertEqual(result['forecast'][0]['ds'], '2024-01-01')
        self.assertEqual(result['evaluation']['mae'], 0)
        self.assertEqual(len(result['evaluation']['holdout']), 3)
        self.assertGreater(result['evaluation']['baseline_mae'], 0)

    def test_constant_and_zero_series(self):
        for value in (0, 50):
            result = generate_forecast(dataset([value] * 12), 12)
            self.assertTrue(all(row['yhat'] == value for row in result['forecast']))
            if value == 0:
                self.assertIsNone(result['evaluation']['wape'])

    def test_monthly_aggregation(self):
        frame = pd.concat([dataset(), dataset()], ignore_index=True)
        result = generate_forecast(frame)
        self.assertEqual(result['history'][0]['y'], 200)
        self.assertEqual(result['forecast'][0]['yhat'], 680)

    def test_missing_months_require_confirmation(self):
        frame = dataset().drop(4)
        with self.assertRaisesRegex(ForecastServiceError, 'no records'):
            generate_forecast(frame)
        result = generate_forecast(frame, missing_months='zero')
        self.assertEqual(result['missing_months'], 1)
        self.assertEqual(result['history'][4]['y'], 0)

    def test_invalid_rows_excluded_without_nonfinite_json(self):
        frame = dataset()
        frame.loc[len(frame)] = ['bad', np.inf]
        result = generate_forecast(frame)
        self.assertEqual(result['excluded_rows'], 1)
        import json
        json.dumps(result, allow_nan=False)

    def test_short_history_and_invalid_selection(self):
        with self.assertRaisesRegex(ForecastServiceError, '6 months'):
            generate_forecast(dataset(months=5))
        with self.assertRaises(ForecastServiceError):
            generate_forecast(dataset(), date_column='missing')
        with self.assertRaises(ForecastServiceError):
            generate_forecast(dataset().rename(columns={'Sales': 'Customer ID'}))
        for horizon in (0, 13, True, 1.5):
            with self.assertRaises(ForecastServiceError):
                generate_forecast(dataset(), horizon)

    def test_explicit_columns_and_negative_net_sales(self):
        frame = dataset(np.arange(12) - 20).rename(columns={'Sales': 'Net', 'Order Date': 'Period'})
        result = generate_forecast(frame, date_column='Period', sales_column='Net')
        self.assertLess(result['forecast'][0]['yhat'], 0)

    def test_nonnegative_history_has_nonnegative_forecast(self):
        result = generate_forecast(dataset(np.arange(12, 0, -1)))
        self.assertTrue(all(row['yhat'] >= 0 and row['lower'] >= 0 for row in result['forecast']))

    def test_holdout_does_not_select_model(self):
        frame = dataset()
        a = generate_forecast(frame)
        frame.loc[21:, 'Sales'] = [8000, 1, 9000]
        b = generate_forecast(frame)
        self.assertEqual(a['model'], b['model'])
        self.assertEqual(a['evaluation']['selection_mae'], b['evaluation']['selection_mae'])
        self.assertGreater(b['evaluation']['mae'], a['evaluation']['mae'])

class RouteTests(unittest.TestCase):
    def setUp(self):
        app = Flask(__name__)
        app.register_blueprint(forecast_bp)
        self.client = app.test_client()
        self.uid = ObjectId()
        self.did = str(ObjectId())
        self.db = Mock()
        self.db.users.find_one.return_value = {'_id': self.uid}
        self.db.datasets.find_one.return_value = {'status': 'cleaned', 'filename': 'sales.csv'}
        self.db.cleaned_data.find_one.return_value = {'rows': dataset().to_dict('records')}
        self.secret = patch.dict(os.environ, {'JWT_SECRET': 'test-secret-which-is-long-enough-for-hs256'})
        self.secret.start()
        self.authdb = patch('middleware.auth_middleware.get_db', return_value=self.db)
        self.routedb = patch('routes.forecast_routes.get_db', return_value=self.db)
        self.authdb.start(); self.routedb.start()
        self.addCleanup(self.secret.stop); self.addCleanup(self.authdb.stop); self.addCleanup(self.routedb.stop)
        token = jwt.encode({'user_id': str(self.uid)}, os.environ['JWT_SECRET'], algorithm='HS256')
        self.headers = {'Authorization': f'Bearer {token}'}

    def get(self, suffix=''):
        return self.client.get('/api/forecast/' + self.did + suffix, headers=self.headers)

    def test_authentication_required(self):
        self.assertEqual(self.client.get('/api/forecast/' + self.did).status_code, 401)

    def test_success_and_user_scoping(self):
        response = self.get('?horizon=6')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json['data']['forecast']), 6)
        self.db.datasets.find_one.assert_called_with({'_id': ObjectId(self.did), 'user_id': str(self.uid)})
        self.db.cleaned_data.find_one.assert_called_with({'dataset_id': self.did, 'user_id': str(self.uid)})

    def test_foreign_dataset_and_uncleaned(self):
        self.db.datasets.find_one.return_value = None
        self.assertEqual(self.get().status_code, 404)
        self.db.cleaned_data.find_one.assert_not_called()
        self.db.datasets.find_one.return_value = {'status': 'raw'}
        self.assertEqual(self.get().status_code, 422)

    def test_invalid_requests_and_missing_data(self):
        self.assertEqual(self.client.get('/api/forecast/bad', headers=self.headers).status_code, 400)
        self.assertEqual(self.get('?horizon=abc').status_code, 400)
        self.assertEqual(self.get('?horizon=13').status_code, 400)
        self.db.cleaned_data.find_one.return_value = None
        self.assertEqual(self.get().status_code, 422)

if __name__ == '__main__':
    unittest.main()

class AdditionalForecastTests(unittest.TestCase):
    def test_minimum_history_can_forecast(self):
        result = generate_forecast(dataset(months=6), 1)
        self.assertEqual(len(result['forecast']), 1)
        self.assertEqual(result['evaluation']['test_months'], 1)

    def test_seasonal_pattern(self):
        pattern = np.array([100, 180, 130, 260, 190, 400, 240, 170, 500, 350, 210, 650])
        result = generate_forecast(dataset(np.tile(pattern, 4)), 12)
        self.assertEqual(result['model'], 'Seasonal baseline')
        self.assertEqual([row['yhat'] for row in result['forecast']], list(pattern))

if __name__ == '__main__':
    unittest.main()

