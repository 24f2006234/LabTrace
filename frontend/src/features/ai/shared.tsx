import { live } from "../../services/api";
import { useEffect, useRef, useState } from "react";
import { BrainCircuit } from "lucide-react";
import { Link } from "react-router-dom";
import { useLab } from "../../stores/workspace";
import { B, Attachment } from "../../components/ui";
import type { Memory, Incident } from "../../domain/models";
import type { Inputs } from "./types";
import "./ai.css";
export function useContextData() {
  const { db, memory, online, uid } = useLab();
  return { db, memory: memory && online, uid };
}
export function AIStamp({ title }: { title: string }) {
  return (
    <h3 className="accent">
      <BrainCircuit /> {title}{" "}
      <small>{live ? "Local rules" : "Simulated AI"}</small>
    </h3>
  );
}
export function useTask<T>() {
  const [result, set] = useState<T>(),
    [status, S] = useState(""),
    timer = useRef<number>(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  function clear(message = "") {
    clearTimeout(timer.current);
    set(undefined);
    S(message);
  }
  function run(fn: () => T) {
    clear("Processing…");
    timer.current = window.setTimeout(
      () => {
        try {
          if (!navigator.onLine)
            throw Error(
              "AI unavailable offline. Manual entry remains available.",
            );
          set(fn());
          S("");
        } catch (e) {
          S(e instanceof Error ? e.message : "Analysis failed. Try again.");
        }
      },
      live ? 0 : 380,
    );
  }
  const busy = status === "Processing…";
  return {
    result,
    run,
    clear,
    busy,
    feedback: status && (
      <div className={"row " + (busy ? "skeleton" : "")} role="status">
        {status}
        {busy && (
          <B
            type="button"
            size="sm"
            variant="outline"
            onClick={() => clear("Cancelled")}
          >
            Cancel
          </B>
        )}
      </div>
    ),
  };
}
export function Sources({ rows }: { rows: Memory[] }) {
  const { memory, online } = useLab();
  if (!memory || !online) return <small>Geniffy unavailable or disabled</small>;
  return (
    <div className="aiSources">
      <small>
        {live ? "Shared outcomes · SQLite" : "Geniffy · simulated evidence"}
      </small>
      {!rows.length && <small>No relevant evidence</small>}
      {rows.map((m) => (
        <div className="event" key={m.id}>
          <Link to={"/memory/" + m.id}>
            {m.eq} · {m.action}
          </Link>
          <small>
            {m.verified ? "Verified" : "Unverified"} · {m.outcome} ·{" "}
            <Link to={"/incidents/" + m.source}>{m.source}</Link>
          </small>
        </div>
      ))}
    </div>
  );
}
export function InputEvidence({
  i,
}: {
  i: Partial<Incident> & { inputs?: Inputs };
}) {
  const v = i.inputs;
  return (
    <>
      {i.additionalInputs?.map((inputs, j) => (
        <InputEvidence key={j} i={{ inputs }} />
      ))}
      {i.file && <Attachment file={i.file} />}
      {v && (
        <details>
          <summary>Input evidence</summary>
          {v.text && <p>{v.text}</p>}
          {v.transcript && (
            <p>
              {v.language} · {v.transcript}
            </p>
          )}
          {v.scenario && <p>Demo scenario · {v.scenario}</p>}
          {v.image && <Attachment file={v.image} />}
          {v.log && <pre className="aiLog">{v.log}</pre>}
        </details>
      )}
      {i.specialization && <p>Specialization · {i.specialization}</p>}
      {i.hypotheses && <p>Unconfirmed causes · {i.hypotheses}</p>}
    </>
  );
}
