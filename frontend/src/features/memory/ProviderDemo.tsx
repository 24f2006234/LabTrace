import { useEffect, useRef, useState } from "react";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { B, Go, Head, Logo } from "../../components/ui";
import { baseUrl } from "../../services/api";
import type { Workflow } from "../../services/contracts";

type Result = {
  off: Workflow;
  on: Workflow;
  cached: boolean;
  generated: string;
};

export function ProviderDemo() {
  const [result, setResult] = useState<Result>();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  async function compare() {
    if (controller.current) return;
    const abort = new AbortController();
    controller.current = abort;
    setError(false);
    setBusy("Checking PC-07’s history and comparing the two plans…");
    try {
      const signal = AbortSignal.any([
        abort.signal,
        AbortSignal.timeout(90000),
      ]);
      for (let n = 0; n < 5; n++) {
        // This route accepts no case data or credentials, even from a signed-in tab.
        const response = await fetch(baseUrl + "/demo/pc07", {
          method: "POST",
          credentials: "omit",
          signal,
        });
        if (!response.ok) break;
        const data: Result | { retry: number } = await response.json();
        if ("retry" in data) {
          setBusy("Preparing the shared example. Checking again shortly…");
          await new Promise<void>((resolve) =>
            setTimeout(resolve, data.retry * 1000),
          );
          signal.throwIfAborted();
          continue;
        }
        setResult(data);
        return;
      }
      setError(true);
    } catch {
      if (!abort.signal.aborted) setError(true);
    } finally {
      controller.current = null;
      setBusy("");
    }
  }
  return (
    <main className="compare stack">
      <div className="row spread">
        <Logo />
        <Go to="/demo">Demo roles</Go>
      </div>
      <Head
        title="Does the previous fix change the plan?"
        sub="PC-07 · Gemini + Geniffy · Public example"
      />
      <section className="card stack">
        <h3>Arduino disconnects during upload</h3>
        <p>
          One student confirmed that a rear USB port worked. A second student
          reports the same issue. Gemini ranks the approved checks twice, once
          with the Geniffy record and once without it.
        </p>
        {!result && (
          <div className="row">
            <B disabled={!!busy} onClick={compare}>
              Compare with Gemini + Geniffy <ArrowRight />
            </B>
            <Go to="/comparison">Use simulation</Go>
          </div>
        )}
        {busy && <p role="status">{busy}</p>}
        {error && (
          <p role="alert">
            The provider comparison is unavailable right now. Try again later or
            use the simulation.
          </p>
        )}
        {result && (
          <>
            <div className="row">
              <CheckCircle2 />
              <b>
                {result.cached
                  ? "Cached provider result"
                  : "Fresh provider result"}
              </b>
              <small>
                Generated {new Date(result.generated).toLocaleString()}
              </small>
            </div>
            <p>
              {result.off.steps[0].id === result.on.steps[0].id
                ? "Both plans start with the same check. Compare the supporting evidence below."
                : "The first check changed from “" +
                  result.off.steps[0].title +
                  "” to “" +
                  result.on.steps[0].title +
                  "”."}
            </p>
          </>
        )}
        <small>
          Only this fixed synthetic case goes to the providers. Results are
          shared for six hours to conserve quota. Your workspace and account
          stay private.
        </small>
      </section>
      {result && (
        <div className="duo">
          {(["off", "on"] as const).map((mode) => {
            const plan = result[mode];
            return (
              <article
                key={mode}
                className={"card stack " + (mode === "on" ? "chosen" : "")}
              >
                <h3>Memory {mode.toUpperCase()}</h3>
                <small>
                  Gemini ranking ·{" "}
                  {mode === "on"
                    ? "Geniffy equipment history"
                    : "Current symptoms only"}
                </small>
                {plan.relevant_observations.map((o) => (
                  <div className="recall" key={o.observation}>
                    {o.observation}
                  </div>
                ))}
                {plan.steps.map((step, j) => (
                  <details key={step.id} open={j === 0} className="event">
                    <summary>
                      <b>
                        {j + 1}. {step.title}
                      </b>
                    </summary>
                    <p>{step.reason}</p>
                    {step.requires_technician && <small>Technician only</small>}
                  </details>
                ))}
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
