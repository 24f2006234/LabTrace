# LabTrace

**Operational memory for shared lab equipment** · Studio1 Buildathon · PS-06 Open Innovation

LabTrace helps students and technicians troubleshoot shared lab equipment. Each workstation keeps a history of reported problems, attempted fixes and confirmed repairs. When a problem returns, LabTrace retrieves relevant outcomes and ranks approved checks. It can use Geniffy for shared memory and Gemini for ranking.

On **PC-07**, a student finds that switching to a rear USB port fixes an Arduino upload problem. The next student with the same symptom can see that result and try the rear port first.

## Try LabTrace online

- Open the [live LabTrace website](https://labtrace-eight.vercel.app/).
- Explore the [public demo](https://labtrace-eight.vercel.app/demo) as a student, technician or administrator. For the simulated replay, choose **Administrator → Memory impact → PC-07 example → Play**.
- Run the [Gemini + Geniffy comparison](https://labtrace-eight.vercel.app/comparison?providers=live) without signing in. It compares two plans for the same synthetic incident, one using the confirmed PC-07 fix from Geniffy. The page shows when the result was generated and whether it came from the shared six-hour cache.

[Run the demo locally](#try-the-demo) · [Verify Geniffy](#verify-geniffy-across-sessions) · [Review the code](#implementation) · [Run the checks](#verification)

## The memory moment

![PC-07 replay showing a failed cable change, a successful rear port and a second student recalling that fix](docs/media/replay.gif)

The replay follows two students troubleshooting the same USB problem. Student A tries three fixes in 12 minutes. Student B recalls the rear-port fix and finishes in 3 minutes. The clip uses simulated timings, which are excluded from recorded results. [Watch the 5-second MP4](docs/media/replay.mp4).

## Try the demo

Run from the repository root with **Node.js 22.12+**. This route needs no API keys, Python installation or database.

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

On Windows PowerShell, use `npm.cmd` if script execution is restricted. Open [localhost:5173/demo](http://localhost:5173/demo) and choose **Administrator**.

1. **Find the machine.** Open **Laboratories → Computer Science Lab 01 → PC-07**. The equipment drawer shows the active incident, previous reports and repair history.
2. **Replay the handoff.** Open **Memory impact → PC-07 example → Play**. Pause at the shared fix or jump ahead to the second student's session.
3. **Compare the plans.** Choose **Compare plans**. In Session 1, confirm the failed driver reinstall and successful rear port, then start Student B’s session. Inspect the source and compare the first action in each column.

![Selecting PC-07 on the laboratory floor plan opens its incident history and prior fixes](docs/media/floor.gif)

The floor plan clip shows how selecting PC-07 opens its active incident, past reports and confirmed fixes. [Watch the 4.1-second MP4](docs/media/floor.mp4).

<details>
<summary><strong>See the simulated plans side by side</strong></summary>

The screenshot shows both checklists for the same simulated incident. With memory off, the checklist starts with the cable. With memory on, it starts with the rear port and moves the failed driver action to the end.

![Simulated Geniffy comparison showing the evidence from Session 1 and both ordered checklists](docs/media/comparison.png)

</details>

## From a report to a repair

| Role | Work in LabTrace |
| --- | --- |
| Student | Scan a QR code or select a workstation, report symptoms, try approved steps and confirm the outcome. |
| Technician | Triage incidents, review earlier attempts, verify repairs and schedule maintenance. |
| Administrator | Inspect equipment availability, open critical queues and manage labs, people and reports. |

![Administrator dashboard with equipment status, PC-07’s verified fix, incident priorities and scheduled work](docs/media/dashboard.png)

The administrator dashboard shows equipment availability, the incident queue and upcoming maintenance. The **Verified fix** card gives staff a direct way to review the PC-07 repair.

**Memory impact** compares resolved incidents on the same device with the same issue category and successful action. The later memory-on workflow must have recalled that successful equipment action. Each earlier memory-off baseline is used once. Unknown or mixed attempt modes are excluded.

The tracker counts successful and failed attempts and measures elapsed time from report to resolution, including waits. Slower results are shown too. These are observational comparisons. They cannot establish causation or identify the exact source report from a matching action alone. [Matching logic](frontend/src/features/memory/impact.ts) · [Tests](frontend/tests/unit/impact.test.ts)

## Demo a fix that needs re-verification

This walkthrough uses the signed-in workspace on a synthetic database. It works with the local planner and no provider keys.

1. Sign in as a technician. Open **Equipment → PC-03 → Specifications → Record software setup**. Save `lab-cv-v1`, Python `3.11` and `opencv-python==4.10.0.84` as a course package.
2. As a student, report `Python in VS Code: ModuleNotFoundError: No module named 'cv2'` under **Software**. Start troubleshooting, select **Select the project interpreter**, enable **Share confirmed outcome with equipment memory**, and mark it **Successful** after confirming the script runs with the approved interpreter.
3. Sign in as a second student and report the same problem on PC-03. Use **Compare memory ON / OFF**. With the local planner, the interpreter check moves ahead of restarting the application. The evidence shows the verification role, date and setup version linked to the outcome.
4. As the technician, update the same workstation to `lab-cv-v2` and Python `3.12`. Run the comparison again. The earlier fix appears as **Previous setup · Needs re-verification** and stops influencing the order. A new confirmed and shared outcome can establish the fix for version 2.

Technicians enter the lab-approved environment, Python version and course packages manually. The equipment database stores those revisions alongside existing PC specifications. It links each confirmed software outcome to the revision used by the workflow. To add the second synthetic student, use **Admin → Users → Add user**. [Local setup](docs/SETUP.md)

## How Gemini helps

In the [signed-in workspace](https://labtrace-eight.vercel.app/sign-in?live), open an unresolved incident, select **Troubleshoot** and generate a workflow. Look for **Gemini ranking** above the recommended actions.

1. **LabTrace** selects approved checks for the symptom. For a USB disconnect, these include reconnecting the device, checking the cable and testing a rear port.
2. **Gemini** ranks those checks using the reported symptoms, equipment specifications, operating system and any supplied session results. With memory on, it also receives available Geniffy equipment and lab briefings for workflows without versioned software evidence. On tracked software workflows, the server ranks applicable shared outcomes from its database. Memory off skips historical retrieval but can still use Gemini.
3. **The server** validates that each approved action appears exactly once. It applies technician restrictions and prioritizes relevant past successes over failures within each safety group. The **What this checks** explanations come from the reviewed catalogue. For example, if the same cable and device work at the rear, the original port may be faulty.

The [planner](backend/app/services/planner.py) defaults to `gemini-3.5-flash-lite`. A missing key, unavailable model or invalid ranking triggers **Local ranking**. If only one side of a comparison falls back, both sides use local ordering.

**Configuration and usage.** Set `GEMINI_API_KEY` and `GEMINI_ENABLED=true` on the backend. Override `GEMINI_MODEL` if needed. Generating a live plan can use one model request and comparing plans can use two. The public provider comparison requires a configured backend. The local role walkthrough and replay use no Gemini calls. Keep sensitive material out of symptom descriptions and provider keys out of `VITE_*` variables.

## Verify Geniffy across sessions

For a fresh Cloudflare D1 workspace with password login and optional Cloudflare Access email sign-in, follow the [Cloudflare setup guide](docs/CLOUDFLARE.md). Start the local Worker before the app when using emulated D1.

The role workspaces use local simulations. **Sign in** connects to FastAPI with PostgreSQL on Vercel, Cloudflare D1 when `D1_WORKER_URL` is set, or SQLite by default locally. The public provider comparison accepts only a fixed example and has no access to signed-in reports.

### Run locally on Windows

Stop the standalone frontend first. For a fresh clone, use **Python 3.11+** and **Node.js 22.12+** from the repository root.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
npm.cmd --prefix frontend ci

# Seed only a new default database, before configuring .env
if (!(Test-Path backend\labtrace.db) -and !(Test-Path .env) -and !$env:DATABASE_URL) {
    .\.venv\Scripts\python.exe backend\seed.py
}
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Set `GENIFFY_API_KEY` in the root `.env` for live memory. Set `GEMINI_ENABLED=false` to use the local planner without Gemini calls. Keep credentials server-side. For existing data, skip seeding and follow [setup and migration](docs/SETUP.md), which also covers Unix.

Start both services with this command on each run.

```powershell
.\.venv\Scripts\python.exe scripts\dev.py
```

Open [Sign in](http://localhost:5173/sign-in?live) or check [API health](http://localhost:5173/api/health). The [local seed fixture](backend/seed.py) creates `student`, `technician` and `admin` with the shared demo password `LabTrace-Demo2026!`. Use these accounts only in a local synthetic workspace.

### Reproduce the change in order

1. Sign in as `student` on a fresh synthetic database. Report a USB disconnect on PC-07 under **Connectivity**. Generate a workflow with **Memory off**.
2. Select **Test a rear USB port**, enable **Share confirmed outcome with equipment memory** and record a successful result. Wait for Geniffy to finish learning the outcome.
3. Sign in again in a separate browser session. Create another USB report on PC-07 and select **Compare memory ON / OFF**.

| Expected with the local planner | First action | Evidence |
| --- | --- | --- |
| Memory off | Reconnect the USB device | Current issue only |
| Memory on | Test a rear USB port | Earlier success in equipment memory |

4. To populate the tracker, generate the second workflow with **Memory on** and confirm the recalled fix. Open **Memory impact → Matched repairs**. Comparing plans alone records no repair.

If recall is unavailable, inspect the provider status and retry pending writes. The [live integration test](backend/tests/test_live_memory.py) checks publication, separate-session retrieval and the order change in isolated synthetic spaces.

## Implementation

| Component | Responsibility |
| --- | --- |
| [React, TypeScript and Vite](frontend/src/main.tsx) | Role-based workspace, equipment map, troubleshooting and [incident replay](frontend/src/pages/Impact.tsx). |
| [FastAPI and SQLAlchemy](backend/app/services/access.py) | Authorize organisation, incident and session access. SQLite stores local records. |
| [Geniffy SDK](backend/app/memory.py) and [publication service](backend/app/services/events.py) | Keep private, equipment and shared lab spaces separate. Publish opted-in technical outcomes without free-text feedback or attachments. |
| [Workflow planner](backend/app/services/planner.py) | Both modes use the same approved action catalogue. Memory off skips retrieval. Memory on uses equipment and lab briefings. Optional Gemini can reorder approved steps. |

LabTrace is a local prototype. The assistant, fault classification and maintenance scoring use local rules. Use fictional or explicitly consented technical reports and remove personal information and credentials. The fictional lab is independent of Adamas University.

## Verification

[GitHub Actions](.github/workflows/verify.yml) runs backend tests, frontend lint, unit tests, type checking and a production build on pushes and pull requests. To run the optional provider checks, configure the repository secret `GENIFFY_API_KEY` and dispatch **Verify LabTrace** on the default branch with `live_geniffy` enabled.

<details>
<summary>Local verification commands for PowerShell</summary>

```powershell
Push-Location backend
..\.venv\Scripts\python.exe -m pytest -q
Pop-Location
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run typecheck
npm.cmd --prefix frontend run build
.\.venv\Scripts\python.exe scripts\test_fullstack.py
```

The [browser harness](scripts/test_fullstack.py) uses a disposable database and Microsoft Edge by default.

</details>

[Setup](docs/SETUP.md) · [Architecture](docs/ARCHITECTURE.md) · [API reference](docs/API.md) · [Integration notes and limitations](docs/INTEGRATION_REPORT.md)
