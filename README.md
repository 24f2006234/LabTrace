# LabTrace

![Studio1 Buildathon 2026](https://www.buildathon.studio1hq.com/brand-kit/readme-banner.jpg)

**Every failure teaches the next user.**

Studio1 Buildathon 2026 · **PS-06 Open Innovation** · **Path 1: Geniffy inside a product**

[Demo walkthrough](#the-memory-moment) · [Geniffy integration](backend/app/memory.py) · [GitHub verification](.github/workflows/verify.yml) · [Submission](#team-and-submission)

## The problem

LabTrace gives shared laboratory equipment an operational memory. Students can report a symptom and work through approved checks. Technicians can see which checks have already failed, record verified repairs and resolve incidents. Administrators have an inventory, equipment health dashboard and maintenance visibility.

The proposed initial setting is a university computer laboratory such as those at Adamas University. The shipped lab, accounts, asset states and scenarios are synthetic. The intended benefit is less repeated troubleshooting on the same equipment.

## The memory moment

| Stage | What to verify |
| --- | --- |
| Save | On PC-07, mark **Test a rear USB port** as worked and allow sharing. The confirmed outcome creates a Geniffy source. |
| Return | Sign out and back in, then report the same symptom on the same asset. |
| Retrieve | Open **Compare memory ON / OFF**. The memory-enabled workflow recalls the learned observation with Geniffy briefing. |
| Continue | **Test a rear USB port** moves to the top of Memory ON. Memory OFF still starts with **Reconnect the USB device**. |

This separate-session result was verified against live Geniffy in the [product integration test](backend/tests/test_live_memory.py). To start with fresh equipment memory, set `DATABASE_URL` to a new SQLite file and rerun `seed.py`.

## How Geniffy is used

| Integration | Source |
| --- | --- |
| Built on Geniffy | The [backend SDK boundary](backend/app/memory.py) supplies scoped briefing, context, source writes, correction and private-space deletion. |
| Core product behavior | The [planner](backend/app/services/planner.py) retrieves evidence before ranking approved actions. The [outcome publisher](backend/app/services/events.py) saves confirmed technical evidence with a stable event ID. |
| Built with Geniffy | Codex used Geniffy over MCP to retrieve the LabTrace project briefing, record architecture decisions, preserve a verified briefing-parsing fix, and save a development handoff. |
| User controls | The [Memory Explorer](frontend/src/pages/Memory.tsx) exposes source processing, scoped context and technician corrections. Each signed-in account can separately save, view and clear its own opted-in technical outcomes in a private Geniffy space. |

SQLite holds structured application records. Geniffy supplies contextual history for the next workflow. The [access layer](backend/app/services/access.py) checks which records a signed-in account can access.

## Phase 1

- Interactive 24-workstation floor plan, equipment details and scannable QR links
- Role-protected incident, workflow, outcome and maintenance APIs
- Geniffy briefing before memory-enabled diagnosis and processing status after consented outcome saves
- Side-by-side Memory ON and OFF workflows from the same incident
- Equipment Memory Explorer, technician correction and private space deletion
- Database-backed availability, incident and asset health summaries

## Project structure

| Path | Purpose |
| --- | --- |
| [backend/app](backend/app) | FastAPI, role access, scoped memory and workflow decisions |
| [backend/tests](backend/tests) | Local tests and opt-in live Geniffy verification |
| [frontend/src](frontend/src) | Operations console, lab floor plan and comparison |

## Run locally on Windows

Requirements are Python 3.11+ and Node.js 22.12+ or a compatible Node.js 20.19+ release.

From the repository root:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
Copy-Item .env.example .env
```

Edit **`LabTrace/.env`** locally. Keep it out of Git.

| Variable | Value |
| --- | --- |
| `GENIFFY_API_KEY` | Required for product memory and live tests. Use a Geniffy key provided to this backend process |
| `GEMINI_API_KEY` | Optional Gemini key for model-assisted ordering |
| `GEMINI_MODEL` | Optional model override. Defaults to `gemini-3.5-flash-lite` when blank |
| `GEMINI_ENABLED` | Defaults to `true`. Set to `false` and restart the backend for local ordering with zero Gemini calls. Geniffy still works. |
| `DATABASE_URL` | Defaults to `sqlite:///./labtrace.db` relative to the backend working directory |
| `SECRET_KEY` | Set a strong random value for stable signed session digests across process restarts |
| `FRONTEND_ORIGIN` | Defaults to `http://localhost:5173` |

Supply the Geniffy key to the backend through its process environment or the ignored root `.env`. Keep both providers' keys outside Vite variables.

Backend terminal:

```powershell
Set-Location backend
..\.venv\Scripts\python.exe seed.py
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Frontend terminal, starting at the repository root:

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev
```

Open **[http://localhost:5173](http://localhost:5173)**. The OpenAPI explorer is at **[http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)**.

On Linux or macOS, use the same root `.env` and run in two terminals:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
cd backend
../.venv/bin/python seed.py
../.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

```sh
cd frontend
npm ci
npm run dev
```

### Demo accounts

| Role | Username | Demo password |
| --- | --- | --- |
| Student | `student` | `LabTrace-Demo2026!` |
| Technician | `technician` | `LabTrace-Demo2026!` |
| Administrator | `admin` | `LabTrace-Demo2026!` |

## API

| Routes under `/api` | Workflow |
| --- | --- |
| `/health`, `/auth/login`, `/auth/me`, `/auth/logout` | Readiness and session management |
| `/laboratories`, `/equipment`, `/equipment/{id}` | Inventory and asset history |
| `/incidents`, `/incidents/{id}` | Reporting, inspection, escalation and resolution |
| `/troubleshooting/start`, `/troubleshooting/{id}/outcomes`, `/troubleshooting/compare` | Workflows, confirmed outcomes and controlled comparison |
| `/memory/status`, `/memory/equipment/{id}`, `/memory/correct`, `/memory/me` | Scoped retrieval, correction and private history management |
| `/dashboard/stats`, `/maintenance/queue` | Operational metrics and technician triage |

## Verification

The [Verify LabTrace workflow](.github/workflows/verify.yml) runs the backend tests, TypeScript check and production build on pushes and pull requests. The live job is manually enabled from the default branch and uses the repository Actions secret `GENIFFY_API_KEY`. The live tests use uniquely created synthetic spaces and clean them up after the test.

```powershell
Set-Location backend
..\.venv\Scripts\python.exe -m pytest -q

# With a backend API key, opt in to the two isolated live tests.
$env:LABTRACE_LIVE_GENIFFY = '1'
..\.venv\Scripts\python.exe -m pytest -q tests\test_live_memory.py
Remove-Item Env:LABTRACE_LIVE_GENIFFY

Set-Location ..\frontend
npm.cmd run typecheck
npm.cmd run build
```

## Privacy and limitations

Use only synthetic or consented technical data. Confirmed outcome sharing excludes account identity and freeform feedback. Keep personal data out of incident reports, memory questions and corrections. Geniffy retains scoped evidence, with a separate private forget action. QR links use the current frontend origin and require authentication; a phone needs a reachable deployment origin.

Phase 1 uses a fixed floor plan and action catalogue, seeded demo authentication, SQLite and request-driven memory processing checks. Demo users and passwords are public examples. There is no production deployment, automatic equipment monitoring or institution-level validation.

## Team and submission

The project repository is maintained under [24f2006234](https://github.com/24f2006234). The event's published submission requirements are in the [Studio1 rulebook](https://www.buildathon.studio1hq.com/rulebook).
