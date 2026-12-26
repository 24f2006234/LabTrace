import { demoBuild, live, request } from "../services/api";
import { mutate } from "../stores/workspace";
import { LivePlan, Explorer } from "../features/memory/LiveMemory";
import { ai } from "../features/ai/service";
import {
  AIStamp,
  InputEvidence,
  Sources,
  useContextData,
} from "../features/ai/shared";
import { Copilot, SharedCandidates } from "../features/ai/Copilot";
import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { BrainCircuit, ShieldAlert } from "lucide-react";
import {
  useLab,
  api,
  change,
  preference,
  statusChange,
} from "../stores/workspace";
import {
  types,
  categories,
  done,
  now,
  generic,
  type Incident,
  type Memory,
} from "../domain/models";
import {
  Head,
  B,
  Go,
  Select,
  Stats,
  Empty,
  Pill,
  IncidentRows,
  date,
  matches,
  useFilters,
  FileField,
} from "../components/ui";
import { Missing } from "../layouts/Shell";
import { Timeline } from "./Cases";
const instructions: Record<string, string> = {
  "Check for visible damage":
    "Look for loose external connectors, cracks or an unusual smell. Stop and escalate if anything appears unsafe.",
  "Confirm the symptom":
    "Repeat the original task once, then record the exact message and when it appears.",
  "Review device settings":
    "Compare the selected device and application preferences with the lab configuration. Ask a technician before changing managed settings.",
  "Verify normal operation":
    "Repeat the affected task twice and check whether the original symptom has returned.",
  "Check display cable seating":
    "Inspect the external display lead and check that both ends are secure. Stop for frayed cables or damaged sockets.",
  "Reconnect to campus network":
    "Choose the approved campus network from the network menu. Reopen the affected application to test connectivity.",
  "Reset the IDE workspace":
    "Save your project, close the IDE and open a clean workspace. Keep the original workspace intact.",
  "Restart the workstation":
    "Save your work, close all applications and use Restart from the system menu.",
  "Reconnect the keyboard":
    "Disconnect the external keyboard at the plug, reconnect it and test a few keys in a blank document.",

  [generic[0]]:
    "Look for visible cable damage. Stop immediately if a connector is damaged or hot.",
  [generic[1]]:
    "Open the IDE port menu and compare the selected port with the connected board.",
  [generic[2]]:
    "Check Device Manager for a warning beside the USB device. Leave driver changes to a technician.",
  [generic[3]]:
    "Use another undamaged external USB socket and watch for device detection.",
  [generic[4]]:
    "Repeat the original upload and confirm that the device remains visible.",
  "Connect through the rear USB port":
    "Use an accessible rear USB socket without moving the tower. Select the board again in the IDE.",
};
function Workspace({ i }: { i: Incident }) {
  const { memories, equipment, incidents, memory, online, staff, uid } =
      useLab(),
    [loading, L] = useState(true),
    [busy, A] = useState(false),
    [selected, S] = useState(""),
    [note, N] = useState(""),
    [file, F] = useState("");
  const eq = equipment.find((e) => e.id === i.eq)!,
    history = incidents.filter((x) => x.eq === i.eq && x.id !== i.id);
  const found = memories.filter(
    (m) =>
      !m.invalid &&
      m.eq === i.eq &&
      m.source !== i.id &&
      incidents.find((x) => x.id === m.source)?.category === i.category,
  );
  useEffect(() => {
    if (live) return;
    L(true);
    const timer = setTimeout(() => {
      L(false);
      if (memory && online)
        change((d) => {
          const x = d.incidents.find((x) => x.id === i.id)!;
          for (const m of d.memories)
            if (
              found.some((y) => y.id === m.id) &&
              !x.retrieved.includes(m.id)
            ) {
              x.retrieved.push(m.id);
              m.hits++;
            }
        }, "");
    }, 450);
    return () => clearTimeout(timer);
  }, [memory, online, i.id]);
  const relevant = memory && online && !loading ? found : [],
    conflict = relevant.some((m) =>
      relevant.some((n) => n.action === m.action && n.outcome !== m.outcome),
    );
  const [alternative, regenerate] = useState(false);
  const ctx = useContextData();
  const shared = live ? [] : ai.retrieveSharedExperiences(ctx, i);
  const candidate = shared.find((x) => x.memory.id === i.transfer);
  const plan = live
    ? []
    : ai.generateTroubleshootingPlan(i, relevant, instructions, alternative);
  if (
    candidate &&
    i.category !== "Safety" &&
    !i.steps.some(
      (s) => s.action === candidate.memory.action && s.outcome !== "Attempted",
    ) &&
    !plan.some((s) => s.title === candidate.memory.action)
  ) {
    const item = ai
      .generateTroubleshootingPlan(i, [candidate.memory], instructions)
      .find((s) => s.title === candidate.memory.action);
    if (item)
      plan.unshift({
        ...item,
        reason:
          "Candidate from " +
          candidate.memory.eq +
          ". Verify locally before relying on it.",
      });
  }
  const list = plan.map((s) => s.title),
    current = plan.find((s) => s.title === selected) || plan[0],
    action = current?.title || "",
    finished = i.steps.filter((s) => s.outcome !== "Attempted").length,
    restricted =
      (!staff && current?.warning.startsWith("Technician")) ||
      i.category === "Safety" ||
      current?.warning.startsWith("Stop use");
  async function outcome(result: string) {
    A(true);
    await new Promise((r) => setTimeout(r, 320));
    await api.troubleshooting.record(i.id, {
      action,
      outcome: result,
      recordedAt: now(),
      memoryEnabled: memory,
      recalled:
        relevant.some(
          (m) => m.action === action && m.outcome === "Successful",
        ) &&
        !relevant.some((m) => m.action === action && m.outcome === "Failed"),
      note,
      file,
    });
    if (result !== "Attempted") {
      S("");
      N("");
      F("");
    }
    A(false);
  }
  return (
    <>
      <Head
        title="Troubleshooting"
        sub={live ? "Geniffy · Server workflows" : "Geniffy · Simulated memory"}
      >
        {!live && !demoBuild && (
          <Go to="/comparison?providers=live">Try Gemini + Geniffy on PC-07</Go>
        )}
        <Go to={"/incidents/" + i.id}>{i.id}</Go>
        {!done(i) && (staff || i.reporter === uid) && (
          <Go to={"/analyzer?eq=" + i.eq + "&incident=" + i.id}>
            Analyze evidence
          </Go>
        )}
        <B
          disabled={busy}
          variant="outline"
          onClick={() => {
            preference("memory", !memory);
            S("");
          }}
        >
          Memory {memory ? "on" : "off"}
        </B>
      </Head>
      <div className="trio">
        <div className="stack">
          <section className="card stack">
            <Pill s={i.status} />
            <h3>{i.title}</h3>
            <p>{i.symptom}</p>
            <Pill s={i.severity} />
            <InputEvidence i={i} />
            <Link to={"/equipment/" + i.eq}>
              {i.eq} · {eq.name}
            </Link>
            <small>{eq.spec}</small>
            <p>
              {history.length} previous incidents ·{" "}
              {history.filter(done).length} resolved
            </p>
            <details>
              <summary>Equipment history</summary>
              {history.map((h) => (
                <Link className="item" key={h.id} to={"/incidents/" + h.id}>
                  {h.title} · {h.status}
                </Link>
              ))}
            </details>
            <p>
              <ShieldAlert /> Stop for heat, electrical hazards, physical damage
              or internal repairs.
            </p>
            <B
              disabled={done(i) || i.status === "Escalated"}
              variant="destructive"
              onClick={() =>
                live
                  ? mutate(() =>
                      request("/incidents/" + i.id + "/escalate", "POST"),
                    )
                  : change((d) =>
                      statusChange(
                        d,
                        d.incidents.find((x) => x.id === i.id)!,
                        "Escalated",
                      ),
                    )
              }
            >
              Escalate to technician
            </B>
          </section>
          <div className="card">
            <Timeline i={i} />
          </div>
        </div>
        {live ? (
          <LivePlan i={i} memory={memory} key={i.id + memory} />
        ) : (
          <>
            <section className="card stack">
              <AIStamp title="Troubleshooting copilot" />
              <Copilot i={i} action={current} evidence={relevant} />
              <div className="row spread">
                <h3>Recommended actions</h3>
                <B
                  size="sm"
                  variant="outline"
                  disabled={!online || busy || done(i)}
                  onClick={() => {
                    regenerate(!alternative);
                    S("");
                    N("");
                    F("");
                  }}
                >
                  Regenerate plan
                </B>
              </div>
              <small>
                {alternative
                  ? "Alternative sequence · Different order of diagnostic checks"
                  : "Standard sequence · Prior evidence first"}
              </small>
              <progress value={finished} max={finished + list.length || 1} />
              <small>
                {finished} of {finished + list.length} steps confirmed
              </small>
              {i.steps.map((s) => (
                <div key={s.action}>
                  <Pill s={s.outcome} /> {s.action}
                  <small>{s.note}</small>
                </div>
              ))}
              {done(i) ||
              (!staff && i.status === "Escalated") ||
              i.status === "Awaiting verification" ? (
                <Go to={"/incidents/" + i.id}>Review incident · {i.status}</Go>
              ) : loading ? (
                <p className="skeleton">Preparing checklist…</p>
              ) : !list.length ? (
                <Empty text="Checks complete. Escalate if the problem persists." />
              ) : (
                <>
                  {list.map((s, j) => (
                    <button
                      key={s}
                      disabled={busy}
                      aria-pressed={action === s}
                      className={"item " + (action === s ? "active" : "")}
                      onClick={() => {
                        S(s);
                        N("");
                        F("");
                      }}
                    >
                      {j + 1}. {s}
                      {relevant.some(
                        (m) => m.action === s && m.outcome === "Failed",
                      ) && <Pill s="Failed before" />}
                    </button>
                  ))}
                  <div className="recall stack">
                    <b>
                      {action} · {current.outcome}
                    </b>
                    <p>
                      {current.description} {current.reason}
                    </p>
                    {current.warning && <strong>{current.warning}</strong>}
                    {!restricted && (
                      <>
                        <p>{current.instructions}</p>
                        <small>Expected · {current.expected}</small>
                      </>
                    )}
                    {current.sources.length ? (
                      <Sources rows={current.sources} />
                    ) : (
                      <small>
                        Evidence · {i.id} · {i.title}
                      </small>
                    )}
                  </div>
                  <label>
                    Observation or reason to skip
                    <textarea
                      value={note}
                      onChange={(e) => N(e.target.value)}
                    />
                  </label>
                  <FileField value={file} set={F} />
                  <div className="row">
                    {["Attempted", "Successful", "Failed", "Skipped"].map(
                      (s) => (
                        <B
                          variant={s === "Successful" ? "default" : "outline"}
                          key={s}
                          disabled={
                            busy ||
                            (s === "Skipped" ? !note.trim() : restricted)
                          }
                          onClick={() => outcome(s)}
                        >
                          {s}
                        </B>
                      ),
                    )}
                  </div>
                  {busy && (
                    <p role="status">
                      {memory && online
                        ? "Processing new memory…"
                        : "Recording outcome locally…"}
                    </p>
                  )}
                </>
              )}
            </section>
            <section className="card stack">
              <h3>
                <BrainCircuit /> Geniffy · simulated
              </h3>
              <p role="status">
                {!online
                  ? "Memory service unavailable"
                  : !memory
                    ? "Memory off"
                    : loading
                      ? "Retrieving memory…"
                      : !relevant.length
                        ? "No relevant memory"
                        : conflict
                          ? "Conflicting memories · check evidence"
                          : "Memory available"}
              </p>
              <p>
                Matches require the same device and issue category. Verified
                successes rank first. Failed actions move to the end.
              </p>
              <SharedCandidates i={i} rows={shared} />
              {relevant.map((m) => (
                <div className="recall" key={m.id}>
                  <Pill s={m.type} />
                  <small>
                    {m.verified ? "Verified" : "Unverified"} · {m.note}
                  </small>
                  <p>{m.action}</p>
                  <Link to={"/memory/" + m.id}>{m.id}</Link> ·{" "}
                  <Link to={"/incidents/" + m.source}>{m.source}</Link>
                </div>
              ))}
            </section>
          </>
        )}
      </div>
    </>
  );
}
function Evidence({ m }: { m: Memory }) {
  const { equipment, staff, incidents, uid } = useLab(),
    nav = useNavigate(),
    [action, A] = useState(m.action),
    [note, N] = useState(m.note),
    e = equipment.find((e) => e.id === m.eq)!;
  function patch(values: Partial<Memory>) {
    change((d) => {
      Object.assign(
        d.memories.find((x) => x.id === m.id)!,
        values,
        { updated: now() },
      );
    });
  }
  return (
    <>
      <Head
        title={m.id}
        sub={
          live
            ? "Confirmed technical outcome · SQLite"
            : "Geniffy · simulated equipment memory"
        }
      >
        <Go to={"/incidents/" + m.source}>Source {m.source}</Go>
        <Go to={"/equipment/" + m.eq}>{m.eq}</Go>
      </Head>
      <section className="card stack">
        <div className="row">
          <Pill s={m.type} />
          <Pill
            s={m.invalid ? "Invalid" : m.verified ? "Verified" : "Unverified"}
          />
          {!live && m.hits + " retrievals"}{" "}
          {m.confirmedBy && (
            <small>
              Human-confirmed outcome ·{" "}
              {m.verified ? "Staff verified" : "Pending staff review"}
            </small>
          )}
        </div>
        <p>{m.symptom}</p>
        <h2>{m.action}</h2>
        <p>
          Outcome · {m.outcome} · {m.note}
        </p>
        <small>
          Created {date(m.date)} · Updated {date(m.updated)}
        </small>
        <h3>
          {m.verified && m.outcome === "Successful"
            ? "Verified guide"
            : "Evidence and compatibility"}
        </h3>
        {!live && m.outcome === "Successful" && !m.invalid && (
          <ol className="list-decimal pl-5">
            <li>Confirm that the symptoms and equipment match the source.</li>
            <li>{instructions[m.action] || m.action}</li>
            <li>
              Repeat the original task and document whether the symptom returns.
            </li>
          </ol>
        )}
        <details>
          <summary>Original evidence · {m.source}</summary>
          {incidents
            .find((i) => i.id === m.source)
            ?.steps.map((s, k) => (
              <p key={k}>
                {s.action} · {s.outcome} · {s.note}
              </p>
            ))}
        </details>
        <p>
          {e.name} · {e.spec}
        </p>
        <p>
          {m.eq} · {incidents.find((i) => i.id === m.source)?.category}.{" "}
          {live
            ? "Only server-approved steps are available in troubleshooting."
            : m.invalid
              ? "Excluded from recommendations."
              : m.outcome === "Failed"
                ? "Moves this action behind other checks."
                : m.outcome === "Successful"
                  ? "Promotes this action before generic checks."
                  : "Observation only."}{" "}
          On another workstation this is a candidate only. Match the model,
          operating system and symptoms first.
        </p>
        <h3>Related experiences</h3>
        {incidents
          .filter((x) => x.eq === m.eq && x.id !== m.source)
          .slice(0, 4)
          .map((x) => (
            <Link key={x.id} to={"/incidents/" + x.id}>
              {x.id} · {x.title} · {x.status}
            </Link>
          ))}
        {live && <Explorer initial={m.eq} />}
        {!live && staff && (
          <>
            <label>
              Correct action
              <input value={action} onChange={(e) => A(e.target.value)} />
            </label>
            <label>
              Evidence
              <textarea value={note} onChange={(e) => N(e.target.value)} />
            </label>
            <div className="row">
              <B
                disabled={!action.trim()}
                onClick={() =>
                  patch({
                    action,
                    note,
                    confirmedBy: undefined,
                    verified: false,
                    type: "Technician observation",
                  })
                }
              >
                Save correction
              </B>
              {m.outcome === "Failed" && !m.verified && !m.invalid && (
                <B
                  variant="outline"
                  onClick={() =>
                    patch({
                      verified: true,
                      type: "Failed attempt",
                      confirmedBy: uid,
                    })
                  }
                >
                  Verify failed outcome
                </B>
              )}
              {m.outcome === "Successful" && (
                <>
                  <B
                    variant="outline"
                    onClick={() =>
                      patch({
                        verified: true,
                        invalid: false,
                        type: "Verified repair",
                        confirmedBy: uid,
                      })
                    }
                  >
                    Verify repair
                  </B>
                  <B
                    variant="outline"
                    onClick={() =>
                      patch({ type: "Temporary workaround", verified: false })
                    }
                  >
                    Mark temporary
                  </B>
                </>
              )}
              <B
                variant="outline"
                disabled={m.invalid}
                onClick={() => {
                  if (confirm("Invalidate this experience?"))
                    patch({ invalid: true, verified: false });
                }}
              >
                Invalidate
              </B>
              <B
                variant="destructive"
                onClick={() => {
                  if (confirm("Delete this memory?")) {
                    change((d) => {
                      d.memories = d.memories.filter((x) => x.id !== m.id);
                      d.incidents.forEach(
                        (i) =>
                          (i.retrieved = i.retrieved.filter((x) => x !== m.id)),
                      );
                      d.notifications = d.notifications.filter(
                        (n) => n.link !== "/memory/" + m.id,
                      );
                    });
                    nav("/memory");
                  }
                }}
              >
                Delete
              </B>
            </div>
          </>
        )}
      </section>
    </>
  );
}
export default function MemoryPage() {
  const { id } = useParams(),
    { pathname } = useLocation(),
    { incidents, memories, equipment } = useLab(),
    f = useFilters(),
    [cat, C] = useState(""),
    knowledge = pathname === "/knowledge";
  if (pathname.startsWith("/troubleshooting")) {
    const i = incidents.find((x) => x.id === id);
    if (id) return i ? <Workspace i={i} /> : <Missing />;
    return (
      <>
        <Head
          title="Troubleshooting"
          sub="Choose an active incident to start or resume a session."
        >
          <Go to="/comparison">Compare Geniffy on and off</Go>
        </Head>
        {f.search}
        <div className="card">
          <IncidentRows
            ids={incidents
              .filter((x) => !done(x) && matches(f.q, x.title, x.id, x.eq))
              .map((x) => x.id)}
          />
        </div>
      </>
    );
  }
  if (id) {
    const m = memories.find((x) => x.id === id);
    return m ? <Evidence m={m} /> : <Missing />;
  }
  const rows = memories
    .filter((m) => {
      const e = equipment.find((e) => e.id === m.eq)!;
      return (
        (!knowledge || (!m.invalid && !m.owner)) &&
        matches(f.q, m.action, m.symptom, m.eq, m.id, e.name) &&
        (!f.eq || m.eq === f.eq) &&
        (!f.lab || e.lab === f.lab) &&
        (!f.category || m.type === f.category) &&
        (!cat || incidents.find((i) => i.id === m.source)?.category === cat) &&
        (!f.status ||
          f.status ===
            (m.invalid ? "Invalid" : m.verified ? "Verified" : "Unverified"))
      );
    })
    .sort((a, b) => b.updated.localeCompare(a.updated) * (f.reverse ? -1 : 1));
  return (
    <>
      <Head
        title={knowledge ? "Knowledge Library" : "Memory Intelligence"}
        sub={
          knowledge
            ? "Shared equipment experiences · Check compatibility before reuse."
            : live
              ? "Shared technical outcomes from accessible incidents · Geniffy processing shown separately"
              : "Geniffy simulation · Recent activity and equipment memories"
        }
      >
        <Go to="/collective">Collective intelligence</Go>
        <Go to="/comparison">Compare on / off</Go>
      </Head>
      {live && !knowledge && (
        <Explorer
          initial={new URLSearchParams(location.search).get("eq") || ""}
        />
      )}
      <Stats
        items={{
          Experiences: rows.length,
          Verified: rows.filter((m) => m.verified).length,
          ...(!live
            ? { Retrievals: rows.reduce((a, m) => a + m.hits, 0) }
            : {}),
          "Failed attempts": rows.filter((m) => m.outcome === "Failed").length,
        }}
      />
      <div className="row">
        {f.search}
        {f.labSelect}
        {f.eqSelect}
        <Select
          all="All memory types"
          options={types}
          value={f.category}
          set={f.C}
        />
        <Select
          all="All verification states"
          options={["Verified", "Unverified", "Invalid"]}
          value={f.status}
          set={f.S}
        />
        <Select
          all="Issue category"
          options={categories.map((x) => ({
            id: x,
            name: x === "Connectivity" ? "USB connectivity" : x,
          }))}
          value={cat}
          set={C}
        />
        {f.sort}
      </div>
      <div className="grid3">
        {!rows.length && <Empty />}
        {rows.map((m) => (
          <Link className="card stack" key={m.id} to={"/memory/" + m.id}>
            <Pill s={m.type} />
            <h3>{m.action}</h3>
            <p>{m.symptom}</p>
            {knowledge && (
              <small>
                Candidate on other devices · Match model, OS and symptoms before
                use.
              </small>
            )}
            <small>
              {m.eq} · {equipment.find((e) => e.id === m.eq)?.name} · {m.source}
            </small>
            <small>
              {m.invalid ? "Invalid" : m.verified ? "Verified" : "Unverified"} ·{" "}
              {date(m.updated)}
            </small>
          </Link>
        ))}
      </div>
    </>
  );
}
