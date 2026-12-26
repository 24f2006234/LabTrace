# Cloudflare setup for LabTrace

The live app uses D1 when the backend has a D1_WORKER_URL. The existing SQLite file stays untouched. Removing that setting switches back to SQLite. The separate /demo simulation still uses browser data.

## Run with local D1 on Windows

Install the usual frontend and backend dependencies from SETUP.md. In a new checkout, create a root .env from .env.example and generate two independent random values with a password manager. Set SECRET_KEY and D1_SECRET to those values (at least 32 random bytes each). Put the same D1_SECRET value under DB_SECRET in cloudflare/.dev.vars. Set D1_WORKER_URL=http://127.0.0.1:8787. Keep both files private.

Run these commands in PowerShell from the repository root. Only the last command is needed on subsequent starts.

    Set-Location cloudflare
    npm.cmd ci
    .\node_modules\.bin\wrangler.cmd d1 migrations apply labtrace --local
    .\node_modules\.bin\wrangler.cmd dev --local --ip 127.0.0.1 --port 8787

In another terminal from the repository root, seed the local emulator once and start the app.

    .\.venv\Scripts\python.exe backend/seed.py
    .\.venv\Scripts\python.exe scripts/dev.py

Open [live sign-in](http://localhost:5173/sign-in?live) and use a synthetic account from README.md. Never expose the local emulator or demo accounts publicly.

## New hosted database

1. From cloudflare, run `.\node_modules\.bin\wrangler.cmd login` and then `.\node_modules\.bin\wrangler.cmd d1 create labtrace`. Choose a fresh database. Keep the binding named DB.
2. Copy wrangler.jsonc to wrangler.local.jsonc and replace the placeholder database_id in the copy with the new ID. Review the account and ID before applying the baseline. Run the following commands from cloudflare.

       .\node_modules\.bin\wrangler.cmd d1 migrations apply labtrace --remote --config wrangler.local.jsonc
       .\node_modules\.bin\wrangler.cmd deploy --config wrangler.local.jsonc
       .\node_modules\.bin\wrangler.cmd secret put DB_SECRET --config wrangler.local.jsonc

3. Enter a fresh random secret at the prompt. The Worker rejects requests until the secret is set. Configure FastAPI with the same value as D1_SECRET, the HTTPS Worker origin as D1_WORKER_URL, a separate random SECRET_KEY and the exact public HTTPS site origin as FRONTEND_ORIGIN. Use a protected server environment. Never put these secrets in Vite.
4. From the repository root run `.\.venv\Scripts\python.exe backend/d1_admin.py` once. This creates an admin and an empty lab. Save the printed account ID for linking Access. No existing accounts, sessions or reports are copied. Restart FastAPI and use username admin with the password you chose.

## Student sign-up

The Create account page saves new Student accounts to the configured database, including D1. By default (`SELF_SIGNUP=approval`) each new account is disabled until an administrator opens **Users**, filters by **Disabled** and sets it to **Active**. Until then, sign-in with the correct password reports that approval is pending. Sign-up cannot choose a role and only works when the database has exactly one organisation. Requests are limited to 5 per client and 30 overall every 15 minutes. Set `SELF_SIGNUP=open` to activate accounts immediately, or `off` to remove sign-up. Restart FastAPI after changing it.

## Add email login alongside passwords

Serve the built frontend and FastAPI /api routes on one Cloudflare-proxied HTTPS hostname. Restrict direct origin access. Create a self-hosted Access application for **only /api/auth/cloudflare** on that hostname. Enable One-time PIN and allow only intended email addresses. Other app routes continue to use LabTrace sessions. An Access policy on this path does not enforce MFA on password sign-in.

Set ACCESS_TEAM to the team slug, ACCESS_AUD to the application audience and ACCESS_USERS to a JSON mapping of lowercase verified emails to immutable LabTrace user IDs, such as `{"operator@example.invalid":"replace-with-user-id"}`. Restart FastAPI. The live sign-in page now offers Cloudflare Access. FastAPI verifies the signed assertion and checks the linked active account. The session lasts up to eight hours or until assertion expiry, whichever comes first. Access logout can also sign you out of other Access apps. Disable users in LabTrace to revoke current app access immediately.

See [Cloudflare JWT validation](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/) and [Access sessions](https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/session-management/).

## Scope and limits

This adapter targets a small synthetic buildathon workspace. Every database request reads the workspace tables into short-lived server memory, including password hashes and attachments. SQLAlchemy uses an isolated in-memory SQLite transaction. Changed rows and deletes are sent as one D1 batch with a revision check. Concurrent writes can return 409. Refresh before retrying. All writes must go through this Worker. Avoid direct edits to D1 while the app is running.

The Worker's bearer secret grants full database access. Keep it separate from application cookies. For larger datasets or public production traffic, replace full snapshots with scoped queries and add rate limits. The schema generator backend/d1_schema.py defines the baseline and the two software setup tables added by `0003_software_setups.sql`. Apply pending migrations before updating a Worker that uses the new table list.
