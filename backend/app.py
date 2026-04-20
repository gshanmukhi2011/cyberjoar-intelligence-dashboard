import json
import os

from flask import Flask, jsonify, request
from flask_cors import CORS

app = Flask(__name__)

default_origins = [
    "http://localhost:3000",
    "http://localhost:3001",
    "http://localhost:3002",
    "https://cyberjoar-intelligence-dashboard.vercel.app",
    "https://cyberjoar-intelligence-dashboard-1fqxtgnkq.vercel.app",
]
origins_env = os.environ.get("ALLOWED_ORIGINS", "")
allowed_origins = [origin.strip() for origin in origins_env.split(",") if origin.strip()] or default_origins

CORS(app, resources={r"/*": {"origins": allowed_origins}})

observations = [
    {
        "id": 1,
        "type": "OSINT",
        "lat": 28.6100,
        "lon": 77.2300,
        "info": "News data cluster",
        "method": "open_source_monitoring",
        "confidence": 0.92,
    },
    {
        "id": 2,
        "type": "HUMINT",
        "lat": 28.6184,
        "lon": 77.2382,
        "info": "Field report from asset",
        "method": "human_source_report",
        "confidence": 0.88,
    },
    {
        "id": 3,
        "type": "IMINT",
        "lat": 28.6279,
        "lon": 77.2468,
        "info": "Satellite image confirmation",
        "method": "image_analysis",
        "confidence": 0.9,
        "image": "https://via.placeholder.com/140x90.png?text=IMINT",
    },
    {
        "id": 4,
        "type": "OSINT",
        "lat": 28.6362,
        "lon": 77.2556,
        "info": "Fresh news mentions a new corridor",
        "method": "open_source_monitoring",
        "confidence": 0.85,
    },
]


def normalize_record(record, fallback_id):
    normalized = {
        "id": fallback_id,
        "type": record.get("type", "RECOVERED"),
        "lat": round(float(record["lat"]), 5),
        "lon": round(float(record["lon"]), 5),
        "info": record.get("info", "Recovered observation"),
        "method": record.get("method", "recovery"),
        "confidence": round(float(record.get("confidence", 0.75)), 2),
    }

    if record.get("image"):
        normalized["image"] = record["image"]

    return normalized


def trend_predict(records):
    ordered = sorted(records, key=lambda item: item["id"])

    if len(ordered) < 2:
        anchor = ordered[-1]
        return {
            "id": anchor["id"] + 1,
            "type": "PREDICTED",
            "lat": round(anchor["lat"] + 0.004, 5),
            "lon": round(anchor["lon"] + 0.004, 5),
            "info": "Estimated from last known position",
            "method": "single_point_projection",
            "confidence": 0.58,
        }

    previous = ordered[-2]
    anchor = ordered[-1]
    lat_diff = anchor["lat"] - previous["lat"]
    lon_diff = anchor["lon"] - previous["lon"]
    movement = abs(lat_diff) + abs(lon_diff)
    confidence = max(0.55, min(0.92, 0.9 - movement * 8))

    return {
        "id": anchor["id"] + 1,
        "type": "PREDICTED",
        "lat": round(anchor["lat"] + lat_diff, 5),
        "lon": round(anchor["lon"] + lon_diff, 5),
        "info": "Predicted based on previous movement",
        "method": "directional_extrapolation",
        "confidence": round(confidence, 2),
    }


def repair_observation(broken, reference_records):
    try:
        parsed = json.loads(broken)
        return normalize_record(parsed, len(reference_records) + 1)
    except (ValueError, TypeError, KeyError, json.JSONDecodeError):
        predicted = trend_predict(reference_records)
        predicted["info"] = "Recovered with directional estimate from prior movement"
        return predicted


def normalize_uploaded_records(payload):
    if isinstance(payload, dict):
        payload = [payload]

    if not isinstance(payload, list):
        raise ValueError("Uploaded JSON must be an object or an array of objects")

    next_id = max((item["id"] for item in observations), default=0) + 1
    normalized = []

    for record in payload:
        if not isinstance(record, dict):
            continue

        if "lat" not in record or "lon" not in record:
            record = repair_observation(json.dumps(record), observations + normalized)
        else:
            record = normalize_record(record, next_id)

        record.setdefault("method", "uploaded_feed")
        record.setdefault("confidence", 0.84)
        record["id"] = next_id
        normalized.append(record)
        next_id += 1

    return normalized


broken_data = '{"lat": 28.65, "lon":'
repaired = repair_observation(broken_data, observations)
observations.append(repaired)


@app.route("/data", methods=["GET"])
def get_data():
    return jsonify(observations)


@app.route("/summary", methods=["GET"])
def get_summary():
    total = len(observations)
    predicted = sum(1 for item in observations if item["type"] == "PREDICTED")
    average_confidence = round(sum(item["confidence"] for item in observations) / total, 2)

    return jsonify(
        {
            "total": total,
            "predicted": predicted,
            "averageConfidence": average_confidence,
        }
    )


@app.route("/upload", methods=["POST"])
def upload_data():
    if "file" not in request.files:
        return jsonify({"error": "No file uploaded"}), 400

    file = request.files["file"]

    if not file.filename.lower().endswith(".json"):
        return jsonify({"error": "Only JSON files are supported"}), 400

    try:
        raw_bytes = file.read()
        payload = json.loads(raw_bytes.decode("utf-8-sig"))
        records = normalize_uploaded_records(payload)
        observations.extend(records)
        return jsonify({"message": "File uploaded successfully", "added": len(records)}), 201
    except (UnicodeDecodeError, json.JSONDecodeError, ValueError) as error:
        return jsonify({"error": str(error)}), 400


@app.route("/simulate-broken", methods=["POST"])
def simulate_broken_data():
    broken_payload = '{"lat": 28.70, "lon":'
    predicted = repair_observation(broken_payload, observations)
    predicted["id"] = max((item["id"] for item in observations), default=0) + 1
    predicted["type"] = "PREDICTED"
    predicted["info"] = "Estimated output generated from simulated broken telemetry"
    observations.append(predicted)

    return (
        jsonify(
            {
                "message": "Broken data simulated and predicted point added",
                "predicted": predicted,
            }
        ),
        201,
    )


if __name__ == "__main__":
    app.run(debug=True)