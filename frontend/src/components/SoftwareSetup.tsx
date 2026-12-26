import { useEffect, useState, type FormEvent } from "react";
import { ApiError, message, request } from "../services/api";
import type { SoftwareSetup as Setup } from "../services/contracts";
import { B, date } from "./ui";

export function SoftwareSetup({
  assetId,
  canEdit,
}: {
  assetId: string;
  canEdit: boolean;
}) {
  const path = `/equipment/${assetId}/software-setup`;
  const [setup, setSetup] = useState<Setup | null | undefined>();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    request<Setup | null>(path, "GET", undefined, { signal: controller.signal })
      .then(setSetup)
      .catch((e) => {
        if (!controller.signal.aborted) setError(message(e));
      });
    return () => controller.abort();
  }, [path, reload]);

  function refreshSetup() {
    setSetup(undefined);
    setEditing(false);
    setError("");
    setConflict(false);
    setReload((count) => count + 1);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      setSetup(
        await request<Setup>(path, "PATCH", {
          expected_version: setup?.version ?? 0,
          environment: String(fields.get("environment")),
          python_version: String(fields.get("python_version")),
          packages: String(fields.get("packages"))
            .split("\n")
            .map((value) => value.trim())
            .filter(Boolean),
        }),
      );
      setEditing(false);
    } catch (e) {
      setConflict(e instanceof ApiError && e.status === 409);
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="stack" aria-label="Software setup">
      <h3>Software setup</h3>
      {error && <p role="alert">{error}</p>}
      {setup === undefined && !error && (
        <p role="status">Loading software setup…</p>
      )}
      {(conflict || (setup === undefined && error)) && (
        <B onClick={refreshSetup}>Reload setup</B>
      )}
      {setup === null && !editing && (
        <p>No software setup recorded for this workstation.</p>
      )}
      {setup && !editing && (
        <div className="recall stack">
          <strong>
            {setup.environment} · Python {setup.python_version}
          </strong>
          <small>
            Setup v{setup.version} · Verified {date(setup.verified_at)}
          </small>
          {setup.packages.length > 0 && (
            <p>Course packages · {setup.packages.join(", ")}</p>
          )}
        </div>
      )}
      {canEdit && setup !== undefined && !editing && (
        <B onClick={() => setEditing(true)}>
          {setup ? "Update software setup" : "Record software setup"}
        </B>
      )}
      {editing && (
        <form className="stack" onSubmit={save}>
          <label>
            Approved Python environment
            <input
              name="environment"
              defaultValue={setup?.environment}
              maxLength={80}
              required
            />
          </label>
          <label>
            Python version
            <input
              name="python_version"
              defaultValue={setup?.python_version}
              maxLength={32}
              placeholder="3.11.9"
              required
            />
          </label>
          <div className="stack">
            <label htmlFor="software-setup-packages">
              Course packages, one per line
            </label>
            <textarea
              id="software-setup-packages"
              name="packages"
              defaultValue={setup?.packages.join("\n")}
              placeholder="opencv-python==4.10.0.84"
              maxLength={2020}
            />
          </div>
          <small>
            A changed setup starts a new version. Earlier software fixes need to
            be verified on it again.
          </small>
          <div className="row">
            <B type="submit" variant="default" disabled={busy || conflict}>
              Save software setup
            </B>
            <B
              type="button"
              disabled={busy}
              onClick={() => {
                setEditing(false);
                setError("");
                setConflict(false);
              }}
            >
              Cancel
            </B>
          </div>
        </form>
      )}
    </section>
  );
}
