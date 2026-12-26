# Architecture and handoff

## Runtime

The React client in [frontend/](../frontend/) is the only UI. Vite preserves the existing public assets, Tailwind styles, Motion transitions, React Router paths, table controls, charts and QR scanner. The original service and fixtures remain available for the isolated demo.

1. A protected visit triggers TanStack Query. The session loader checks the server cookie and fetches the authorised inventory, incidents, dashboard, workspace and staff queue.
2. [The adapter](../frontend/src/services/workspace.ts) translates IDs, status and severity values, roles and UTC timestamps into the original domain types. The Zustand snapshot is held in memory. The query stores a completion marker. After mutations the client reloads the snapshot. It also rechecks on focus and periodically. A later load aborts the previous one.
3. The FastAPI origin guard checks mutations. Dependencies load the signed-in account from a hashed session token. SQLAlchemy queries constrain access by organisation, student ownership and session owner. Administrator changes to role or active status revoke affected logins.
4. SQLite remains authoritative. Geniffy is used for contextual evidence only. No provider credentials are embedded in the client.

The live UI starts empty. Authenticated failures show an error or a new login prompt. The role picker explicitly reloads a browser-local workspace. The landing preview and public PC-07 comparison are isolated illustrations. Theme and navigation preferences are local. Live drafts and operational data are never written to the demo repository.

## Directory conventions

- Keep route registration in [main.tsx](../frontend/src/main.tsx), screen components in [pages/](../frontend/src/pages/) and navigation in [layouts/](../frontend/src/layouts/).
- Place shared visual controls in `components/ui/`. Keep AI and Geniffy interfaces in their respective `features/` folders. Store domain models in `domain/`, HTTP adapters in `services/`, Zustand state in `stores/` and sample fixtures in `mocks/`.
- Run TypeScript unit tests from `frontend/tests/unit/` and browser scenarios from `frontend/tests/e2e/`. The full-stack harness provisions its own test database.
- Keep API handlers in [backend/app/routers/](../backend/app/routers/) and reusable logic in [backend/app/services/](../backend/app/services/). The SDK boundary stays in [memory.py](../backend/app/memory.py). The database and backend entry points retain their original paths.

## Persistence

| Tables | Model and boundaries |
| --- | --- |
| users, login_sessions | User belongs to one organisation. A session references one user and expires after eight hours. |
| laboratories, equipment | Organisation owns labs. A device has a laboratory, position and lab-unique code. QR links use the immutable database ID. |
| incidents, troubleshooting_sessions | The reporter owns the incident. Sessions reference the incident and the account that can record outcomes. |
| outcomes, memory_events | One recorded result per action and session. Each consented destination has a separate event with a stable source key. |
| software_setups, outcome_software_setups | Staff-confirmed revisions of a workstation's approved Python environment, version, packages and verification date. Confirmed software outcomes reference the revision used by the workflow. |
| account_settings, lab_layouts, archived_assets | New optional side tables for profile flags, read markers, lab layout and soft archival. |
| incident_details, incident_activity, work_orders | New supplemental report fields, assignment, scoped evidence and comments, scheduled work and findings. |

The [migration](../backend/migrate.py) uses the existing engine. No historical migrations or upload tree were supplied. Attachments are validated bounded JSON data URLs under the incident's access policy. No public file server is required. The workspace includes accessible evidence, which limits scale. Consider separate protected binary storage and incremental queries for larger datasets.

## Troubleshooting and evidence

[The planner](../backend/app/services/planner.py) ranks only approved actions. Memory OFF receives no historical briefing. ON retrieves Geniffy equipment and lab evidence using organisation and asset IDs from authorised records. For a software workflow on a workstation with a setup, the planner uses shared local outcomes for that workstation and category and checks their setup versions before ranking. It shows prior successful outcomes separately when their setup is outdated or was never recorded. An open workflow on an earlier setup must be regenerated before recording a new outcome. Both modes use the same baseline and engine fallback. The browser displays the actual engine and retrieval state. Assistant search, text/log parsing, compatibility matching and scoring are local rules. Raw provider context is rendered as text. It cannot create an executable step.

[The outcome service](../backend/app/services/events.py) queues only confirmed worked or failed results for the requested destinations. Lab publishing additionally requires successful staff repair and equipment sharing. Private memory is scoped to the signed-in account. Freeform comments, attachments and identities are excluded from generated Geniffy observations. Review technical identifiers, questions and confirmed corrections for personal data before submitting. Gemini may receive technical symptoms and asset specifications if enabled.

SQLite shared outcomes can be visible while a Geniffy event is pending. Check the source status separately. Private deletion clears the user's Geniffy space and marks its events deleted. Operational incident and outcome history remains. The original scripted comparison never calls provider APIs.

## Verified fixes and follow-up

The client moved into `frontend/` with its Git history. All 54 original client files were accounted for. Both the launch script and the isolated browser harness use the new path. The reorganisation left the backend and SQLite file byte-for-byte unchanged.

The equipment route matcher now requires an actual ID before matching an optional backend field. This prevents an empty route from selecting the first demo asset. UTC parsing, archive-aware dashboard totals, duplicate-code handling, assignment controls and migration preservation have local coverage. Provider verification remains outstanding. The development Geniffy briefing connector was unavailable in this session, so this handoff is local. Seed data must remain fictional.
