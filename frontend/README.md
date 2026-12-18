# LabTrace frontend

This is the original LabTrace interface and the only active Vite application. It runs against the FastAPI service in the parent workspace. Start both services from the [workspace root](../README.md). See [setup](../docs/SETUP.md), [API contracts](../docs/API.md) and the [integration report](../docs/INTEGRATION_REPORT.md).

Run `npm ci` here for a fresh install. Use `npm run dev`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` and `npm run preview`. The proxy expects the API on loopback port 8000. Use the same origin as the backend's configured frontend origin.

## Where to make changes

| Location | Responsibility |
| --- | --- |
| [src/main.tsx](src/main.tsx) | React entry point, providers, routes and lazy imports |
| [src/layouts/](src/layouts/) | Navigation, notifications and the workspace shell |
| [src/pages/](src/pages/) | Landing, authentication, dashboards, equipment, incidents, memory and administration |
| [src/components/](src/components/) | Interactive floor plan and shared UI controls |
| [src/features/ai/](src/features/ai/) | Copilot, intake, voice, local analysis and reports |
| [src/features/memory/](src/features/memory/) | Live troubleshooting and Geniffy explorer |
| [src/domain/](src/domain/) | Workspace types, status labels and domain helpers |
| [src/services/](src/services/) | HTTP client, API contracts and adapters |
| [src/stores/](src/stores/) | Zustand workspace state, session handling and actions |
| [src/mocks/](src/mocks/) | Synthetic records and demo scenarios |
| [src/styles/](src/styles/) and [public/](public/) | Shared styles, landing page styles and static assets |
| [tests/unit/](tests/unit/) | Vitest component and adapter tests |
| [tests/e2e/](tests/e2e/) | Playwright browser and full-stack workflows |

Run `npm run test:browser`, `npm run test:ai` or `npm run test:responsive` with the dev server running. Use the [root test harness](../scripts/test_fullstack.py) for live API workflows on isolated data.

## Live and demo access

Open `/sign-in` for the real service. Use `/demo` for local roles and `/comparison` for the standalone simulated PC-07 story. In a demo tab, return to the server using **Profile → Return to live sign in**. Provider keys belong exclusively in the backend environment.

The pre-integration prototype guide is retained in the local backup at `.archive/before-merge/LabTrace/README.md` under the outer workspace.
