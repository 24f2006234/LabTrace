# LabTrace

**Every failure teaches the next user.** LabTrace is a Studio1 Buildathon PS-06 demo for operational memory on shared laboratory equipment. It uses fictional records and is independent of Adamas University.

Students identify devices, report symptoms and confirm troubleshooting results. Technicians review evidence and schedule repairs. Administrators manage inventory and users. Only use synthetic or explicitly consented technical reports. Remove credentials and personal information before uploading or sharing evidence.

## Run on Windows

From the outer workspace with Python 3.11+ and Node 22.12+ installed, use PowerShell.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
npm.cmd --prefix frontend ci
# Only for a new clone using the default database, before configuring .env
if (!(Test-Path backend\labtrace.db) -and !(Test-Path .env) -and !$env:DATABASE_URL) {
    .\.venv\Scripts\python.exe backend\seed.py
}
.\.venv\Scripts\python.exe scripts\dev.py
```

For an existing installation, run just the last command. Open [LabTrace](http://localhost:5173) and select **Sign in** for a server account. **Launch demo** enters a local fictional workspace. The two modes do not share operational records. The live account names in the supplied synthetic dataset are student, technician and admin. The existing fixture is defined in [seed.py](backend/seed.py). Do not run it on the supplied database.

The launcher checks the existing schema and creates six supplemental tables if needed. It never seeds a database. The default is [backend/labtrace.db](backend/). The database is ignored by Git. See [Setup](docs/SETUP.md) for a fresh isolated installation, manual startup, environment settings and browser tests.

## Project layout

| Directory | Contents |
| --- | --- |
| [frontend](frontend/) | React 19, TypeScript, Vite 7 and Tailwind 4 UI. See the [frontend directory guide](frontend/README.md). |
| [backend](backend/) | FastAPI, SQLAlchemy, SQLite, cookie authentication, provider integrations and tests |
| [scripts](scripts/) | Local launcher and disposable full-stack test harness |
| [docs](docs/) | [Architecture](docs/ARCHITECTURE.md), [API](docs/API.md), [verification and limitations](docs/INTEGRATION_REPORT.md) |
| .archive | Ignored local recovery copies, visual references and retired reference UI |

Run Git commands from the workspace root to include both applications, the launcher and the documentation. Local databases, private settings and recovery copies are excluded.

## Intelligence and limits

Live troubleshooting calls the same server planner for Memory OFF and ON. Gemini can order approved steps when configured. The interface shows the actual engine. Geniffy handles scoped briefing, context, corrections and confirmed outcomes with separate sharing controls. Set backend-only keys using the root environment example. Unconfigured services leave explicit status or retry information.

The independent PC-07 comparison and demo roles remain simulations. Text classification, log parsing, the assistant, reports, compatible-device matching and maintenance scoring use local rules. Speech recognition depends on the browser. Image understanding, live dependency review, public registration and password recovery are unavailable. This application is intended for local demonstrations.

## Verify

```powershell
Push-Location backend
..\.venv\Scripts\python.exe -m pytest -q
Pop-Location
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
.\.venv\Scripts\python.exe scripts\test_fullstack.py
```

The browser harness uses installed Microsoft Edge by default. See the [verification workflow](.github/workflows/verify.yml) for the separately gated Geniffy test.
