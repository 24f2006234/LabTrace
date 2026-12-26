# API and integration map

Base path `/api`. See [OpenAPI](http://127.0.0.1:8000/docs) for request schemas and [typed wire models](../frontend/src/services/contracts.ts) for the browser contract. The retired reference files below are under `.archive/reference-frontend/src/`. Their UI and styles are excluded from the runtime. The reference used a same-origin fetch client and an HttpOnly cookie. The active [fetch client](../frontend/src/services/api.ts) includes credentials, supports abort signals, time limits, query strings, JSON, FormData and empty 204 responses. The supplied API uses JSON. It offers no multipart route, token refresh, WebSocket or streaming protocol.

**Access** uses the actor loaded from the server cookie. Member means a signed-in user in the relevant organisation. Student incident access is limited to their own reports. Staff means technician or administrator. Admin means administrator. Public routes are identified explicitly.

| Current UI / reference | Method and path | Request → response | Access |
| --- | --- | --- | --- |
| Startup / server | GET /health | Empty → status | Public |
| Public / main | POST /auth/login | username, password → id, username, name, role and session cookie | Public |
| service / main | GET /auth/me | Cookie → current user | Member |
| Shell, Admin / layouts/Shell | POST /auth/logout | Cookie → 204 and expired cookie | Cookie if present |
| All protected pages / new | GET /workspace | Empty → scoped users, preferences, layouts, archived IDs, details, activities, attempts, session summaries and staff jobs | Member |
| Admin / new | PATCH /profile | name, username, mute, private → current user | Self |
| Admin / new | POST /users, PATCH /users/{id} | name, username, role, active, lab_id, initial password on create → public user | Admin |
| Shell, Admin / new | POST /notifications/read | ids array → 204 | Self |
| Assets, Floor / layouts/Shell | GET /laboratories | Empty → Lab array | Member |
| Assets / new | POST /laboratories, PATCH /laboratories/{id} | name, location, supervisor, cols, archived → id | Admin |
| Assets, Floor, scan / pages/Operations | GET /equipment, GET /equipment/{id} | Optional lab_id for list → Asset array or Asset with incidents and outcomes | Member |
| Assets / pages/Operations | POST /laboratories/{id}/equipment | asset_code, name, equipment_type, manufacturer, model, operating_system, specifications, position, status → Asset | Admin |
| Assets / new | PATCH /equipment/{id} | name, laboratory_id, equipment_type, status, optional description and archive flag → Asset | Admin |
| Assets / pages/Operations | PATCH /equipment/{id}/status | status → Asset | Staff |
| Equipment specifications | GET /equipment/{id}/software-setup | Empty → current environment, Python version, packages, verification date and version, or null | Member |
| Equipment specifications | PATCH /equipment/{id}/software-setup | environment, python_version, packages and expected_version → current setup. Send expected_version 0 for the first setup. | Staff |
| Cases / pages/Incidents | GET /incidents | Optional lab_id and offset → newest first, 100 reports per page | Member |
| Cases / pages/Incidents | POST /incidents | equipment_id, symptoms, category, severity and optional details → Report | Member |
| Cases, Analyzer / new | PATCH /incidents/{id} | comment or evidence, and staff-only technician_id, severity or status → Report | Member with incident access |
| Cases, Memory / pages/Incidents | POST /incidents/{id}/escalate | Empty → Report | Member with incident access |
| Cases / pages/Incidents | POST /incidents/{id}/resolve | Empty → Report, active sessions closed | Staff |
| Operations, Analytics / pages/Operations | GET /dashboard/stats | Optional lab_id → total, distribution, active, resolved, recent, attention, memories | Member |
| Operations / pages/Incidents | GET /maintenance/queue | Optional lab_id → incidents, equipment, recurring | Staff |
| Operations, Health / new | POST /maintenance/jobs, PATCH /maintenance/jobs/{id} | equipment_id, technician_id, date, note, status → id | Staff |
| LiveMemory / pages/Incidents | POST /troubleshooting/start | incident_id, memory_enabled → Session | Member with incident access |
| LiveMemory / pages/Incidents | GET /troubleshooting/{id} | Empty → Session with workflow, outcomes, visible events and setup_changed | Owner or staff |
| LiveMemory / pages/Incidents | POST /troubleshooting/compare | incident_id → off, on, changed | Member with incident access |
| LiveMemory / pages/Incidents | POST /troubleshooting/{id}/outcomes | action_id, result, feedback, share_technical_outcome, save_private → Session | Session owner, technician-only checks enforced |
| LiveMemory / pages/Incidents | POST /maintenance/{incident}/repair | approved action_id, worked/failed result, feedback, share_technical_outcome, publish_to_lab, optional setup_version → Session | Staff |
| LiveMemory / layouts/Shell | GET /memory/status | Empty → connected, unavailable or unconfigured status | Member |
| LiveMemory / pages/Memory | GET /memory/equipment/{id}, GET /memory/me | Empty → status, briefing, events | Authorised equipment or self |
| LiveMemory / pages/Memory | POST /memory/equipment/{id}/query | question → scope, context | Member |
| LiveMemory / pages/Memory | POST /memory/correct | equipment_id, numeric memory_id, text, confirmed_technical true → 204 | Staff |
| LiveMemory / pages/Incidents | POST /memory/events/{id}/retry | Empty → event and status | Owner or authorised staff for nonprivate events |
| LiveMemory / pages/Memory | DELETE /memory/me | Empty → 204 after provider success | Self |

The original GET /laboratories/{id}/equipment and GET /incidents/{id} remain available. The premium client uses the complete scoped catalog and workspace for floor plans and incident detail to avoid a request per row.

## Mapping details

- Server roles student, technician and admin map to Student, Technician and Administrator. The legacy email field holds the username in live mode. Role selection is never sent to login.
- Conditions operational, attention, faulty and maintenance map to Operational, Attention needed, Fault reported and Under maintenance. Offline is demo only.
- The planner accepts usb, software, network, display and other. The adapter preserves the displayed category in details. Critical priority uses high plus a persisted critical flag. Details can hold title, start time, specialization, unconfirmed hypotheses, text, log, transcript, language and validated attachments. File bytes never enter a Geniffy observation.
- The server records worked, failed, unable or technician. Only worked and failed qualify for explicit memory saving. SQLite outcome IDs, event IDs, Geniffy source IDs and Geniffy memory IDs are distinct. Correction uses the memory ID returned by context.
- A missing session returns 401. Forbidden roles or invalid mutation origins return 403. Inaccessible records return 404. Conflicts return 409, invalid fields 422 and provider-only operations can return 503. The UI displays failure information without switching modes.
- Dashboard charts and CSV, text reports, QR generation, browser dictation and local analysis do not require independent HTTP endpoints. The technical status and test coverage of each feature are detailed in [the report](INTEGRATION_REPORT.md).
