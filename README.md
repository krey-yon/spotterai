# Route Weather — Weather-Aware Truck Routing

A full-stack **React + Django** dispatch and driver decision-support app that evaluates up to 3 route corridors against hourly weather forecasts, payload wind-risk rules, and travel time.

---

## Key Capabilities

- **3 Route Options**: Fetches 3 distinct corridors via OpenRouteService (`driving-hgv`), Mapbox Directions, or zero-key OSRM (with perpendicular via-waypoint fallback when fewer than 3 corridors are returned).
- **10 / 25 / 50 Mile Weather Checkpoints**: Interpolates checkpoints along each route polyline using Haversine distances and matches each checkpoint's **estimated arrival time (ETA)** to the nearest hourly Open-Meteo forecast.
- **Exact Risk & Load Weight Engine**:
  - **Wind (mph)**: `< 25` Low · `25–34` Moderate · `35–44` High · `45–54` Severe · `≥ 55` No Travel
  - **Rain (in/hr)**: `< 0.10` Low · `0.10–0.25` Moderate · `0.25–0.50` High · `0.50–1.00` Severe · `> 1.00` No Travel
  - **Snow (in/hr)**: `< 0.5` Low · `0.5–1.0` Moderate · `1.0–2.0` High · `2.0–3.0` Severe · `> 3.0` No Travel
  - **Load Overrides**:
    - `≥ 55 mph` → **No Travel** (any load)
    - `45–54 mph` + `> 30,000 lb` → **No Travel**
    - `35–44 mph` + `> 40,000 lb` → **Severe**
- **Route Recommendation Ranking**: Ranks routes strictly by `(no_travel_miles, severe_miles, high_miles, avg_risk, duration_seconds)` using Voronoi distance spans across checkpoints.
- **60fps 0–48h Corridor Weather Heatmap**: Preloads 49 hourly frames (`0..48h`) and updates a WebGL `heatmap` layer in MapLibre GL JS in memory with Play/Pause playback and an interactive scrubber.
- **Demo & Live Modes**: Ships with a deterministic Trenton, NJ → Buffalo, NY winter storm demo corridor (evaluating the exact same geometry sampler & risk engine) and a Live API toggle backed by Photon/Nominatim + OSRM/ORS + Open-Meteo.

---

## Architecture

```
route-weather/
├── backend/                  # Django 5 + Django REST Framework
│   ├── config/               # Settings, URL routing, WSGI
│   └── routing/
│       ├── risk.py           # Pure Wind/Rain/Snow/Load rules & route ranking
│       ├── geometry.py       # Haversine sampling, Voronoi segment builder, corridor grid
│       ├── views.py          # /api/health/, /api/geocode/, /api/routes/analyze/
│       └── services/         # Geocoding, Directions, Open-Meteo weather batching, Demo engine
├── frontend/                 # React 19 + TypeScript + Tailwind CSS + MapLibre GL JS
│   └── src/
│       ├── components/       # TopBar, ControlBar, RouteMap, RecommendationBanner,
│       │                     # RouteComparisonTable, CheckpointDetailPanel
│       ├── hooks/            # useRouteAnalysis, useForecastPlayer, useGeocodeSearch
│       └── lib/              # API client, risk tokens, ET datetime formatting
├── docker-compose.yml        # Full-stack local container orchestration
└── render.yaml               # Render backend deployment blueprint
```

---

## Local Development

### 1. Backend (Django)

```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python manage.py runserver 127.0.0.1:8000
```

Run backend tests & linter:

```bash
cd backend
.venv/bin/pytest -v
.venv/bin/ruff check .
```

### 2. Frontend (React + Vite)

```bash
cd frontend
pnpm install
cp .env.example .env
pnpm dev
```

Open `http://127.0.0.1:5173`. Vite proxies `/api/*` requests directly to `http://127.0.0.1:8000`.

Run frontend checks:

```bash
cd frontend
./node_modules/.bin/tsc -b --noEmit
./node_modules/.bin/vitest run
./node_modules/.bin/vite build
```

---

## Deployment

- **Backend (Render)**: Deploy using `render.yaml` (`gunicorn config.wsgi:application`). Optionally set `ORS_API_KEY` or `MAPBOX_ACCESS_TOKEN` for commercial heavy-truck routing; without keys, free OSRM + Photon + Open-Meteo are used automatically.
- **Frontend (Vercel)**: Import `frontend/` with build command `pnpm build`, output directory `dist`, and environment variable `VITE_API_BASE_URL=https://<your-backend-url>`. `frontend/vercel.json` handles SPA rewrites.
- **Docker Compose**: Run `docker compose up --build` and visit `http://localhost:3000`.
