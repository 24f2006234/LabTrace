import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { BrainCircuit } from "lucide-react";
import { message, request } from "../../services/api";
import { result } from "../../services/workspace";
import { refresh, useLab } from "../../stores/workspace";
import { B, Go, Pill, Select, Empty, date } from "../../components/ui";
import { done, type Incident } from "../../domain/models";
import type {
  Comparison,
  Session,
  Feed,
  Workflow,
  WorkflowObservation,
  Event,
} from "../../services/contracts";
import { Copilot } from "../ai/Copilot";

function useOperation() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return {
    busy,
    run,
    feedback: (
      <>
        {busy && (
          <p className="skeleton" role="status">
            Processing…
          </p>
        )}
        {error && <p role="alert">{error}</p>}
      </>
    ),
  };
}

function Processing({
  rows,
  reload,
}: {
  rows: Event[];
  reload: () => Promise<void>;
}) {
  const { busy, run, feedback } = useOperation();
  return (
    <>
      {rows.map((e) => (
        <div className="item" key={e.id}>
          <span>
            {e.scope} · {e.status}
            {e.source_id && <small>Source {e.source_id}</small>}
          </span>
          {["queued", "retry"].includes(e.status) && (
            <B
              size="sm"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await request("/memory/events/" + e.id + "/retry", "POST");
                  await reload();
                })
              }
            >
              Retry save
            </B>
          )}
        </div>
      ))}
      {feedback}
    </>
  );
}
function Observations({ plan, historical = false }: { plan: Workflow; historical?: boolean }) {
  const setup = plan.software_setup;
  return (
    <>
      <small>
        {plan.engine === "gemini" ? "Gemini" : "Local catalogue"} · Memory{" "}
        {plan.memory_status}
      </small>
      {setup && (
        <p><strong>{historical ? "Workflow software setup" : "Current software setup"}</strong> · v{setup.version} · {setup.environment} · Python {setup.python_version}</p>
      )}
      {plan.relevant_observations.map((o) => (
        <ObservationCard key={o.action_id} observation={o} historical={historical} />
      ))}
      {plan.outdated_observations?.map((o) => (
        <ObservationCard key={o.outcome_id ?? o.action_id} observation={o} outdated />
      ))}
    </>
  );
}

function ObservationCard({ observation: o, outdated = false, historical = false }: {
  observation: WorkflowObservation;
  outdated?: boolean;
  historical?: boolean;
}) {
  return (
    <div className="recall stack">
      {outdated ? (
        <strong>{o.setup_version ? "Previous setup" : "Setup not recorded"} · Needs re-verification</strong>
      ) : o.outcome_id ? (
        <strong>{historical ? "Confirmed on the workflow’s setup" : "Confirmed on the current setup"}</strong>
      ) : null}
      <span>{o.observation}</span>
      <small>
        {o.outcome_id ? "Local equipment memory" : o.source.replaceAll("_", " ")} ·{" "}
        {o.verification.replaceAll("_", " ")}
        {o.recorded_at && ` · ${date(o.recorded_at)}`}
        {o.setup_version && ` · Setup v${o.setup_version} · ${o.environment}`}
      </small>
      {outdated && <small>Excluded from this checklist’s ranking until confirmed on the current setup.</small>}
    </div>
  );
}

export function LivePlan({ i, memory }: { i: Incident; memory: boolean }) {
  const { staff, user } = useLab(),
    { busy, run, feedback } = useOperation();
  const sessions = (i.sessions ?? []).filter(
    (s) => s.memory_enabled === memory,
  );
  const [chosen, choose] = useState(""),
    [session, setSession] = useState<Session>(),
    [comparison, compare] = useState<Comparison>(),
    [selected, select] = useState(""),
    [note, setNote] = useState("");
  const [share, setShare] = useState(false),
    [personal, setPersonal] = useState(!!user?.private),
    [lab, setLab] = useState(false),
    [repair, setRepair] = useState(false);
  const [loadError, fail] = useState(""),
    [version, retry] = useState(0);
  const summary =
    sessions.find((s) => s.id === chosen) ?? sessions.find((s) => s.mine);
  const id = summary?.id;
  useEffect(() => {
    const controller = new AbortController();
    fail("");
    setSession(undefined);
    if (id)
      request<Session>("/troubleshooting/" + id, "GET", undefined, {
        signal: controller.signal,
      })
        .then(setSession)
        .catch((e) => {
          if (!controller.signal.aborted) fail(message(e));
        });
    return () => controller.abort();
  }, [id, version, summary?.state]);
  const active = session?.id === id ? session : undefined;
  const plan = active?.setup_changed ? undefined : active?.workflow,
    steps = plan?.steps ?? [],
    step = steps.find((s) => s.id === selected) ?? steps[0];
  const editable =
    !done(i) &&
    active?.state === "active" &&
    summary?.mine &&
    !(i.category === "Safety" && !staff);
  const restricted = step?.requires_technician && !staff;
  async function save(path: string, body: unknown) {
    const next = await request<Session>(path, "POST", body);
    choose(next.id);
    setSession(next);
    select("");
    setNote("");
    compare(undefined);
    setRepair(false);
    setLab(false);
    setShare(false);
    await refresh();
  }
  async function reload() {
    if (!active) return;
    const fresh = await request<Session>("/troubleshooting/" + active.id);
    setSession(fresh);
  }
  return (
    <>
      <section className="card stack">
        <h3 className="accent">
          <BrainCircuit /> Troubleshooting copilot
        </h3>
        {sessions.length > 0 && (
          <Select
            label="Session"
            all="Choose session"
            value={id ?? ""}
            options={sessions.map((s) => ({
              id: s.id,
              name:
                new Date(
                  s.created_at.match(/Z|\+\d\d:/)
                    ? s.created_at
                    : s.created_at + "Z",
                ).toLocaleString() +
                " · " +
                s.state +
                " · " +
                (s.memory_enabled ? "ON" : "OFF") +
                (s.mine ? "" : " · read only"),
            }))}
            set={(v) => {
              choose(v);
              select("");
              setNote("");
              setRepair(false);
              setShare(false);
              setLab(false);
            }}
          />
        )}
        {!done(i) && !(i.category === "Safety" && !staff) && (
          <B
            disabled={busy}
            onClick={() =>
              run(() =>
                save("/troubleshooting/start", {
                  incident_id: i.id,
                  memory_enabled: memory,
                }),
              )
            }
          >
            {id ? "Start new workflow" : "Generate workflow"} · Memory{" "}
            {memory ? "on" : "off"}
          </B>
        )}
        {i.category === "Safety" && !staff && (
          <p role="alert">Stop use and wait for a technician.</p>
        )}
        {feedback}
        {loadError ? (
          <p role="alert">
            {loadError} <B onClick={() => retry(version + 1)}>Retry</B>
          </p>
        ) : id && !active ? (
          <p>Loading session…</p>
        ) : null}
        {active?.setup_changed && (
          <p role="alert">The workstation software setup has changed. Start a new workflow to use the current setup.</p>
        )}
        {active && plan && (
          <>
            <p>{plan.issue_summary}</p>
            <small>
              {plan.engine === "gemini" ? "Gemini ranking" : "Local ranking"} ·
              {" "}Server-approved steps · Rule-based follow-up
            </small>
            <Copilot
              key={active.id}
              i={i}
              evidence={[]}
              action={
                step && {
                  ...step,
                  warning: step.requires_technician
                    ? "Technician required"
                    : "",
                  instructions: step.description,
                  expected: "",
                  outcome: "",
                  sources: [],
                }
              }
            />
            <h3>Recommended actions</h3>
            <progress
              value={active.outcomes.length}
              max={active.outcomes.length + steps.length || 1}
            />
            {active.outcomes.map((o) => (
              <div key={o.id}>
                <Pill s={result(o.result)} /> {o.action}
                <small>{o.verification.replaceAll("_", " ")}</small>
              </div>
            ))}
            {editable && step ? (
              <>
                {steps.map((s, n) => (
                  <button
                    key={s.id}
                    className={"item " + (step.id === s.id ? "active" : "")}
                    disabled={busy}
                    aria-pressed={step.id === s.id}
                    onClick={() => {
                      select(s.id);
                      setNote("");
                    }}
                  >
                    {n + 1}. {s.title}
                  </button>
                ))}
                <div className="recall stack">
                  <b>{step.title}</b>
                  <p><strong>What this checks</strong> · {step.reason}</p>
                  {restricted ? (
                    <strong>Technician required</strong>
                  ) : (
                    <p>{step.description}</p>
                  )}
                  <small>{step.source.replaceAll("_", " ")}</small>
                </div>
                <label>
                  Observation or reason to skip
                  <textarea
                    maxLength={500}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </label>
                {staff && active.memory_enabled && (
                  <label className="row">
                    <input
                      type="checkbox"
                      checked={repair}
                      onChange={(e) => setRepair(e.target.checked)}
                    />
                    Record technician repair
                  </label>
                )}
                <small>
                  Confirm only checks performed. Sharing sends the catalogued
                  technical result without comments or attachments.
                </small>
                <label className="row">
                  <input
                    type="checkbox"
                    checked={share}
                    onChange={(e) => setShare(e.target.checked)}
                  />
                  Share confirmed outcome with equipment memory
                </label>
                {repair ? (
                  share && (
                    <label className="row">
                      <input
                        type="checkbox"
                        checked={lab}
                        onChange={(e) => setLab(e.target.checked)}
                      />
                      Publish a successful repair to the laboratory
                    </label>
                  )
                ) : (
                  <label className="row">
                    <input
                      type="checkbox"
                      checked={personal}
                      onChange={(e) => setPersonal(e.target.checked)}
                    />
                    Save private outcome
                  </label>
                )}
                <div className="row">
                  {(["worked", "failed", "unable", "technician"] as const)
                    .filter((x) =>
                      repair
                        ? ["worked", "failed"].includes(x)
                        : !restricted || ["unable", "technician"].includes(x),
                    )
                    .map((x) => (
                      <B
                        key={x}
                        disabled={busy}
                        variant={x === "worked" ? "default" : "outline"}
                        onClick={() =>
                          run(() =>
                            save(
                              repair
                                ? "/maintenance/" + i.id + "/repair"
                                : "/troubleshooting/" + active.id + "/outcomes",
                              {
                                action_id: step.id,
                                result: x,
                                feedback: note,
                                share_technical_outcome: share,
                                ...(repair
                                  ? { publish_to_lab: lab && share, setup_version: plan.software_setup?.version ?? 0 }
                                  : { save_private: personal }),
                              },
                            ),
                          )
                        }
                      >
                        {result(x)}
                      </B>
                    ))}
                </div>
              </>
            ) : (
              <Go to={"/incidents/" + i.id}>Review incident · {i.status}</Go>
            )}
          </>
        )}
      </section>
      <section className="card stack">
        <h3>
          <BrainCircuit /> {plan?.software_setup || comparison?.on.software_setup ? "Troubleshooting evidence" : "Geniffy"}
        </h3>
        {plan && (
          <>
            <Observations plan={plan} historical={active?.state !== "active"} />
            {!plan.relevant_observations.length && !plan.outdated_observations?.length && (
              <Empty text="No supporting observations" />
            )}
          </>
        )}
        <Processing rows={active?.memory_events ?? []} reload={reload} />
        <Go to={"/memory?eq=" + encodeURIComponent(i.eq)}>
          View sources and processing
        </Go>
        <B
          disabled={busy}
          variant="outline"
          onClick={() =>
            run(async () => {
              compare(undefined);
              compare(
                await request<Comparison>("/troubleshooting/compare", "POST", {
                  incident_id: i.id,
                }),
              );
            })
          }
        >
          Compare memory ON / OFF
        </B>
        {comparison && (
          <>
            <p>{comparison.changed ? "Order changed" : "Same order"}</p>
            <div className="grid gap-4 md:grid-cols-2">
              {(["off", "on"] as const).map((mode) => (
                <section key={mode} aria-label={`Memory ${mode.toUpperCase()}`} className="card stack min-w-0">
                  <h3>Memory {mode.toUpperCase()}</h3>
                  {comparison[mode].steps.map((s, n) => (
                    <p key={s.id} className={n === 0 ? "font-semibold" : undefined}>
                      {n + 1}. {s.title}
                    </p>
                  ))}
                  <Observations plan={comparison[mode]} />
                </section>
              ))}
            </div>
          </>
        )}
      </section>
    </>
  );
}

type Context = {
  context?: string;
  memories?: { id: number; title?: string; text?: string }[];
};
export function Explorer({ initial = "" }: { initial?: string }) {
  const { equipment } = useLab(),
    [key, choose] = useState(initial || equipment[0]?.id || "");
  const asset = equipment.find((e) => e.id === key)?.asset;
  const [status, set] = useState("");
  useEffect(() => {
    const c = new AbortController();
    request<{ status: string }>("/memory/status", "GET", undefined, {
      signal: c.signal,
    })
      .then((v) => set(v.status))
      .catch((e) => {
        if (!c.signal.aborted) set(message(e));
      });
    return () => c.abort();
  }, []);
  return (
    <section className="card stack">
      <h3>Geniffy · {status || "Checking connection…"}</h3>
      <Select
        label="Memory space"
        all="My private memory"
        value={key}
        options={equipment.map((e) => ({
          id: e.id,
          name: e.id + " · " + e.name,
        }))}
        set={choose}
      />
      {key && !asset ? (
        <Empty text="Select an available device" />
      ) : (
        <Space key={key} asset={asset?.id} />
      )}
    </section>
  );
}
function Space({ asset }: { asset?: string }) {
  const { staff, incidents } = useLab(),
    { busy, run, feedback } = useOperation();
  const [feed, set] = useState<Feed>(),
    [context, show] = useState<Context>(),
    [error, fail] = useState(""),
    [notice, say] = useState("");
  const path = asset ? "/memory/equipment/" + asset : "/memory/me";
  async function reload(signal?: AbortSignal) {
    fail("");
    set(
      await request<Feed>(path, "GET", undefined, { signal, timeout: 300000 }),
    );
  }
  useEffect(() => {
    const c = new AbortController();
    reload(c.signal).catch((e) => {
      if (!c.signal.aborted) fail(message(e));
    });
    return () => c.abort();
  }, [path]);
  return (
    <>
      {feedback}
      {error && <p role="alert">{error}</p>}
      <div className="row">
        <B
          variant="outline"
          disabled={busy}
          onClick={() => run(() => reload())}
        >
          Refresh processing
        </B>
        <Pill s={feed?.status ?? (error ? "Unavailable" : "Loading…")} />
      </div>
      {feed?.briefing && <p className="recall">{feed.briefing}</p>}
      {feed && !feed.events.length && <Empty text="No saved sources" />}
      <Processing rows={feed?.events ?? []} reload={reload} />
      {feed?.events.map(
        (e) =>
          incidents.some((i) => i.id === e.incident_id) && (
            <Link key={e.id} to={"/incidents/" + e.incident_id}>
              Incident {e.incident_id}
            </Link>
          ),
      )}
      {asset ? (
        <>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const question = new FormData(e.currentTarget).get("question");
              show(undefined);
              run(async () =>
                show(
                  (
                    await request<{ context: Context }>(
                      path + "/query",
                      "POST",
                      { question },
                    )
                  ).context,
                ),
              );
            }}
          >
            <label>
              Technical question only · Omit names and credentials
              <input name="question" required maxLength={500} />
            </label>
            <B disabled={busy}>Ask Geniffy</B>
          </form>
          {context && (
            <div className="recall">
              {context.context || "No context returned"}
              {context.memories?.map((m) => (
                <p key={m.id}>
                  #{m.id} {m.title} {m.text}
                </p>
              ))}
            </div>
          )}
          {staff && (
            <details>
              <summary>Correct a verified memory</summary>
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  run(async () => {
                    await request("/memory/correct", "POST", {
                      memory_id: Number(f.get("id")),
                      equipment_id: asset,
                      text: f.get("text"),
                      confirmed_technical: true,
                    });
                    show(undefined);
                    say("Correction submitted");
                    await reload();
                  });
                }}
              >
                <label>
                  Memory ID from Geniffy context
                  <input type="number" min={1} required name="id" />
                </label>
                <label>
                  Verified technical correction
                  <textarea required name="text" maxLength={500} />
                </label>
                <label className="row">
                  <input type="checkbox" required />I verified this evidence and
                  removed personal or sensitive information.
                </label>
                <B disabled={busy}>Submit correction</B>
              </form>
            </details>
          )}
        </>
      ) : (
        <B
          disabled={busy}
          variant="destructive"
          onClick={() => {
            if (confirm("Permanently clear your private Geniffy space?"))
              run(async () => {
                await request(path, "DELETE");
                say("Private space cleared");
                await reload();
              });
          }}
        >
          Clear private memory
        </B>
      )}
      {notice && <p role="status">{notice}</p>}
    </>
  );
}
