# Intelligence Fusion Dashboard with Predictive Telemetry

## Overview
This project is a full-stack intelligence dashboard that integrates multiple data sources and visualizes them on a geospatial map. It also implements predictive reconstruction to handle incomplete or fragmented telemetry data.

## Problem Solved
This project solves:
1. Multi-source intelligence visualization
2. Predictive reconstruction of fragmented telemetry

## Features
- Multi-source data ingestion (OSINT, HUMINT, IMINT)
- Interactive map-based visualization with hover popups
- File upload support for JSON intelligence feeds
- Filtering by type and searchable metadata
- Predictive reconstruction of broken data
- Visual distinction between verified and predicted data
- IMINT popup image support

## Prediction Logic
The system estimates missing data using previous movement:
- Uses the last two known coordinates
- Calculates direction and displacement
- Extrapolates the next likely coordinate
- Marks generated points as PREDICTED with confidence

## How It Works
1. Data is ingested via API and file upload.
2. Records are displayed as geospatial markers.
3. Broken data is detected automatically.
4. Prediction engine reconstructs likely coordinates.
5. Analysts inspect points using filters, hover details, and summaries.

## Why This Matters
This system improves situational awareness by ensuring that even in cases of fragmented or incomplete data, the dashboard continues to provide estimated insights instead of failing completely.

This is critical in real-world intelligence and low-bandwidth environments where data loss is common.

## Deployment
- Frontend: deploy the `frontend/` folder to Vercel or Netlify
- Backend: deploy the Flask API to Render or Railway
- Configure the frontend API base URL with `REACT_APP_API_BASE_URL`
- Add your live links to the submission email once deployed

## Tech Stack
- Frontend: React + Leaflet
- Backend: Flask (Python)
- Data Handling: JSON

## How to Run

### Backend
```bash
cd backend
python app.py
```

Alternative launcher from project root:
```bash
python app.py
```

### Frontend
```bash
cd frontend
npm start
```

## API Endpoints
- GET /data returns all intelligence records
- GET /summary returns total and predicted counts
- POST /upload accepts JSON intelligence files

## Future Improvements
- Kalman filter-based prediction
- Real-time data streaming
- Advanced analytics and trend heatmaps
