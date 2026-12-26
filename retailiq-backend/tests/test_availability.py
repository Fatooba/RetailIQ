import unittest
from unittest.mock import patch
from pymongo.errors import ServerSelectionTimeoutError
from main import app

class AvailabilityTests(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def test_liveness_does_not_require_database(self):
        with patch('main.get_db', side_effect=AssertionError('Should not access database')):
            response = self.client.get('/api/health')
        self.assertEqual(response.status_code, 200)

    def test_database_unavailable_returns_actionable_json(self):
        with patch('main.get_db') as database:
            database.return_value.command.side_effect = ServerSelectionTimeoutError('private connection details')
            response = self.client.get('/api/ready')
        self.assertEqual(response.status_code, 503)
        self.assertIn('database is unavailable', response.json['error'])
        self.assertNotIn('private connection details', response.get_data(as_text=True))

    def test_database_ready(self):
        with patch('main.get_db') as database:
            response = self.client.get('/api/ready')
            database.return_value.command.assert_called_once_with('ping')
        self.assertEqual(response.status_code, 200)

    def test_loopback_frontend_cors(self):
        response = self.client.get('/api/health', headers={'Origin': 'http://127.0.0.1:5173'})
        self.assertEqual(response.headers['Access-Control-Allow-Origin'], 'http://127.0.0.1:5173')
