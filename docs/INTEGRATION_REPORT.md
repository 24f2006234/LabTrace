# LabTrace integration report

## What was merged

The premium client moved from `LabTrace/` to **frontend/** and is the only active UI. Its original README describes the mock-only prototype. The source contains the branded landing photographs, Inter and JetBrains Mono, Tailwind, React Router, Motion, Zustand, the SVG floor, role dashboards, QR scanner, assistant, Copilot, AI intake, intelligence pages and isolated comparison. The other client had three page modules, a compact operations shell and a relative /api fetch layer. Its payloads and cookie behaviour matched the FastAPI routers. No visual components or CSS were ported from it.

| Before | After |
| --- | --- |
| LabTrace/ with its own .git, src, public and npm lockfile | frontend/ with its existing Git history, separated source directories and test suites |
| frontend/ with a second package manifest and lockfile | .archive/reference-frontend/ including original assets, lockfile and local dependencies |
| backend/app, backend/tests, requirements.txt, seed.py, labtrace.db | Same paths, plus migration, supplemental workspace service, router and tests |
| Outer README, environment example and GitHub Actions | Updated plus docs/ and scripts/ |

At intake, the outer folder had no Git repository. The nested main branch pointed to 4f45659 and tracked only README.md, which already had local changes. The client source and lockfile were untracked. The original nested repository moved intact to frontend/ locally. The workspace root now tracks the full application based on GitHub commit 53e3d08. The frontend is included as ordinary files so a clone needs no submodule setup.

### Recovery and baseline

- The pre-reorganisation snapshot at `.archive/before-layout/` contains 88 verified files, including the integrated frontend under its former `LabTrace/` name and the database after initial startup. The active frontend repository passed Git integrity verification after the move.

- Before editing source, 86 non-generated files were copied and hash-verified under `.archive/before-merge/`. The complete Git bundle at `.archive/history.bundle` passed verification. The bundle contains committed history only. The snapshot includes untracked files and the existing database. Keep the archive private and outside version control.
- To recover separately, copy `.archive/before-merge` into a new empty workspace. Its original premium source is in LabTrace/, its reference UI is in frontend/ and its backend is in backend/. The original .git remains in the active client. Use the bundle for a separate history checkout if required. Avoid overwriting the active database.
- No existing .env, upload tree, migration framework, Docker files, extra Python projects, duplicate source hashes or additional Git repositories were found. Generated directories were excluded from source review. Both applications had independent npm manifests and Vite/TypeScript configuration. Server configuration came from backend/app/config.py and the outer environment example.
- Baseline used the backend working directory and `python -m uvicorn app.main:app --port 8000` against a disposable copy. Health was OK through the reference client on localhost:5173. The premium client ran with `npm run dev -- --port 5174 --host 127.0.0.1`. Both production builds passed. The prototype passed lint and 24 tests. The API passed six tests and skipped two opt-in checks. No standalone reference UI test script existed.
- The supplied SQLite file initially contained 3 users, 1 laboratory, 24 devices and zero rows in each of login_sessions, incidents, troubleshooting_sessions, outcomes and memory_events. Its original SHA-256 was `974271A38E3DFEA81CAA38DFF431A37C0FE93BA3D2140E993720A25EE2FB1E28`. All writes during verification used copies or fresh temporary databases. The first local launch subsequently added six tables and verified the original rows were unchanged. An isolated test applied migration twice and compared every original row before and after.

## Feature results

PASS means the stated scope was exercised. PARTIAL identifies limited coverage or a narrower implementation. BLOCKED denotes missing provider access. NOT IMPLEMENTED describes a missing live capability. Browser tests on the simulated UI do not count as provider verification. See [API.md](API.md) for methods, request/response contracts, access and reference modules.

| Feature | Frontend | Backend | Database | Integration status | Test result |
| --- | --- | --- | --- | --- | --- |
| Authentication and logout | Public, Shell, Admin | auth login, me, logout | login_sessions | PASS | PASS |
| Student self-registration | Public demo form | No public enrolment policy or endpoint | None | NOT IMPLEMENTED | NOT TESTED |
| Password recovery | Demo form only | No recovery endpoint or mail service | None | NOT IMPLEMENTED | NOT TESTED |
| Role and ownership | Shell, protected routes | Actor, require, scoped access | users, organisation and owner IDs | PASS | PASS |
| Admin provisioning and profile | Admin | users, profile | users, account_settings | PASS | PASS |
| Student dashboard | Operations | stats, catalog, workspace | scoped records | PASS | PASS |
| Technician dashboard | Operations | queue, jobs, assignments | incidents, work_orders | PASS | PASS |
| Admin dashboard | Operations, Analytics | stats, workspace | inventory, users, reports | PASS | PASS |
| Laboratories | Assets | list, create, update and archive | laboratories, lab_layouts | PASS | PASS |
| Equipment | Assets | catalog, details, status, edit and archive | equipment, archived_assets | PASS | PASS |
| Floor plan | Floor, Assets | position and columns | equipment, lab_layouts | PASS | PASS |
| QR generation | Assets | database ID route | equipment | PASS | PASS |
| QR scanning | Scan | equipment lookup | equipment | PASS | PASS for uploaded QR, camera NOT TESTED |
| Incident creation | Cases | POST incidents | incidents, incident_details | PASS | PASS |
| Assignment, severity, comments and resolution | Cases | patch, escalate, resolve, repair | incident_details, incident_activity, outcomes | PASS | PASS |
| Troubleshooting and resumption | Memory, LiveMemory | start, session, compare, outcomes | troubleshooting_sessions, outcomes | PASS | PASS |
| Gemini ordering | LiveMemory engine label | optional existing Gemini client | workflow JSON | PARTIAL | BLOCKED |
| Text classification | Intake, Analyzer | local rules, server saves reviewed fields | incident_details | PARTIAL | PASS for local DNS classification |
| Visual fault analysis | Image capture and manual review | No vision provider route | Evidence fields only | NOT IMPLEMENTED | PASS for unavailable state, provider NOT TESTED |
| Voice reporting | Voice | Browser recognition or edited transcript | evidence fields | PARTIAL | PARTIAL, simulated microphone only |
| Error logs | Analyzer | local parsing, no server inference | incident evidence | PARTIAL | PASS for local rules |
| Geniffy outcome consent and retry | LiveMemory | events, memory adapter | outcomes, memory_events | PARTIAL | PASS for retry state, live provider BLOCKED |
| Memory retrieval and ON/OFF | LiveMemory | single shared planner | stored workflow and events | PARTIAL | PASS for local compare and mocked recall, provider BLOCKED |
| Corrections and private deletion | Explorer | context, correct, me | event state | PARTIAL | PARTIAL, mocked context and correction, role and private isolation tests |
| Knowledge library | Memory | scoped shared outcomes | SQLite, separate from provider status | PARTIAL | PASS for authorised list view |
| Root cause intelligence | Intelligence | No real dependency topology or review API | None | NOT IMPLEMENTED | PASS for pending screen, live review NOT TESTED |
| Collective intelligence | Intelligence | Local matching of authorised shared outcomes | existing outcomes | PARTIAL | PARTIAL, empty state and demo matching |
| Maintenance and repair | Operations, Health | queue, jobs, repair | work_orders, outcomes | PASS | PASS |
| Maintenance scoring | Health | Local heuristic over real records | equipment, incidents | PARTIAL | PASS for rendering and demo rules |
| Analytics | Analytics | stats and scoped workspace | SQLite | PASS | PASS for route and key totals |
| Notifications | Shell, Admin | Derived changes and receipt endpoint | account_settings | PASS | PASS for read-all |
| Settings | Admin | profile and personal flags | account_settings and local theme | PASS | PASS |
| Evidence files | Cases, Analyzer | JSON validation and ownership checks | incident_details and incident_activity | PASS | PASS for text, PNG storage and invalid attachment rejection |
| Health reports | Health | Local calculations and export controls | live scoped rows | PARTIAL | PASS for report generation, export NOT TESTED |
| Assistant | Assistant, Copilot | Local intent rules, approved server actions | scoped records | PARTIAL | PARTIAL, demo checks only for global assistant |
| Persistence | Service reload | Scoped SQLAlchemy queries | SQLite | PASS | PASS after API restart |

### Verification and fixes

- `pip check` passed. An isolated offline `npm ci` installed 362 packages from the lockfile. No dependency or framework version changes were required. npm warned about the existing ESLint version and esbuild script approval. Starlette reported a test-client deprecation warning. These did not block builds or tests.
- Backend pytest passed 13 tests with two live tests skipped. Frontend type checking, ESLint, 27 Vitest tests and production build passed. The original browser workflow, AI workflow and 14-route responsive suite passed. The responsive suite used 320, 375, 768, 1024, 1440 and 1920 pixels.
- The full-stack browser harness used a fresh synthetic SQLite file, the real FastAPI and Vite processes, no live providers and an isolated browser. It covered all roles, report submission with a file, QR generation and decode, session restoration, comparison, failed outcome with a retry event, successful resolution, escalation, technician assignment and repair, comments, work orders, admin totals, account creation, a new student's restricted list, profile changes, device creation, notifications, report generation, local log analysis, unavailable vision, theme persistence, logout and API restart. It checked for page errors, unexpected HTTP failures and console errors. Anonymous protected-route probes expect 401. No physical camera or microphone was used. The API suite separately checked that safety reports escalate and block student workflows. SQLite integrity checks passed with no foreign key violations.
- Screenshots in `.archive/baseline` and `.archive/final` cover 12 original demo views at the five requested widths. 36 of 60 images matched byte for byte. Differences include the return-to-live link on authentication cards, small time-dependent text changes and mobile rendering during transitions. The sampled equipment and maintenance screens retained the layout. Live routes were checked for horizontal overflow across the same five widths. The stylesheet, brand assets, navigation structure and animations were retained.
- The demo browser test exposed an optional-ID comparison that selected PC-01 during Add equipment. Requiring an actual route ID fixed it. The adapter also handles duplicate codes and UTC timestamps. Browser test locators were narrowed to visible status pills, the first dashboard heading and the equipment dialog to avoid ambiguous controls.
- The single launcher started both services against the isolated migrated copy and returned health OK via the Vite proxy. Verification servers were stopped afterwards.

## What remains local or unavailable

The original fixture arrays, demo-password handling, local recovery, mock AI scenarios, demo role changes, simulated private memory and PC-07 story are isolated from real API writes. Live snapshot failures never load those records. A demo role is a local choice only. Live drafts are disabled. Notifications are derived from visible incidents and maintenance updates. There is no push delivery. Hardware monitoring, raw audio storage, multimodal inference, topology discovery, cross-device candidate transfer tracking, automatic repair verification, provider retrieval counts and shared-source deletion have no supported server contract. The supplied cookie protocol has no refresh token.

The local planner, consent and retry paths are usable without keys. Live Geniffy and Gemini need valid server credentials and network access. No live provider call was verified in this session. The Geniffy project briefing connector was unavailable. Repository guidance and the existing integration boundary were used, with decisions saved in [ARCHITECTURE.md](ARCHITECTURE.md). The full workspace loads scoped evidence in memory, suitable for this small demonstration. The staff triage endpoint retains the original recent-100 incident window. The full incident list pages beyond that window.

## File inventory

- Created `backend/migrate.py`, `backend/app/routers/workspace.py`, `backend/app/services/workspace.py`, `backend/tests/test_workspace.py`, `frontend/src/features/memory/LiveMemory.tsx`, `frontend/src/services/{api,contracts,workspace}.ts`, `frontend/tests/unit/workspace.test.ts`, `frontend/tests/e2e/live-workflows.mjs`, `scripts/{dev,test_fullstack}.py` and `docs/{ARCHITECTURE,API,SETUP,INTEGRATION_REPORT}.md`.
- Updated outer README, .env.example, .gitignore and .github/workflows/verify.yml. Updated backend/app auth, config, main, models, schemas, routers/catalog, routers/workflows and services/access. The SDK adapter, planner, event publisher, seed fixture, requirements and original tests are intact.
- Updated frontend README, .env.example, npm scripts, TypeScript configuration, Vite configuration and responsive suite. See the [current frontend structure](../frontend/README.md) for the page, component, state, fixture and test locations. Public assets, styling and the lockfile are preserved.
- Archived the original reference frontend as a complete folder. The pre-merge snapshot, Git bundle, screenshots, test copies, capture helper and installation check are local-only under .archive.

## Run

From the outer PowerShell workspace with installed dependencies, run `.\.venv\Scripts\python.exe scripts\dev.py` and open [LabTrace](http://localhost:5173). Use **Sign in** for the server or **Launch demo** for sample data. [Setup](SETUP.md) contains exact install, manual launch, migration, test and build commands.
