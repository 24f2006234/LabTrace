import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  History,
  Pause,
  Play,
  RotateCcw,
  X,
  ScanLine,
  BookmarkCheck,
} from "lucide-react";
import { B, Go, Head, Select, date } from "../components/ui";
import { useLab } from "../stores/workspace";
import { live } from "../services/api";
import {
  duration,
  elapsed,
  example,
  matchRepairs,
  totals,
  type Pair,
  type Run,
} from "../features/memory/impact";
import "../styles/impact.css";

function Measure({
  label,
  off,
  on,
  time = false,
}: {
  label: string;
  off: number;
  on: number;
  time?: boolean;
}) {
  const delta = off - on;
  const format = time ? duration : (v: number) => String(Math.abs(v));
  return (
    <div className="impactMeasure">
      <div className="row spread">
        <h3>{label}</h3>
        <b>
          {delta === 0
            ? "No change"
            : format(delta) +
              " " +
              (time
                ? delta > 0
                  ? "faster"
                  : "slower"
                : delta > 0
                  ? "fewer"
                  : "more")}
        </b>
      </div>
      {[off, on].map((value, index) => (
        <div key={index} className="impactBar">
          <span>Memory {index ? "on" : "off"}</span>
          <div>
            <i style={{ width: (value / Math.max(1, off, on)) * 100 + "%" }} />
          </div>
          <strong>{format(value)}</strong>
        </div>
      ))}
    </div>
  );
}

function Comparison({ pairs, sample }: { pairs: Pair[]; sample: boolean }) {
  const { off, on } = totals(pairs);
  return (
    <section className="card impactChart">
      <div>
        <h2>
          {sample
            ? "Example results"
            : pairs.length === 1
              ? "Repair comparison"
              : "Combined results"}
        </h2>
        <small>
          {sample
            ? "PC-07 · Illustrative timings"
            : pairs.length +
              " matched " +
              (pairs.length === 1 ? "pair" : "pairs") +
              " · " +
              pairs.length * 2 +
              " resolved incidents"}
        </small>
      </div>
      <Measure label="Attempted fixes" off={off.steps} on={on.steps} />
      <Measure label="Resolution time" off={off.ms} on={on.ms} time />
      <p>
        Time runs from report to resolution, including waits. Only successful
        and failed attempts count.
      </p>
    </section>
  );
}

function frames(run: Run) {
  const events = [
    { label: run.title, stamp: run.date, kind: "Reported", icon: ScanLine },
  ];
  for (const step of run.steps) {
    if (step.recalled && step.memoryEnabled)
      events.push({
        label: step.action,
        stamp: "",
        kind: "Prior success recalled",
        icon: BookmarkCheck,
      });
    events.push({
      label: step.action,
      stamp: step.recordedAt ?? "",
      kind: step.outcome,
      icon:
        step.outcome === "Successful"
          ? Check
          : step.outcome === "Failed"
            ? X
            : History,
    });
  }
  if (run.resolved)
    events.push({
      label: run.eq + " · Resolution confirmed",
      stamp: run.resolved,
      kind: "Resolved",
      icon: Check,
    });
  return events.map((e) => ({ ...e, run }));
}

function UsbBench({ kind }: { kind: string }) {
  const worked =
    kind === "Successful" || kind === "Resolved" || kind === "Fix shared";
  const recall = kind === "Prior success recalled";
  const rear = worked || recall;
  const signal = worked ? "#16a47d" : recall ? "var(--blue)" : "#dc7043";
  const path = rear
    ? "M102 46 C172 46 194 65 287 65"
    : "M102 46 C172 46 194 27 287 27";
  return (
    <svg className="usbBench" viewBox="0 0 410 94" aria-hidden="true">
      <rect x="5" y="15" width="86" height="62" rx="7" fill="#126c87" />
      <path d="M11 22H78 M11 70H78" stroke="#102e3c" strokeWidth="7" />
      <path
        d="M11 22H78 M11 70H78"
        stroke="#97b6bf"
        strokeDasharray="2 4"
        strokeWidth="3"
      />
      <rect x="19" y="36" width="39" height="20" rx="2" fill="#152a39" />
      <path
        d="M22 35h34 M22 57h34"
        stroke="#e4eaf0"
        strokeDasharray="2 3"
        strokeWidth="4"
      />
      <circle cx="69" cy="34" r="3.5" fill="#ffde78" />
      <rect
        x="78"
        y="35"
        width="24"
        height="22"
        rx="2"
        fill="#c1cdd6"
        stroke="#75889b"
      />
      <rect
        x="277"
        y="5"
        width="128"
        height="82"
        rx="9"
        fill="var(--surface)"
        stroke="var(--line)"
        strokeWidth="2"
      />
      {[27, 65].map((y, i) => (
        <g key={y}>
          <rect
            x="290"
            y={y - 10}
            width="32"
            height="20"
            rx="2"
            fill="#263649"
            stroke={i === Number(rear) ? signal : "#8998ad"}
            strokeWidth="2"
          />
          <path
            d={"M295 " + (y - 3) + "h22"}
            stroke="#97bbdb"
            strokeWidth="4"
          />
          <text
            x="335"
            y={y + 5}
            fontSize="14"
            fontWeight="550"
            fill="currentColor"
          >
            {i ? "Rear" : "Front"}
          </text>
        </g>
      ))}
      <path d={path} stroke="var(--line)" strokeWidth="10" fill="none" />
      <path
        className="usbSignal"
        d={path}
        stroke={signal}
        strokeWidth="5"
        strokeDasharray={worked ? "none" : "8 6"}
        fill="none"
      />
      <rect
        x="265"
        y={rear ? 57 : 19}
        width="29"
        height="16"
        rx="3"
        fill={signal}
      />
    </svg>
  );
}

function Replay({ runs, sample }: { runs: Run[]; sample: boolean }) {
  const tracks = runs.map(frames);
  if (sample)
    tracks[0].push({
      label: "Rear USB port saved to PC-07 history",
      stamp: "",
      kind: "Fix shared",
      icon: BookmarkCheck,
      run: runs[0],
    });
  const events = tracks.flat();
  const [position, setPosition] = useState(0),
    [playing, setPlaying] = useState(false);
  const end = events.length - 1;
  const index = Math.min(position, end);
  const current = events[index];
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      if (index >= end - 1) setPlaying(false);
      setPosition(Math.min(end, index + 1));
    }, 2300);
    return () => clearTimeout(timer);
  }, [index, playing, end]);
  function seek(n: number) {
    setPlaying(false);
    setPosition(n);
  }
  const run = current.run;
  const offset = Date.parse(current.stamp) - Date.parse(run.date);
  return (
    <section className="card impactReplay">
      <div className="row spread">
        <h2>Incident replay</h2>
        <small>
          {index + 1} / {events.length} events
        </small>
      </div>
      <div className="replayStage" aria-live="polite" aria-atomic="true">
        <div className="row spread">
          <b>
            {run.eq} · {run.id}
          </b>
          <small>{sample ? "Simulated" : date(run.date)}</small>
        </div>
        {sample && <UsbBench kind={current.kind} />}
        <div key={index} className="replayFrame" data-kind={current.kind}>
          <current.icon aria-hidden="true" />
          <div>
            <small>
              {current.kind}
              {offset >= 0 ? " · +" + duration(offset) : ""}
            </small>
            <h3>{current.label}</h3>
          </div>
        </div>
        <div className="row spread">
          {runs.length > 1 && (
            <span>Memory {run === runs[0] ? "off" : "on"}</span>
          )}
          {!sample && (
            <Link to={"/incidents/" + run.id}>
              View incident <ArrowRight />
            </Link>
          )}
        </div>
      </div>
      <div className="replayTracks">
        {runs.map((r, n) => (
          <div
            key={r.id}
            className="replayTrack"
            style={{ flex: tracks[n].length }}
          >
            <small>
              {runs.length === 1 ? "Timeline" : n ? "Memory on" : "Memory off"}
            </small>
            <div>
              {events.map(
                (event, j) =>
                  event.run === r && (
                    <button
                      key={j}
                      title={event.kind + " · " + event.label}
                      aria-label={
                        "Event " +
                        (j + 1) +
                        ": " +
                        event.kind +
                        " · " +
                        event.label
                      }
                      aria-current={j === index ? "step" : undefined}
                      data-past={j < index}
                      onClick={() => seek(j)}
                    />
                  ),
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="row spread">
        <B
          disabled={!end}
          onClick={() => {
            if (index === end) setPosition(0);
            setPlaying(!playing);
          }}
        >
          {playing ? <Pause /> : index === end ? <RotateCcw /> : <Play />}
          {playing ? "Pause" : index === end ? "Replay" : "Play"}
        </B>
        <div className="row">
          <B
            variant="outline"
            aria-label="Previous event"
            disabled={!index}
            onClick={() => seek(index - 1)}
          >
            <ChevronLeft />
          </B>
          <B
            variant="outline"
            aria-label="Next event"
            disabled={index === end}
            onClick={() => seek(index + 1)}
          >
            <ChevronRight />
          </B>
        </div>
      </div>
    </section>
  );
}

export default function Impact() {
  const { incidents, staff, uid } = useLab();
  const records = incidents
    .filter((i) => staff || i.reporter === uid)
    .sort((a, b) => b.updated.localeCompare(a.updated));
  const pairs = matchRepairs(records);
  const [params, setParams] = useSearchParams();
  const incident = records.find((i) => i.id === params.get("incident"));
  const sample =
    (!incident && params.has("example")) ||
    (!incident && !pairs.length && !params.has("records") && !live);
  const selected = pairs.find((p) => p.on.id === params.get("pair"));
  const pair = sample ? example : (selected ?? pairs[0]);
  const runs = incident ? [incident] : pair ? [pair.off, pair.on] : [];
  const compared = sample ? [example] : selected ? [selected] : pairs;
  return (
    <div className="impactPage stack">
      <Head
        title="Memory impact"
        sub={live ? "Your accessible server records" : "Local demo workspace"}
      >
        <Go to="/comparison">Compare plans</Go>
      </Head>
      <div className="row spread impactTools">
        <div className="row">
          <B
            variant={!sample && !incident ? "default" : "outline"}
            onClick={() => setParams({ records: "1" })}
          >
            Matched repairs ({pairs.length})
          </B>
          <B
            variant={sample ? "default" : "outline"}
            onClick={() => setParams({ example: "1" })}
          >
            PC-07 example
          </B>
        </div>
        {!!records.length && (
          <Select
            label="Replay an incident"
            all="Replay an incident"
            value={incident?.id ?? ""}
            set={(id) => setParams(id ? { incident: id } : { records: "1" })}
            options={records.map((i) => ({
              id: i.id,
              name: i.eq + " · " + i.title + " · " + i.id,
            }))}
          />
        )}
      </div>
      {sample && (
        <div className="impactNote">
          <b>Simulation</b> Student A found a working USB port. Student B tried
          it first. These example events and times are excluded from your
          totals.
        </div>
      )}
      {!sample && !incident && pairs.length > 0 && (
        <div className="row spread impactTools">
          <Select
            label="Compare repairs"
            all="All matched repairs"
            value={selected?.on.id ?? ""}
            set={(id) => setParams(id ? { pair: id } : { records: "1" })}
            options={pairs.map((p) => ({
              id: p.on.id,
              name: p.on.eq + " · " + p.on.title + " · " + date(p.on.date),
            }))}
          />
          <small>
            {selected ? "Selected pair" : "Replaying the latest pair"} ·{" "}
            {pair.on.eq}
          </small>
        </div>
      )}
      {runs.length ? (
        <div className="impactGrid">
          {incident ? (
            <section className="card impactChart">
              <div>
                <h2>{incident.eq}</h2>
                <p>{incident.title}</p>
              </div>
              <div>
                <small>Reported</small>
                <h3>{date(incident.date)}</h3>
              </div>
              <div>
                <small>{incident.status}</small>
                <h3>
                  {incident.resolved && elapsed(incident) >= 0
                    ? duration(elapsed(incident)) + " to resolution"
                    : "No resolution recorded"}
                </h3>
              </div>
              <p>
                Only recorded events are shown. Older attempts may have no
                timestamp.
              </p>
            </section>
          ) : (
            <Comparison pairs={compared} sample={sample} />
          )}
          <Replay
            key={runs.map((r) => r.id).join("/")}
            runs={runs}
            sample={sample}
          />
        </div>
      ) : (
        <section className="card stack">
          <h2>No matched repairs yet</h2>
          <p>
            Resolve a report with memory off. For a later report on the same
            device, turn memory on. A comparison appears when a recalled fix
            succeeds for the same issue category.
          </p>
          <div className="row">
            <Go to="/incidents">Browse incidents</Go>
            <B onClick={() => setParams({ example: "1" })}>
              Watch the PC-07 example
            </B>
          </div>
        </section>
      )}
      {!incident && (
        <details className="card impactMethod">
          <summary>How are repairs matched?</summary>
          <p>
            Each memory-on repair is paired once with the latest unused earlier
            memory-off repair on the same device, in the same category, with the
            same successful action. The later plan must have recalled a
            successful equipment fix. Mixed or unknown attempt modes are
            excluded.
          </p>
          <p>
            These are observed differences. Wait times, different operators and
            other factors can affect the result. Matching does not prove which
            report supplied a memory or that memory caused the difference.
          </p>
        </details>
      )}
    </div>
  );
}
