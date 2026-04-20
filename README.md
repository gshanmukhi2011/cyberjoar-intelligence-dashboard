# CyberJoar Intelligence Map

Full-stack React + Flask dashboard for visualizing intelligence records on a live map.

## Structure

- `backend/` Flask API and prediction logic
- `frontend/` React map interface
- `app.py` convenience launcher for local backend runs

## Run locally

Backend:

```bash
python app.py
```

Frontend:

```bash
cd frontend
npm start
```

## API

- `GET /data` returns all observations, including the trend-predicted record
- `GET /summary` returns quick totals for the dashboard
