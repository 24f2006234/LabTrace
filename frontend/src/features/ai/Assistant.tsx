import { live } from "../../services/api";
import { useState } from "react";
import { Link } from "react-router-dom";
import { B, Go } from "../../components/ui";
import { useLab } from "../../stores/workspace";
import { ai } from "./service";
import { AIStamp, useContextData, useTask } from "./shared";
import type { Answer } from "./types";
const prompts = [
  "Which computers require maintenance?",
  "Show recurring USB issues.",
  "What happened to PC-07?",
  "Which incidents are still unresolved?",
  "Summarize the laboratory health.",
  "Show successful fixes for network problems.",
];
export function Assistant() {
  const { staff, incidents, memories } = useLab(),
    ctx = useContextData(),
    [q, Q] = useState(""),
    task = useTask<Answer>(),
    r = task.result;
  function ask(s: string) {
    Q(s);
    task.run(() => ai.askAssistant(ctx, s));
  }
  return (
    <div className="stack">
      <AIStamp title="Equipment and incident search" />
      <small>
        {live
          ? "Search authorised records · Local rules"
          : (staff ? "Demo Institute" : "Your reports in your assigned lab") +
            " · Simulated Geniffy references"}
      </small>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          ask(q);
        }}
      >
        <input
          aria-label="Ask LabTrace"
          value={q}
          placeholder="What happened to PC-07?"
          onChange={(e) => Q(e.target.value)}
        />
        <B disabled={task.busy || !q.trim()}>Ask LabTrace</B>
      </form>
      {task.feedback}
      {r && (
        <div className="stack">
          <p className="recall">{r.summary}</p>
          <p>{r.action}</p>
          {staff && /inspection/i.test(r.action) && (
            <Go to="/maintenance">Open maintenance</Go>
          )}
          <div className="row">
            {r.equipment.map((key) => (
              <Link key={key} to={"/equipment/" + key}>
                {key}
              </Link>
            ))}
          </div>
          {r.memories.map((k) => (
            <Link key={k} to={"/memory/" + k}>
              {k} · {memories.find((m) => m.id === k)?.action}
            </Link>
          ))}
          {r.incidents.map((k) => (
            <Link key={k} to={"/incidents/" + k}>
              {k} · {incidents.find((i) => i.id === k)?.title}
            </Link>
          ))}
        </div>
      )}
      <div>
        <h3>Suggested questions</h3>
        {prompts
          .filter((_, j) => staff || ![0, 4].includes(j))
          .map((s) => (
            <button className="item" key={s} onClick={() => ask(s)}>
              {s}
            </button>
          ))}
      </div>
    </div>
  );
}
