import os
from pymongo import MongoClient, ASCENDING, DESCENDING
from pymongo.errors import PyMongoError
from dotenv import load_dotenv

load_dotenv()

_client = None
_db = None

def init_db():
    global _client, _db
    _client = MongoClient(
        os.getenv("MONGO_URI"),
        connect=False,
        serverSelectionTimeoutMS=5000,
        connectTimeoutMS=5000,
    )
    _db = _client["retailiq"]

    try:
        # Fast sorted listing of a user's datasets
        _db.datasets.create_index([("user_id", ASCENDING), ("uploaded_at", DESCENDING)])
        # Fast lookup & deletion of raw and cleaned dataset rows
        _db.raw_data.create_index([("dataset_id", ASCENDING), ("user_id", ASCENDING)])
        _db.cleaned_data.create_index([("dataset_id", ASCENDING), ("user_id", ASCENDING)])
        print("MongoDB client initialized and indexes ensured")
    except PyMongoError as e:
        print(f"MongoDB client initialized; index creation deferred ({type(e).__name__})")

def get_db():
    return _db