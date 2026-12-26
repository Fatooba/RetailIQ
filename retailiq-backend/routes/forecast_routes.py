"""Authenticated sales forecasts over user-owned cleaned datasets."""
import logging
import pandas as pd
from bson import ObjectId
from bson.errors import InvalidId
from flask import Blueprint, jsonify, request
from config import get_db
from middleware.auth_middleware import require_jwt
from services.forecast_service import generate_forecast, ForecastServiceError

forecast_bp = Blueprint('forecast', __name__, url_prefix='/api/forecast')

@forecast_bp.route('/<dataset_id>', methods=['GET'])
@require_jwt
def get_forecast(current_user, dataset_id):
    try:
        oid = ObjectId(dataset_id)
    except (InvalidId, TypeError):
        return jsonify(success=False, error='Invalid dataset ID.'), 400
    try:
        horizon = int(request.args.get('horizon', '3'))
        if not 1 <= horizon <= 12:
            raise ValueError()
    except ValueError:
        return jsonify(success=False, error='Forecast horizon must be 1 to 12 months.'), 400
    db = get_db()
    uid = str(current_user['_id'])
    dataset = db.datasets.find_one({'_id': oid, 'user_id': uid})
    if not dataset:
        return jsonify(success=False, error='Dataset not found.'), 404
    if dataset.get('status') != 'cleaned':
        return jsonify(success=False, error='Clean this dataset before forecasting.'), 422
    document = db.cleaned_data.find_one({'dataset_id': dataset_id, 'user_id': uid})
    if not document or not document.get('rows'):
        return jsonify(success=False, error='Cleaned data is unavailable. Clean the dataset again.'), 422
    try:
        result = generate_forecast(pd.DataFrame(document['rows']), horizon,
            request.args.get('date_column'), request.args.get('sales_column'),
            request.args.get('missing_months', 'error'))
        result.update(datasetId=dataset_id, filename=dataset['filename'])
        return jsonify(success=True, data=result)
    except ForecastServiceError as exc:
        return jsonify(success=False, error=str(exc)), 422
    except Exception:
        logging.exception('Forecast failed for %s', dataset_id)
        return jsonify(success=False, error='Forecast could not be generated.'), 500
