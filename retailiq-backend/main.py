import os
from dotenv import load_dotenv
load_dotenv()

from flask import Flask, jsonify
from flask_cors import CORS
from pymongo.errors import PyMongoError
from werkzeug.exceptions import RequestEntityTooLarge
from config import init_db, get_db
from routes.auth_routes import auth_bp
from routes.upload_routes import upload_bp
from routes.clean_routes import clean_bp
from routes.analytics_routes import analytics_bp
from routes.forecast_routes import forecast_bp

app = Flask(__name__)

# Enforce 50 MB upload limit to match UploadPage DropZone
app.config["MAX_CONTENT_LENGTH"] = 50 * 1024 * 1024

# Allow local dev origins + any deployed FRONTEND_URL(s) (comma-separated)
allowed_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
]
extra_origins = os.getenv("FRONTEND_URL", "")
for origin in extra_origins.split(","):
    cleaned = origin.strip().rstrip("/")
    if cleaned and cleaned not in allowed_origins:
        allowed_origins.append(cleaned)

CORS(
    app,
    resources={r"/api/*": {"origins": allowed_origins}},
    methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
    supports_credentials=True,
)
init_db()

@app.errorhandler(PyMongoError)
def database_unavailable(error):
    app.logger.warning("Database unavailable: %s", type(error).__name__)
    return jsonify(error="The RetailIQ database is unavailable. Check the MongoDB connection and try again."), 503

@app.errorhandler(RequestEntityTooLarge)
def file_too_large(_error):
    return jsonify(error="File exceeds the 50 MB upload limit."), 413

@app.get("/api/health")
def health():
    return jsonify(status="ok")

@app.get("/api/ready")
def readiness():
    get_db().command("ping")
    return jsonify(status="ready")

app.register_blueprint(auth_bp)
app.register_blueprint(upload_bp)
app.register_blueprint(clean_bp)
app.register_blueprint(analytics_bp)
app.register_blueprint(forecast_bp)

if __name__ == "__main__":
    debug_mode = os.getenv("FLASK_DEBUG", "false").lower() == "true"
    port = int(os.getenv("PORT", "5000"))
    app.run(host="0.0.0.0", port=port, debug=debug_mode)