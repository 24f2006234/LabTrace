import { live } from "../../services/api";
import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Network, Monitor } from "lucide-react";
import {
  B,
  Go,
  Head,
  Select,
  Empty,
  Pill,
  date,
  Find,
  matches,
} from "../../components/ui";
import {
  useLab,
  change,
  activity,
  statusChange,
  sync,
} from "../../stores/workspace";
import { now, done, id, type Database } from "../../domain/models";
import { causeStates, type Review } from "./types";
import { ai } from "./service";
import { Sources, useContextData, AIStamp } from "./shared";
import { EvidenceLink, SharedCandidates } from "./Copilot";
export function verifyCause(db: Database, node: string, review: Review) {
  const meta = db.intelligence;
  if (
    !meta ||
    !db.users.some(
      (u) => u.id === review.by && u.active && u.role !== "Student",
    ) ||
    !review.note.trim()
  )
    throw Error("Staff evidence required");
  const history = (meta.reviews[node] ??= []);
  const previous = history[0]?.state;
  if (review.state === "Resolved" && previous !== "Confirmed")
    throw Error("Verify the cause first");
  const rows = db.incidents.filter(
    (i) =>
      review.incidents.includes(i.id) &&
      meta.dependencies[node].includes(i.eq) &&
      i.category === "Network",
  );
  if (rows.length < 2) throw Error("Insufficient evidence");
  history.unshift(review);
  for (const i of rows) {
    activity(db, i, node + " · " + review.state + " · " + review.note);
    if (!done(i) && review.state === "Confirmed")
      statusChange(db, i, "In progress");
    if (!done(i) && review.state === "Resolved")
      statusChange(db, i, "Awaiting verification");
  }
  const device = db.equipment.find((e) => e.id === node)!;
  if (review.state === "Confirmed") {
    device.status = "Attention needed";
    db.memories.unshift({
      id: id("MEM"),
      source: rows[0].id,
      eq: rows[0].eq,
      symptom: rows[0].symptom,
      action: "Shared dependency confirmed · " + node,
      type: "Technician observation",
      outcome: "Confirmed cause",
      verified: true,
      date: review.date,
      updated: review.date,
      note: review.note,
      confirmedBy: review.by,
      hits: 0,
    });
  } else if (previous === "Confirmed") {
    sync(db, node);
    if (review.state !== "Resolved")
      db.memories
        .filter(
          (m) =>
            m.action.endsWith("· " + node) && m.outcome === "Confirmed cause",
        )
        .forEach((m) => {
          m.invalid = true;
          m.verified = false;
          m.updated = review.date;
        });
  }
}
function Graph({ center, leaves }: { center: string; leaves: string[] }) {
  const [selected, S] = useState(center);
  return (
    <div className="stack">
      <div className="aiGraph">
        <svg
          className="wires"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {leaves.map((key, n) => (
            <path
              key={key}
              d={"M25 50 L50 50 L75 " + (100 * (n + 0.5)) / leaves.length}
              vectorEffect="non-scaling-stroke"
              fill="none"
              stroke={
                selected === key || selected === center
                  ? "var(--purple)"
                  : "var(--wall)"
              }
              strokeWidth="1.5"
            />
          ))}
        </svg>
        <button aria-pressed={selected === center} onClick={() => S(center)}>
          <Network /> {center}
        </button>
        <div className="stack">
          {leaves.map((key) => (
            <button
              key={key}
              aria-pressed={selected === key}
              onClick={() => S(key)}
            >
              <Monitor /> {key}
            </button>
          ))}
        </div>
      </div>
      <Link to={"/equipment/" + selected}>Inspect {selected} →</Link>
    </div>
  );
}
function RootCause() {
  const { db, uid, users, memory, online } = useLab(),
    groups = ai.correlateIncidents(db),
    [note, N] = useState(""),
    [state, S] = useState("Under investigation");
  return (
    <>
      <Head
        title="Root Cause Intelligence"
        sub={
          live
            ? "Dependency mapping and review are available in the demo only."
            : "Simulated AI · Shared dependencies and network incidents within 24 hours"
        }
      >
        <Go to="/maintenance">Maintenance</Go>
      </Head>
      {!groups.length && <Empty text="No correlated incidents" />}
      {groups.map((g) => {
        const a = ai.analyzeRootCause(g),
          current = g.review?.state || "Hypothesis";
        return (
          <div className="duo" key={g.node}>
            <section className="aiBox stack">
              <AIStamp title="Dependency map" />
              <Pill s={current} />
              <h2>{g.node} · Shared access switch</h2>
              <Graph center={g.node} leaves={g.devices.map((e) => e.id)} />
              {g.configs.map((c) => (
                <small key={c}>{c}</small>
              ))}
              <h3>Correlated reports</h3>
              {g.rows.map((i) => (
                <div key={i.id}>
                  <EvidenceLink incident={i} />
                  <small>{new Date(i.date).toLocaleString()}</small>
                </div>
              ))}
            </section>
            <section className="card stack">
              <h3>
                {current === "Confirmed" || current === "Resolved"
                  ? "Staff findings"
                  : "Potential cause"}
              </h3>
              <p>{g.review?.note || a.cause}</p>
              <b>Supporting evidence</b>
              <p>{a.support}</p>
              <b>Contradictions and alternatives</b>
              <p>{a.against}</p>
              {memory && online && <Sources rows={g.evidence} />}
              <h3>Inspection steps</h3>
              {a.checks.map((s, j) => (
                <p key={s}>
                  {j + 1}. {s}
                </p>
              ))}
              <label>
                Review status
                <Select value={state} set={S} options={causeStates} />
              </label>
              <label>
                Inspection evidence
                <textarea value={note} onChange={(e) => N(e.target.value)} />
              </label>
              {state === "Resolved" && current !== "Confirmed" && (
                <small>Confirm the cause before resolving it.</small>
              )}
              <B
                disabled={
                  !note.trim() ||
                  state === current ||
                  (state === "Resolved" && current !== "Confirmed")
                }
                onClick={() => {
                  if (
                    !confirm(
                      "Record " +
                        state +
                        " on " +
                        g.rows.length +
                        " linked incidents?",
                    )
                  )
                    return;
                  change((d) =>
                    verifyCause(d, g.node, {
                      state: state as Review["state"],
                      note,
                      by: uid,
                      date: now(),
                      incidents: g.rows.map((i) => i.id),
                    }),
                  );
                  N("");
                }}
              >
                Record staff review
              </B>
              {g.reviews.map((r) => (
                <div className="event" key={r.date}>
                  {r.state} · {users.find((u) => u.id === r.by)?.name} ·{" "}
                  {date(r.date)}
                  <p>{r.note}</p>
                </div>
              ))}
            </section>
          </div>
        );
      })}
    </>
  );
}
function Collective() {
  const ctx = useContextData(),
    { incidents, memories, db } = useLab(),
    [key, K] = useState("USB-19"),
    [q, Q] = useState("");
  const i = incidents.find((i) => i.id === key) || incidents[0];
  if (!i)
    return (
      <>
        <Head title="Collective Intelligence" />
        <Empty text="Report an incident to check compatible experiences." />
      </>
    );
  const rows = ai
    .retrieveSharedExperiences(ctx, i)
    .filter((x) => matches(q, x.memory.eq, x.memory.action, x.reason));
  const leaves = [...new Set(rows.map((x) => x.memory.eq))];
  return (
    <>
      <Head
        title="Collective Intelligence"
        sub={
          live
            ? "Local compatibility rules · Shared verified outcomes"
            : "Geniffy simulation · Verified shared experiences from the last 180 days"
        }
      >
        <Go to="/memory">Memory Intelligence</Go>
      </Head>
      <div className="row">
        <Select
          label="Target incident"
          options={incidents.map((i) => ({
            id: i.id,
            name: i.eq + " · " + i.title + " · " + i.id,
          }))}
          value={i.id}
          set={K}
        />
        <Find q={q} set={Q} hint="Search compatible fixes" />
      </div>
      <div className="duo">
        <div className="aiBox stack">
          <AIStamp title="Compatibility map" />
          <EvidenceLink incident={i} />
          <p>
            Device type, model, operating system and symptom family must match.
            Test each candidate locally before confirming it.
          </p>
          {leaves.length ? (
            <Graph key={key + leaves.join()} center={i.eq} leaves={leaves} />
          ) : (
            <Empty
              text={
                ctx.memory
                  ? "No compatible verified fixes"
                  : "Memory unavailable or disabled"
              }
            />
          )}
          {!done(i) && (
            <>
              <SharedCandidates rows={rows} i={i} />
              <Go primary to={"/troubleshooting/" + i.id}>
                Open troubleshooting
              </Go>
            </>
          )}
        </div>
        <div className="stack">
          {rows.map((x) => (
            <section className="card stack" key={x.memory.id}>
              <Pill s="Verified source" />
              <h3>{x.memory.action}</h3>
              <p>{x.reason}</p>
              <small>Candidate only on {i.eq}</small>
              <Sources rows={[x.memory]} />
            </section>
          ))}
        </div>
      </div>
      <section className="card stack">
        <h3>Knowledge transfer history</h3>
        {!db.intelligence?.transfers.length && (
          <Empty
            text={
              live
                ? "Candidate transfer tracking is demo only."
                : "No candidates selected yet"
            }
          />
        )}
        {db.intelligence?.transfers.map((t) => (
          <div className="event" key={t.date}>
            {date(t.date)} ·{" "}
            {memories.some((m) => m.id === t.memory) ? (
              <Link to={"/memory/" + t.memory}>{t.memory}</Link>
            ) : (
              "Source unavailable"
            )}{" "}
            → <Link to={"/incidents/" + t.incident}>{t.incident}</Link> ·{" "}
            {t.action}
          </div>
        ))}
      </section>
    </>
  );
}
export default function Intelligence() {
  return useLocation().pathname === "/root-cause" ? (
    <RootCause />
  ) : (
    <Collective />
  );
}
