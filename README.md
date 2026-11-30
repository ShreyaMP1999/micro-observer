# micro-observer 🛰️

A working observability demo built with React, TypeScript, FastAPI, and SQLite. It simulates four microservices and displays live metrics, service health, logs, and actionable alerts.

The telemetry and uptime score are **synthetic**, intended to demonstrate observability workflows. This project does not collect metrics from real infrastructure.

## Run with Docker

Requires Docker Engine/Desktop with Compose enabled.

```bash
git clone https://github.com/ShreyaMP1999/micro-observer.git
cd micro-observer
docker compose up --build --wait
```

- Dashboard: <http://localhost:8080/dashboard>
- API documentation: <http://localhost:8000/docs>
- API readiness: <http://localhost:8000/health>

SQLite data persists in the `observer-data` volume. Both containers have health checks; the frontend starts after the API is ready. Nginx serves the production frontend and proxies `/api/` to the backend so the browser uses one origin. Service detail URLs work when opened directly or refreshed.

```bash
docker compose down
```

This stops the application while preserving its data. Use `docker compose down --volumes` only when you want to delete the demo history.

## Run locally

Requires Python 3.12+ and Node.js 22.12+ (Node.js 24 recommended). Use two terminals.

### Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
# Windows PowerShell: .venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
cp .env.example .env
python -m uvicorn app.main:app --reload --env-file .env
```

The API runs at <http://localhost:8000>. On Windows, copy `.env.example` to `.env` with `Copy-Item` instead of `cp`.

The database schema and four default services are created at startup. With the simulator enabled, the first metric samples are available before the app accepts requests. Do not reuse the old, previously committed `venv`; create a fresh environment.

### Frontend

```bash
cd frontend
npm ci
cp .env.example .env
npm run dev
```

Open <http://localhost:5173/dashboard>. Vite automatically reads the frontend `.env`. API configuration is embedded when the frontend builds; restart Vite or rebuild after changing it.

```bash
npm run build
npm run preview
```

For preview on port 4173, add `http://localhost:4173` to the backend's `CORS_ORIGINS` and restart the API.

## Features

- Dashboard summary, service search by name/ID/owner, and status filters.
- Live service details with CPU/memory charts, request/error rates, and logs.
- Automatic refresh after each request completes, without overlapping polling requests.
- Last successful data remains visible during refresh failures, with an error message and retry action.
- Alert filters and pagination; acknowledge actions are disabled while pending.
- CPU alerts above 85% and error alerts above 5 errors/minute, with separate incidents for each condition.
- One open incident per service and metric; conditions close automatically on recovery. Acknowledgement closes the current incident; another can open if the condition persists.
- UTC timestamps with explicit offsets, bounded API queries, and a configurable telemetry retention window.
- Connection settings page showing API readiness, simulator state, and retention.
- Responsive navigation and layouts, accessible form labels, loading/error announcements, and missing-page handling.

## Configuration

Backend variables are read at process startup. With local development, pass `--env-file .env` as shown above. Container values are configured in `compose.yaml`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | SQLite file in `backend/` | SQLAlchemy connection URL; create the parent directory for custom SQLite paths |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated browser origins allowed to call the API |
| `SIMULATOR_ENABLED` | `true` | Enable synthetic telemetry; `false` keeps the seeded services without generating samples |
| `SIMULATOR_INTERVAL_SECONDS` | `3` | Finite positive interval between samples |
| `RETENTION_HOURS` | `24` | Finite positive history window for metrics, logs, and closed alerts |
| `VITE_API_BASE_URL` | `http://localhost:8000` | Frontend API address; Docker uses `/api` |

Open incidents are retained until they recover or are acknowledged. Retention removes expired rows on each successful simulator tick; SQLite may reuse freed pages rather than immediately shrinking its file.

Run **one backend worker** with the built-in simulator so multiple processes do not generate duplicate telemetry. SQLite uses WAL, a busy timeout, and foreign-key enforcement. Blocking simulation work runs outside the API event loop, failed transactions roll back and retry, and shutdown waits for an active tick before closing the database.

## API

Interactive OpenAPI documentation is at `/docs`.

| Method | Endpoint | Behavior |
| --- | --- | --- |
| GET | `/health` | Database readiness and simulator task state; returns 503 if unavailable |
| GET | `/settings` | Public runtime information without database credentials |
| GET | `/services/` | All simulated services |
| GET | `/services/summary` | Counts by health and unresolved alerts |
| GET | `/services/{service_id}` | Service detail; 404 for unknown IDs |
| GET | `/metrics/{service_id}?limit=50` | Newest samples first; limit 1–500 |
| GET | `/metrics/{service_id}/latest` | Latest sample or null; 404 for unknown services |
| GET | `/logs/{service_id}?limit=100&level=ERROR` | Newest logs first; limit 1–1000; optional INFO/WARN/ERROR filter |
| GET | `/alerts/?only_open=true&limit=25&offset=0` | Newest alerts first; limit 1–500 and nonnegative offset |
| GET | `/alerts/recent?limit=10` | Recent alerts; limit 1–100 |
| POST | `/alerts/{alert_id}/acknowledge` | Idempotent acknowledgement and closure; 404 for unknown IDs |

The demo uptime score is a simulated value that changes with each generated health state, not a measured 24-hour service-level indicator. Acknowledgement is available without authentication in this demo; add authentication and authorization before using it for shared operational data.

## Tests

Backend:

```bash
cd backend
python -m pip install -r requirements-dev.txt
python -m pytest -q
```

Frontend:

```bash
cd frontend
npm ci
npm run lint
npm test
npm run build
```

Full browser tests start both the API and Vite themselves. Make the backend's Python environment active, and ensure ports 8000 and 5173 are free:

```bash
cd frontend
npx playwright install chromium
npm run test:e2e
```

Browser tests use a separate ignored `backend/e2e.db`. Regression tests cover fresh database initialization, schema serialization, API validation, filtering/pagination, idempotent acknowledgement, alert deduplication/recovery, retention, simulator retries/rollback/shutdown, stale route responses, overlapping polling, and frontend recovery from a failed API refresh.

### CodeceptJS browser and API tests

With the backend's Python environment active and the frontend dependencies installed, run:

```bash
cd frontend
npx playwright install chromium
npm run test:codecept
```

The runner starts FastAPI on port 8001 and Vite on port 5174. It creates a fresh seeded SQLite database with the simulator disabled, then removes it when the run ends. The scenarios cover dashboard filters, service metrics and logs, alert pagination, acknowledgement failure and recovery, runtime settings, and API validation.

Use `npm run test:codecept -- --grep "Incident management"` to run a subset. Set `CODECEPT_SHOW=1` to show Chromium or `PYTHON` to point to a specific Python executable. Failed scenarios save screenshots and Playwright traces in `frontend/codecept-results/`.

GitHub Actions runs the backend and frontend checks, both Chromium suites, and a Docker Compose smoke test on pushes and pull requests. The browser job uploads failure artifacts from both suites.

## Deploy the frontend to Vercel

Set the Vercel project root to `frontend`, build command to `npm run build`, and output directory to `dist`. The included `vercel.json` routes client-side URLs to the SPA entry point.

Set `VITE_API_BASE_URL` to your reachable HTTPS backend URL before building. Deploy the backend separately with persistent storage and set `CORS_ORIGINS` to the exact frontend origin. A deployed frontend cannot use a visitor's `localhost:8000` to reach your backend.

## Project layout

```text
backend/
  app/             FastAPI routes, schemas, models, configuration, simulator
  tests/           Isolated SQLite API and simulator regression tests
frontend/
  src/             React pages, components, API clients, polling hooks
  e2e/             Full-stack Playwright tests
  codecept/        CodeceptJS browser and REST scenarios, fixtures, and runner
  deploy/          Nginx configuration
.github/workflows/ Automated checks
compose.yaml       Production frontend and API with persistent SQLite storage
```
