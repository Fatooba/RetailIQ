import os
import jwt
import datetime
import firebase_admin
from firebase_admin import auth as firebase_auth, credentials
from flask import Blueprint, request, jsonify
from config import get_db

auth_bp = Blueprint("auth", __name__)

# Initialize Firebase Admin — runs once
# Download your Firebase service account JSON from:
# Firebase Console → Project Settings → Service Accounts → Generate new private key
# Save it as firebase_service_account.json in the backend root
cred_path = os.path.join(os.path.dirname(__file__), "..", "firebase_service_account.json")
if not firebase_admin._apps:
    cred = credentials.Certificate(cred_path)
    firebase_admin.initialize_app(cred)


def create_jwt(user_id: str) -> str:
    payload = {
        "user_id": user_id,
        "exp": datetime.datetime.utcnow() + datetime.timedelta(days=30),
        "iat": datetime.datetime.utcnow(),
    }
    return jwt.encode(payload, os.getenv("JWT_SECRET"), algorithm="HS256")


@auth_bp.route("/api/auth/google", methods=["POST"])
def google_login():
    data = request.get_json()
    id_token = data.get("idToken")

    if not id_token:
        return jsonify({"error": "idToken is required"}), 400

    try:
        # Verify the Firebase ID token
        decoded = firebase_auth.verify_id_token(id_token)
    except Exception as e:
        return jsonify({"error": f"Invalid token: {str(e)}"}), 401

    uid   = decoded["uid"]
    email = decoded.get("email", "")
    name  = decoded.get("name", "")
    photo = decoded.get("picture", "")

    db = get_db()

    # Upsert: create user if new, update info if returning
    user = db.users.find_one_and_update(
        {"uid": uid},
        {
            "$set":         {"email": email, "name": name, "photo": photo, "last_login": datetime.datetime.utcnow()},
            "$setOnInsert": {"uid": uid, "created_at": datetime.datetime.utcnow()},
        },
        upsert=True,
        return_document=True,
    )

    user_id = str(user["_id"])

    # Check how many datasets this user already has
    dataset_count = db.datasets.count_documents({"user_id": user_id})

    token = create_jwt(user_id)

    return jsonify({
        "jwt":          token,
        "datasetCount": dataset_count,
        "user": {
            "id":    user_id,
            "name":  name,
            "email": email,
            "photo": photo,
        }
    })