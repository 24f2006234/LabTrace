import { live } from "../../services/api";
import { useState, type ChangeEvent } from "react";
import { Link } from "react-router-dom";
import { B, Tabs, Select, Attachment } from "../../components/ui";
import { AIStamp, Sources, useTask, useContextData } from "./shared";
import { Voice } from "./Voice";
import { ai } from "./service";
import { logSamples, screens, logError, validateImage } from "./analysis";
import type { Inputs, Analysis } from "./types";
export function Intake({
  eq,
  inputs,
  set,
  apply,
  initial = "Text",
  actionLabel,
}: {
  initial?: string;
  actionLabel?: string;
  eq: string;
  inputs: Inputs;
  set: (v: Inputs) => void;
  apply: (a: Analysis) => void;
}) {
  const [method, M] = useState(initial),
    [error, E] = useState(""),
    ctx = useContextData(),
    task = useTask<Analysis>(),
    a = task.result;
  function patch(v: Inputs) {
    E("");
    task.clear();
    set(v);
  }
  async function image(file?: File) {
    if (!file) return;
    try {
      validateImage(file);
      const bitmap = await createImageBitmap(file);
      bitmap.close();
      const r = new FileReader();
      r.onload = () =>
        patch({
          image: file.name.replaceAll("|", "") + "|" + r.result,
          scenario: "",
        });
      r.onerror = () => E("Cannot read image");
      r.readAsDataURL(file);
    } catch (e) {
      E(e instanceof Error ? e.message : "Invalid image");
    }
  }
  function upload(e: ChangeEvent<HTMLInputElement>) {
    image(e.target.files?.[0]);
    e.target.value = "";
  }
  const log = inputs.log || "";
  const analysis = (
    <>
      {task.feedback}
      {a && (
        <div className="stack recall">
          <h3>{a.title}</h3>
          <small>Reported symptoms · {a.equipment}</small>
          <p>{a.symptom}</p>
          {a.observed && <p>Scenario observation · {a.observed}</p>}
          {a.lines.map((s) => (
            <code key={s}>{s}</code>
          ))}
          <p>
            {a.category} · {a.severity} · {a.specialization}
          </p>
          <p>{a.reason}</p>
          <b>Possible causes · unverified</b>
          <p>{a.hypotheses}</p>
          {live ? (
            <small>
              Submit the incident to generate approved troubleshooting steps.
            </small>
          ) : (
            <>
              <b>Suggested checks</b>
              {[
                ...new Set([
                  ...a.evidence
                    .filter(
                      (m) =>
                        m.verified &&
                        m.outcome === "Successful" &&
                        a.category !== "Safety",
                    )
                    .map((m) => m.action),
                  ...a.checks,
                ]),
              ].map((x, j) => (
                <span key={x}>
                  {j + 1}. {x}
                </span>
              ))}
            </>
          )}
          {a.evidence.some((m) =>
            a.evidence.some(
              (x) => x.action === m.action && x.outcome !== m.outcome,
            ),
          ) && (
            <strong>Conflicting memories · Review the source incidents.</strong>
          )}
          <Sources rows={a.evidence} />
          {a.duplicates.map((i) => (
            <Link key={i.id} to={"/incidents/" + i.id}>
              Possible duplicate · {i.id} · {i.title}
            </Link>
          ))}
          <B type="button" onClick={() => apply(a)}>
            {actionLabel || "Apply suggestions to editable fields"}
          </B>
          {!actionLabel && (
            <small>
              Review all fields below. Return to step 1 to change equipment.
            </small>
          )}
        </div>
      )}
    </>
  );
  return (
    <div className="aiBox stack">
      <AIStamp title={"Incident analysis · " + eq} />
      {live && (
        <small>
          Use synthetic or consented technical evidence only. Remove names and
          credentials. The planner may send symptoms to Gemini.
        </small>
      )}
      <Tabs
        items={["Text", "Voice", "Image", "Error logs"]}
        value={method}
        set={M}
      />
      <small>
        Combine inputs before analysis. Included:{" "}
        {Object.entries(inputs)
          .filter(([k, v]) => v && k !== "language")
          .map(([k]) => k)
          .join(", ") || "none"}
      </small>
      {method === "Text" && (
        <label>
          Describe the problem
          <textarea
            placeholder="What did you notice?"
            value={inputs.text || ""}
            onChange={(e) => patch({ text: e.target.value })}
          />
        </label>
      )}
      {method === "Voice" && <Voice inputs={inputs} set={patch} />}
      {method === "Image" && (
        <>
          <div
            className="aiDrop stack"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              image(e.dataTransfer.files[0]);
            }}
          >
            <label>
              Drop or choose an image · 500 KB maximum
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={upload}
              />
            </label>
            <label>
              Camera capture where supported
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={upload}
              />
            </label>
          </div>
          {inputs.image && (
            <>
              <Attachment file={inputs.image} />
              <B
                type="button"
                variant="outline"
                onClick={() => patch({ image: "", scenario: "" })}
              >
                Remove image
              </B>
            </>
          )}
          {live ? (
            <p>
              Image analysis is unavailable. Attach a technical image for manual
              review, then describe it on the Text tab.
            </p>
          ) : (
            <>
              <p>
                Real image interpretation requires a backend. Only the selected
                demo scenario supplies simulated observations. Uploaded pixels
                are never analyzed.
              </p>
              <Select
                all="Choose a simulated screen"
                options={screens}
                value={inputs.scenario || ""}
                set={(scenario) => patch({ scenario })}
              />
            </>
          )}
        </>
      )}
      {method === "Error logs" && (
        <div className="duo">
          <div className="stack">
            <strong>
              Remove passwords, API keys and sensitive information before
              pasting or uploading.
            </strong>
            {!live && (
              <Select
                all="Load a sample log"
                options={logSamples}
                value={logSamples.includes(log) ? log : ""}
                set={(log) => patch({ log })}
              />
            )}
            <input
              aria-label="Upload error log"
              type="file"
              accept=".txt,.log"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                if (!/\.(log|txt)$/i.test(f.name) || f.size > 50000)
                  return E("Use a .txt or .log under 50 KB");
                try {
                  patch({ log: await f.text() });
                } catch {
                  E("Cannot read log");
                }
              }}
            />
            <textarea
              className="aiEditor"
              aria-label="Log editor"
              spellCheck={false}
              maxLength={50000}
              value={log}
              onChange={(e) => patch({ log: e.target.value })}
              placeholder="Paste terminal output"
            />
            {log && (
              <pre className="aiLog">
                {log.split("\n").map((line, j) => (
                  <div key={j}>
                    {j + 1} {logError.test(line) ? <mark>{line}</mark> : line}
                  </div>
                ))}
              </pre>
            )}
            <B
              type="button"
              variant="outline"
              onClick={() => patch({ log: "" })}
            >
              Clear log
            </B>
          </div>
          <div>
            {analysis}
            {!a && !task.busy && (
              <p>
                Run analysis to inspect important lines and supporting memories.
              </p>
            )}
          </div>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <B
        type="button"
        variant="outline"
        disabled={task.busy || (live && method === "Image")}
        onClick={() =>
          task.run(() => {
            if (method === "Image" && !inputs.scenario)
              throw Error(
                "Unsupported image. Select a demo scenario or describe the image manually.",
              );
            if (method === "Voice" && !ai.transcribeAudio(inputs))
              throw Error("Enter or review the transcript first.");
            const result = ai.analyzeIncident({ ...ctx, eq, inputs });
            if (!result.symptom)
              throw Error(
                "No recognizable evidence. Add symptoms or load a sample.",
              );
            return result;
          })
        }
      >
        Analyze inputs
      </B>
      {method !== "Error logs" && analysis}
    </div>
  );
}
