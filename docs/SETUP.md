# Local setup

The workspace root contains `frontend/`, `backend/`, `scripts/` and `docs/`. Run Git commands from this root. A fresh clone excludes the SQLite database and local environment files.

## Windows and Antigravity

Use a PowerShell terminal at the workspace root. The verified toolchain was Python 3.12 and Node 24. Use Python 3.11+ and Node 22.12+.

```powershell
# Fresh install only
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
npm.cmd --prefix frontend ci

# Create synthetic records once on a fresh clone with the default settings
if (!(Test-Path backend\labtrace.db) -and !(Test-Path .env) -and !$env:DATABASE_URL) {
    .\.venv\Scripts\python.exe backend\seed.py
}

# Subsequent runs
.\.venv\Scripts\python.exe scripts\dev.py
```

Open [localhost:5173](http://localhost:5173) and check [proxied health](http://localhost:5173/api/health). The expected status is `ok`. Stop with Ctrl+C. Keep the hostname consistent. Vite forwards /api to http://127.0.0.1:8000. Using a different browser origin may cause HTTP 403 on writes. Use an exact FRONTEND_ORIGIN and the same site for the session cookie. Avoid running both launch methods at once.

For separate terminals, run these commands from the outer folder.

```powershell
# API
Set-Location backend
..\.venv\Scripts\python.exe migrate.py
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

```powershell
# Client
npm.cmd --prefix frontend run dev
```

On Unix, use `python3 -m venv .venv`, `.venv/bin/python -m pip install -r backend/requirements.txt` and `npm --prefix frontend ci`. On a fresh clone using default settings with no database yet, run `.venv/bin/python backend/seed.py` once. Start both services with `.venv/bin/python scripts/dev.py`.

## Data and migration

If you have an existing database, leave it in place and skip the seed step. The launcher first runs [migrate.py](../backend/migrate.py) from backend/. It checks for the eight original tables, refuses a missing file or unexpected schema, then creates only missing supplemental tables. There is no automatic seed, table replacement, backfill or change to existing columns. Back up an existing database while stopped before first launch.

For an existing hosted PostgreSQL deployment, run `backend/migrate.py` with the deployment's `DATABASE_URL` before serving the updated API. The migration adds the software setup and outcome-link tables. Earlier outcomes keep their original data and carry no setup version.

For a separate empty installation only, use a fresh terminal with a **new** synthetic database path. Do not run this block for the supplied application.

```powershell
Set-Location backend
if ($env:DATABASE_URL) { throw "Use a fresh shell with no database override." }
$testPath = Join-Path (Get-Location) ("demo-" + [guid]::NewGuid().ToString("N") + ".db")
$env:DATABASE_URL = "sqlite:///" + $testPath.Replace('\','/')
..\.venv\Scripts\python.exe seed.py
Set-Location ..
.\.venv\Scripts\python.exe scripts\dev.py
```

The seed fixture contains public synthetic accounts. Use only in a local demo. The server accepts usernames. A live administrator can provision a user in **Users → Add user**. Self-registration and account recovery are simulated only in demo mode. The role picker grants no server privileges.

## Configuration

Optional files are the root `.env` and `frontend/.env.local`. Create only when missing.

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
if (!(Test-Path frontend/.env.local)) { Copy-Item frontend/.env.example frontend/.env.local }
```

| Setting | Meaning |
| --- | --- |
| DATABASE_URL | With no override, use the absolute path to backend/labtrace.db. Explicit relative SQLite URLs resolve from the API working directory. |
| SECRET_KEY | Private random server secret for stable session digests. With a blank value, restarting requires another login. |
| FRONTEND_ORIGIN | Exact allowed browser origin, default http://localhost:5173 |
| GENIFFY_API_KEY | Enables provider memory. Without it the service reports unconfigured, and opted-in writes can be retried. |
| GEMINI_API_KEY, GEMINI_MODEL, GEMINI_ENABLED | Optional approved-step ordering. Blank model uses the server default. Set enabled to false to disable Gemini. |
| VITE_API_BASE_URL | Public client URL including /api. Default /api uses the proxy. |
| VITE_USE_MOCKS | Default false. True forces a local-only UI. A role picked at /demo also opts that tab into demo mode. |
| LABTRACE_API_PROXY | Optional process-level Vite proxy target without /api. Used by the automated harness. |

Never place private values in VITE variables. After changing configuration restart the appropriate service. The profile menu in an isolated demo tab links back to `/sign-in?live`. Entering the demo leaves any existing server cookie unchanged. Sign out explicitly on shared computers.

## Tests and production build

```powershell
Push-Location backend
..\.venv\Scripts\python.exe -m pip check
..\.venv\Scripts\python.exe -m pytest -q
Pop-Location
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
.\.venv\Scripts\python.exe scripts\test_fullstack.py
```

The last command starts a private pair of servers on dynamic loopback ports, creates test-only records and disables external providers. It expects Microsoft Edge, or set BROWSER_CHANNEL to an installed compatible channel. Run `frontend/tests/e2e/live-workflows.mjs` only through the harness.

For the original demo browser suites, leave the local launcher running and use another PowerShell terminal.

```powershell
Set-Location frontend
$env:APP_URL = "http://localhost:5173"
npm.cmd run test:browser
npm.cmd run test:ai
npm.cmd run test:responsive
```

The demo suites use fictional records and simulated microphone input. `npm.cmd --prefix frontend run preview` serves the built client after stopping the development client. Keep the API running separately for preview.

Live Geniffy verification is opt-in. In a separate backend terminal with a valid server key, set `$env:LABTRACE_LIVE_GENIFFY = '1'` and run `..\.venv\Scripts\python.exe -m pytest -q -rs tests/test_live_memory.py`. This suite uses unique synthetic spaces and cleanup in finally blocks. Close that terminal after use. Provider calls may consume quota.
