from flask import Blueprint, request, jsonify
from services.file_parser import parse_file, allowed_file
from services.data_cleaner import dataframe_to_records, scan_issues
from middleware.auth_middleware import require_jwt
from config import get_db
from datetime import datetime
from bson import ObjectId
from bson.errors import InvalidId

upload_bp = Blueprint("upload", __name__)


@upload_bp.route("/api/upload", methods=["POST"])
@require_jwt
def upload_file(current_user):
    if "file" not in request.files:
        return jsonify({"error": "No file in request"}), 400

    file = request.files["file"]

    if not file.filename:
        return jsonify({"error": "Filename is empty"}), 400

    if not allowed_file(file.filename):
        return jsonify({"error": "Only CSV, XLSX, XLS files are allowed"}), 400

    try:
        parsed = parse_file(file, file.filename)
        df     = parsed["dataframe"]
        issues = scan_issues(df)

        db = get_db()

        # Save dataset metadata
        result = db.datasets.insert_one({
            "user_id":     str(current_user["_id"]),
            "filename":    file.filename,
            "rows":        parsed["rows"],
            "cols":        parsed["cols"],
            "columns":     parsed["columns"],
            "dtypes":      parsed["dtypes"],
            "status":      "raw",
            "issues":      issues,
            "uploaded_at": datetime.utcnow(),
        })

        dataset_id = str(result.inserted_id)

        # Save raw data rows so cleaning can reload them without re-upload
        db.raw_data.insert_one({
            "dataset_id": dataset_id,
            "user_id":    str(current_user["_id"]),
            "rows":       dataframe_to_records(df, fill_value="NULL"),
            "columns":    parsed["columns"],
        })

        return jsonify({
            "datasetId": dataset_id,
            "filename":  file.filename,
            "rows":      parsed["rows"],
            "cols":      parsed["cols"],
            "columns":   parsed["columns"],
            "preview":   parsed["preview"],
            "issues":    issues,
        })

    except Exception as e:
        return jsonify({"error": str(e)}), 500


@upload_bp.route("/api/datasets", methods=["GET"])
@require_jwt
def get_datasets(current_user):
    """Returns all datasets belonging to the current user."""
    db = get_db()
    datasets = list(db.datasets.find(
        {"user_id": str(current_user["_id"])},
        {"_id": 1, "filename": 1, "rows": 1, "cols": 1, "columns": 1, "status": 1, "uploaded_at": 1, "issues": 1}
    ).sort("uploaded_at", -1))

    for d in datasets:
        d["_id"] = str(d["_id"])

    return jsonify({"datasets": datasets})


@upload_bp.route("/api/dataset/<dataset_id>", methods=["DELETE"])
@require_jwt
def delete_dataset(current_user, dataset_id):
    """Permanently deletes a dataset and its associated records for the current user."""
    try:
        oid = ObjectId(dataset_id)
    except (InvalidId, TypeError):
        return jsonify({"error": "Invalid dataset ID"}), 400

    db = get_db()
    user_id = str(current_user["_id"])

    deleted = db.datasets.find_one_and_delete({
        "_id": oid,
        "user_id": user_id,
    })

    if not deleted:
        return jsonify({"error": "Dataset not found"}), 404

    # Remove associated raw and cleaned data records
    db.raw_data.delete_many({"dataset_id": dataset_id, "user_id": user_id})
    db.cleaned_data.delete_many({"dataset_id": dataset_id, "user_id": user_id})

    return jsonify({
        "success": True,
        "message": "Dataset deleted permanently",
        "datasetId": dataset_id,
    }), 200