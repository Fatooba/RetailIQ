from flask import Blueprint, request, jsonify
from services.data_cleaner import clean, dataframe_to_records, scan_issues
from middleware.auth_middleware import require_jwt
from config import get_db
from datetime import datetime
from bson import ObjectId
import pandas as pd

clean_bp = Blueprint("clean", __name__)


@clean_bp.route("/api/dataset/<dataset_id>/issues", methods=["GET"])
@require_jwt
def get_issues(current_user, dataset_id):
    """
    Returns the issue report for a dataset.

    IMPORTANT: this route must read from the correct collection depending on
    whether the dataset has already been cleaned. Previously this always read
    db.raw_data regardless of status, which meant the Issues panel showed the
    original pre-cleaning scan even for datasets marked "Cleaned" on the
    dataset card -- producing a contradiction (e.g. card says "4080 issues
    resolved" while the panel still shows 4080 total / 6 type issues).

    Now:
      - status == "cleaned"  -> scan db.cleaned_data (single source of truth
        going forward for that dataset)
      - otherwise            -> scan db.raw_data (original behavior)

    Note the differing null sentinel: raw_data rows were stored with "NULL"
    string markers (see upload flow), while cleaned_data rows were stored via
    dataframe_to_records(cleaned_df, fill_value="") in clean_dataset() below,
    i.e. missing values there are empty strings, not the literal "NULL".
    Using the wrong sentinel would make scan_issues() misread real values as
    missing (or vice versa) on cleaned data.
    """
    db = get_db()

    dataset = db.datasets.find_one({
        "_id":     ObjectId(dataset_id),
        "user_id": str(current_user["_id"]),
    })

    if not dataset:
        return jsonify({"error": "Dataset not found"}), 404

    is_cleaned = dataset.get("status") == "cleaned"

    if is_cleaned:
        record = db.cleaned_data.find_one({"dataset_id": dataset_id})
        if not record:
            return jsonify({"error": "Cleaned data not found. Please re-clean this dataset."}), 404
        df = pd.DataFrame(record["rows"]).replace("", pd.NA)
        preview_fill = ""
    else:
        raw = db.raw_data.find_one({"dataset_id": dataset_id})
        if not raw:
            return jsonify({"error": "Raw data not found. Please re-upload."}), 404
        df = pd.DataFrame(raw["rows"]).replace("NULL", pd.NA)
        preview_fill = "NULL"

    issues = scan_issues(df)

    return jsonify({
        "datasetId": dataset_id,
        "filename":  dataset["filename"],
        "rows":      dataset["rows"],
        "cols":      dataset["cols"],
        "columns":   dataset["columns"],
        "dtypes":    dataset.get("dtypes", {}),
        "source":    "cleaned" if is_cleaned else "raw",
        "preview":   dataframe_to_records(df.head(10), fill_value=preview_fill),
        "issues":    issues,
    })


@clean_bp.route("/api/clean", methods=["POST"])
@require_jwt
def clean_dataset(current_user):
    """
    Applies user-chosen cleaning options and saves cleaned data.

    Body:
    {
      "datasetId": "...",
      "options": {
        "drop_duplicates": true,
        "missing_strategy": { "col1": "mean", "col2": "drop" },
        "fix_types": ["col3"]
      }
    }
    """
    body       = request.get_json()
    dataset_id = body.get("datasetId")
    options    = body.get("options", {})

    if not dataset_id:
        return jsonify({"error": "datasetId is required"}), 400

    db = get_db()

    dataset = db.datasets.find_one({
        "_id":     ObjectId(dataset_id),
        "user_id": str(current_user["_id"]),
    })

    if not dataset:
        return jsonify({"error": "Dataset not found"}), 404

    raw = db.raw_data.find_one({"dataset_id": dataset_id})
    if not raw:
        return jsonify({"error": "Raw data not found. Please re-upload."}), 404

    # Cleaning always starts fresh from the original raw data, regardless of
    # any previous cleaning pass, so re-cleaning with different options is
    # always possible and never compounds on a prior cleaned copy.
    df = pd.DataFrame(raw["rows"]).replace("NULL", pd.NA)

    rows_before = len(df)

    # Apply cleaning
    cleaned_df, cleaning_log, cleaning_report = clean(df, options)

    rows_after = len(cleaned_df)

    # Delete any previous cleaned version for this dataset
    db.cleaned_data.delete_many({"dataset_id": dataset_id})

    # Save cleaned data
    db.cleaned_data.insert_one({
        "dataset_id":      dataset_id,
        "user_id":         str(current_user["_id"]),
        "columns":         list(cleaned_df.columns),
        "rows":            dataframe_to_records(cleaned_df, fill_value=""),
        "row_count":       rows_after,
        "cleaning_options": options,
        "cleaning_log":    cleaning_log,
        "cleaning_report": cleaning_report,
        "quality_score":   cleaning_report["quality_score"],
        "analytics_readiness": cleaning_report["analytics_readiness"],
        "cleaned_at":      datetime.utcnow(),
    })

    # Update dataset status. We also snapshot the pre-clean issue count here
    # as "issues_resolved" so the dataset-card badge ("N issues resolved")
    # has its own stable value that doesn't change if the live cleaned-data
    # scan later finds new/different issues -- it's a historical record of
    # what this cleaning pass addressed, not a live number.
    pre_clean_issues = scan_issues(df)

    db.datasets.update_one(
        {"_id": ObjectId(dataset_id)},
        {"$set": {
            "status":     "cleaned",
            "cleaned_at": datetime.utcnow(),
            "rows_after_cleaning": rows_after,
            "quality_score": cleaning_report["quality_score"],
            "analytics_readiness": cleaning_report["analytics_readiness"],
            "issues_resolved": pre_clean_issues["total_issues"],
            "issues": {"total_issues": pre_clean_issues["total_issues"]},
        }}
    )

    return jsonify({
        "success":        True,
        "rowsBefore":     rows_before,
        "rowsAfter":      rows_after,
        "rowsRemoved":    rows_before - rows_after,
        "cleaningLog":    cleaning_log,
        "cleaningReport": cleaning_report,
        "qualityScore":   cleaning_report["quality_score"],
        "analyticsReadiness": cleaning_report["analytics_readiness"],
        "warnings":       cleaning_report["warnings"],
        "preview":        dataframe_to_records(cleaned_df.head(10), fill_value=""),
    })