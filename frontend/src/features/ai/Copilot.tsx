import { live } from "../../services/api";
import { useState } from "react";
import { Link } from "react-router-dom";
import { done, now, type Incident, type Memory } from "../../domain/models";
import { useLab, change, activity } from "../../stores/workspace";
import { B, Go } from "../../components/ui";
import { ai } from "./service";
import { Sources, useContextData, useTask } from "./shared";
import type { Action } from "./types";
export function Copilot({
  i,
  action,
  evidence,
}: {
  i: Incident;
  action?: Action;
  evidence: Memory[];
}) {
  const ctx = useContextData(),
    [question, Q] = useState(""),
    task = useTask<string>();
  const a = ai.analyzeIncident({
    ...ctx,
    memory: !live && ctx.memory,
    db: live ? { ...ctx.db, incidents: [], memories: [] } : ctx.db,
    eq: i.eq,
    inputs: { ...i.inputs, text: i.title + " " + i.symptom },
  });
  const { online } = useLab();
  return (
    <div className="stack">
      {online ? (
        <>
          <p>{live ? i.symptom : a.symptom}</p>
          <div className="event">
            <b>Possible causes · unverified</b>
            <p>{i.hypotheses || a.hypotheses}</p>
          </div>
        </>
      ) : (
        <p>AI unavailable offline. Use manual checks.</p>
      )}
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          task.run(() => {
            if (/fail|didn.t|avoid/i.test(question))
              return (
                [...i.steps, ...evidence]
                  .filter((s) => s.outcome === "Failed")
                  .map((m) => m.action)
                  .join(" · ") || "No failed steps recorded."
              );
            if (/spec|model|device/i.test(question))
              return ctx.db.equipment.find((e) => e.id === i.eq)!.spec;
            if (/safe|danger/i.test(question))
              return (
                action?.warning ||
                "Stop for visible damage, overheating or exposed wiring. Contact a technician."
              );
            if (/why|cause/i.test(question))
              return (
                a.hypotheses +
                ". " +
                (action?.reason || "Review the incident history.")
              );
            if (/next|how|try|check/i.test(question))
              return action
                ? action.warning.startsWith("Technician")
                  ? "Escalate to a technician."
                  : action.instructions
                : "Review the incident and confirm the outcome.";
            return "Ask about causes, safety, previous failures, specifications or the next step.";
          });
        }}
      >
        <div className="row">
          <input
            className="grow"
            aria-label="Follow-up question"
            placeholder="What failed before?"
            required
            value={question}
            onChange={(e) => Q(e.target.value)}
          />
          <B size="sm" disabled={task.busy}>
            Ask
          </B>
        </div>
        {task.feedback}
        {task.result && (
          <p role="status" className="recall">
            {task.result}
          </p>
        )}
      </form>
    </div>
  );
}
export function SharedCandidates({
  i,
  rows,
}: {
  i: Incident;
  rows: ReturnType<typeof ai.retrieveSharedExperiences>;
}) {
  if (!rows.length || i.category === "Safety") return null;
  return (
    <details>
      <summary>Compatible workstations ({rows.length})</summary>
      {rows.map(({ memory: m, reason }) => (
        <div key={m.id} className="stack">
          <Sources rows={[m]} />
          <small>Candidate only · {reason}</small>
          {live ? (
            <Go to={"/troubleshooting/" + i.id}>Review approved checks</Go>
          ) : (
            <B
              size="sm"
              disabled={done(i) || i.transfer === m.id}
              onClick={() =>
                change((d) => {
                  const x = d.incidents.find((x) => x.id === i.id)!;
                  x.transfer = m.id;
                  if (!x.retrieved.includes(m.id)) {
                    x.retrieved.push(m.id);
                    d.memories.find((y) => y.id === m.id)!.hits++;
                  }
                  d.intelligence?.transfers.unshift({
                    incident: i.id,
                    memory: m.id,
                    date: now(),
                    action: m.action,
                  });
                  activity(
                    d,
                    x,
                    "Candidate selected from " + m.eq + " · " + m.action,
                  );
                }, "Candidate added for local verification")
              }
            >
              {i.transfer === m.id ? "Candidate selected" : "Use as candidate"}
            </B>
          )}
        </div>
      ))}
      <Go to="/collective">View transfer history</Go>
    </details>
  );
}
export function EvidenceLink({ incident }: { incident: Incident }) {
  return (
    <Link className="item" to={"/incidents/" + incident.id}>
      {incident.eq} · {incident.title}{" "}
      <small>
        {incident.id} · {incident.status}
      </small>
    </Link>
  );
}
