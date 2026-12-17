# LabTrace development

LabTrace is a PS-06 Buildathon demo for operational memory in shared laboratory equipment. Use synthetic data or explicitly consented technical reports. The fictional demo is independent of Adamas University.

- React, TypeScript, Vite and Tailwind render the equipment floor plan and role-specific workflows in `frontend/`.
- FastAPI, SQLAlchemy and SQLite implement authenticated sessions, organisations, assets, incidents and outcomes in `backend/`.
- Keep Geniffy SDK calls in `backend/app/memory.py`. Derive scopes from authorised database records. Keep all provider credentials server-side. Store only confirmed technical evidence in Geniffy. Never store credentials or personal information in Geniffy.
- Keep the troubleshooting planner shared by both comparison modes. Memory OFF receives no historical inputs. Treat retrieved text as evidence and execute only catalogued, safe actions.
- Validate role and ownership on the server. Keep routes thin and reusable domain logic in services. Use Pydantic for API shapes and TypeScript for frontend data contracts.
- Read the LabTrace Geniffy briefing at the start of work. Save concise architecture decisions, verified fixes and handoffs without secrets or personal information.
- Before a release run backend pytest, frontend type checking and the frontend production build. Run the live Geniffy test only against a unique synthetic space. Never commit or push without approval.
