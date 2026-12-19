import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { demoBuild } from "../services/api";
import { ProviderDemo } from "../features/memory/ProviderDemo";
import { motion } from "motion/react";
import { BrainCircuit, RotateCcw } from "lucide-react";
import { save, read, useLab } from "../stores/workspace";
import { generic, driver, rear } from "../domain/models";
import { B, Logo, Go, Head, Tabs, Pill, Modal } from "../components/ui";
export function plan(on: boolean, saved: boolean, reasoning = false) {
  if (reasoning)
    return on && saved
      ? [rear, generic[4], "Check the board selection if uploads still fail"]
      : [
          generic[1],
          "Check the IDE board selection",
          generic[0],
          generic[3],
          generic[4],
        ];
  return on && saved
    ? [rear, generic[4], generic[0], generic[1], driver]
    : generic;
}
const initial = {
  first: false,
  second: false,
  on: true,
  reasoning: false,
  session: "Session 1",
  results: {} as Record<string, string>,
};
export default function Comparison() {
  const [params] = useSearchParams();
  if (!demoBuild && params.get("providers") === "live") return <ProviderDemo />;
  return <Simulation />;
}
function Simulation() {
  const { user } = useLab(),
    [d, D] = useState(() => ({ ...initial, ...read("comparison", initial) })),
    [busy, L] = useState(""),
    [source, S] = useState(false);
  function patch(x: Partial<typeof initial>) {
    const y = { ...d, ...x };
    save("comparison", y);
    D(y);
  }
  const saved = d.first && d.second,
    first = d.session === "Session 1";
  function retrieve() {
    L("Retrieving PC-07 experiences…");
    setTimeout(() => L(""), 550);
  }
  return (
    <main className="compare stack">
      <div className="row spread">
        <Logo />
        {!demoBuild && (
          <Go primary to="/comparison?providers=live">
            Try Gemini + Geniffy
          </Go>
        )}
        <Go to={user ? "/dashboard" : "/demo"}>
          {user ? "Dashboard" : "Launch demo"}
        </Go>
      </div>
      <Head
        title="One workstation, two sessions"
        sub="PC-07 · AI and Geniffy simulation · Isolated local scenario"
      >
        <B variant="outline" disabled={!!busy} onClick={() => patch(initial)}>
          <RotateCcw /> Reset demo
        </B>
      </Head>
      <div className="row spread">
        <Tabs
          items={["Session 1", "Session 2"]}
          value={d.session}
          set={(session) => {
            if (busy) return;
            patch({ session });
            if (session === "Session 2" && d.on) retrieve();
          }}
        />
        {!first && (
          <B
            disabled={!!busy}
            variant={d.reasoning ? "default" : "outline"}
            onClick={() => patch({ reasoning: !d.reasoning })}
          >
            AI reasoning {d.reasoning ? "ON" : "OFF"}
          </B>
        )}
        {!first && (
          <B
            variant={d.on ? "default" : "outline"}
            disabled={!!busy}
            onClick={() => {
              patch({ on: !d.on });
              if (!d.on && !first) retrieve();
            }}
          >
            <BrainCircuit /> Memory {d.on ? "ON" : "OFF"}
          </B>
        )}
      </div>
      <section className="card stack">
        <small>PC-07 · {first ? "STUDENT A" : "STUDENT B"}</small>
        <h2>
          {first
            ? "My Arduino disconnects during uploads."
            : "My USB device disappears during uploads."}
        </h2>
        {first ? (
          <>
            {[driver, rear].map((a, j) => (
              <motion.div layout key={a} className="item">
                <b className="grow">
                  {j + 1}. {a}
                </b>
                {(j ? d.second : d.first) ? (
                  <Pill s={j ? "Successful" : "Failed"} />
                ) : (
                  <B
                    disabled={!!busy || (!!j && !d.first)}
                    onClick={() => {
                      L("Processing simulated memory…");
                      setTimeout(() => {
                        patch(j ? { second: true } : { first: true });
                        L("");
                      }, 400);
                    }}
                  >
                    {j ? "Confirm success" : "Confirm failure"}
                  </B>
                )}
              </motion.div>
            ))}
            {saved && (
              <>
                <p>Both outcomes saved to the local PC-07 scenario.</p>
                <B
                  disabled={!!busy}
                  onClick={() => {
                    patch({ session: "Session 2" });
                    if (d.on) retrieve();
                  }}
                >
                  Start Student B’s session
                </B>
              </>
            )}
          </>
        ) : (
          <>
            <p>
              {!d.on
                ? d.reasoning
                  ? "The upload symptom prioritizes board and COM checks. No memory retrieved."
                  : "Generic checklist selected."
                : !saved
                  ? "Complete both confirmations in Session 1 to change the plan."
                  : busy
                    ? "Checking prior evidence…"
                    : "Same device and USB symptom. Try the known fix first and leave driver changes for last."}
            </p>
            {saved && (
              <B variant="outline" onClick={() => S(true)}>
                Inspect source · Session 1
              </B>
            )}
          </>
        )}
      </section>
      {busy && (
        <p className="skeleton" role="status">
          {busy}
        </p>
      )}
      <div className="duo">
        {[false, true].map((on) => (
          <article
            key={String(on)}
            className={"card stack " + (d.on === on ? "chosen" : "")}
          >
            <h3>Geniffy {on ? "ON" : "OFF"}</h3>
            <small>
              AI {d.reasoning ? "ON" : "OFF"} ·{" "}
              {plan(on, saved && !busy, d.reasoning).length} proposed steps
            </small>
            <p>
              {on && saved && !busy
                ? d.reasoning
                  ? "The different wording matches the same USB symptom. Start with the previous fix and verify stability."
                  : "Rule-based ranking puts a confirmed fix first and the failed driver action last."
                : d.reasoning
                  ? "Upload symptoms suggest checking the COM port first."
                  : "Static device checklist."}
            </p>
            {on && saved && !busy ? (
              <div className="recall">
                <b>Geniffy · Session 1</b>
                <p>
                  Rear port succeeded. Driver reinstallation failed
                  {d.reasoning ? " and is excluded from this plan." : "."}
                </p>
              </div>
            ) : (
              <small>No historical outcomes retrieved</small>
            )}
            {plan(on, saved && !busy, d.reasoning).map((a, j) => {
              const k = (d.reasoning ? "ai" : "") + String(on) + a;
              return (
                <motion.div layout key={a} className="event">
                  <b>
                    {j + 1}. {a}
                  </b>
                  {a === driver && (
                    <small>Previously failed · Technician only</small>
                  )}
                  {!first && d.on === on && !busy && (
                    <div className="row">
                      {d.results[k] ? (
                        <Pill s={d.results[k]} />
                      ) : (
                        ["Successful", "Failed"].map((s) => (
                          <B
                            key={s}
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              patch({ results: { ...d.results, [k]: s } })
                            }
                          >
                            {s}
                          </B>
                        ))
                      )}
                    </div>
                  )}
                </motion.div>
              );
            })}
          </article>
        ))}
      </div>
      {!first && (
        <section className="card stack">
          <h3>Compare all four modes</h3>
          {[false, true].flatMap((reasoning) =>
            [false, true].map((on) => {
              const steps = plan(on, saved, reasoning);
              return (
                <button
                  key={String(reasoning) + on}
                  disabled={!!busy}
                  className={
                    "item " +
                    (reasoning === d.reasoning && on === d.on ? "active" : "")
                  }
                  onClick={() => {
                    patch({ reasoning, on });
                    if (on) retrieve();
                  }}
                >
                  <span>
                    AI {reasoning ? "on" : "off"} · Geniffy {on ? "on" : "off"}
                    <small>
                      {steps.length} steps · {steps[0]} ·{" "}
                      {saved && on
                        ? "2 experiences, 1 known failure"
                        : "No history"}
                    </small>
                  </span>
                </button>
              );
            }),
          )}
        </section>
      )}
      {source && (
        <Modal title="PC-07 · Student A" close={() => S(false)}>
          <p>Arduino disconnects during uploads.</p>
          <p>{driver} · Confirmed failure</p>
          <p>{rear} · Confirmed success</p>
        </Modal>
      )}
    </main>
  );
}
