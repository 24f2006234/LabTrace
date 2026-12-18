import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { B, Select, Stats, Go, date, Pill } from "../../components/ui";
import { live } from "../../services/api";
import { saveJob } from "../../services/workspace";
import { useLab, change, jobUpdate, mutate } from "../../stores/workspace";
import { id, days, severities, devices } from "../../domain/models";
import { ai, today, reportTypes } from "./service";
import type { ReportFilter } from "./types";
import { AIStamp, useTask } from "./shared";
export function Health({ schedule }: { schedule: (eq: string) => void }) {
  const { equipment, incidents, memories, maintenance, labs, uid, db } =
      useLab(),
    [lab, L] = useState(""),
    [selected, S] = useState(""),
    [note, N] = useState("");
  const list = equipment
    .filter((e) => !e.archived && (!lab || lab === e.lab))
    .map((e) => ({ e, ...ai.calculateMaintenancePriority(e, incidents) }))
    .sort((a, b) => b.score - a.score);
  const row = list.find((x) => x.e.id === selected) || list[0];
  const eq = row?.e.id,
    history = maintenance
      .filter((m) => m.eq === eq)
      .sort((a, b) => b.date.localeCompare(a.date)),
    ms = memories.filter((m) => !m.invalid && m.eq === eq);
  const latest = ms
    .filter((m) => m.verified && m.outcome === "Successful")
    .sort((a, b) => b.updated.localeCompare(a.updated))[0];
  const trends = [0, 7].map(
    (n) =>
      incidents.filter(
        (i) =>
          list.some((x) => x.e.id === i.eq && x.repeat) &&
          i.date >= days(n + 7) &&
          i.date <= days(n),
      ).length,
  );
  const causes = Object.entries(db.intelligence?.reviews || {}).filter(
    ([node, rows]) =>
      rows[0]?.state === "Confirmed" &&
      (node === eq || db.intelligence?.dependencies[node].includes(eq)),
  );
  return (
    <section className="aiBox stack">
      <div className="row spread">
        <AIStamp title="Lab Health Intelligence" />
        <Select
          all="All laboratories"
          options={labs.filter((l) => !l.archived)}
          value={lab}
          set={(x) => {
            L(x);
            N("");
          }}
        />
      </div>
      <Stats
        items={{
          Devices: list.length,
          "Recurring devices": list.filter((x) => x.repeat).length,
          "Active incidents": list.reduce((n, x) => n + x.active, 0),
          "Repeat devices · reports in last 7 days":
            trends[0] + " vs " + trends[1] + " prior",
        }}
      />
      <small>Low 0–24 · Moderate 25–49 · High 50–74 · Critical 75–100</small>
      <small>
        Inspection heuristic only. Recurrence caps at four repeats, severity at
        Critical and oldest active report at 14 days. Impact is 0 for
        operational, 50 for attention and 100 for unavailable.
      </small>
      {row && (
        <>
          <Select
            value={eq}
            set={(x) => {
              S(x);
              N("");
            }}
            label="Ranked equipment"
            options={list.map((x, j) => ({
              id: x.e.id,
              name:
                j + 1 + ". " + x.e.id + " · " + x.score + " / 100 · " + x.level,
            }))}
          />
          <div className="duo">
            <div className="stack">
              <div className="row">
                <Link to={"/equipment/" + eq}>{eq}</Link>
                <Pill s={row.level + " inspection priority"} />
                <b>{row.score}/100</b>
              </div>
              <p>{row.reason}</p>
              <small>
                {row.repeat} repeat reports · {row.active} active · Last
                verified fix {date(latest?.updated)}
              </small>
              {latest && (
                <Link to={"/memory/" + latest.id}>{latest.action}</Link>
              )}
              {ms
                .filter((m) => m.type === "Temporary workaround")
                .map((m) => (
                  <p key={m.id}>Temporary · {m.action}</p>
                ))}
              <div className="recall">
                {causes.map(([node, rs]) => (
                  <p key={node}>
                    Inspect {node} · {rs[0].note}
                  </p>
                ))}
                {row.active
                  ? "Review open symptoms and verify the last repair before returning to service."
                  : row.repeat
                    ? "Inspect for recurrence of prior symptoms."
                    : "Check routine service dates."}
              </div>
            </div>
            <div className="stack">
              <h3>Maintenance history</h3>
              {!history.length && <p>No work orders</p>}
              {history.map((j) => (
                <small key={j.id}>
                  {j.date} · {j.status} · {j.note}
                </small>
              ))}
              <B onClick={() => schedule(eq)}>
                Assign technician and schedule inspection
              </B>
              <label>
                Inspection findings
                <input value={note} onChange={(e) => N(e.target.value)} />
              </label>
              <B
                variant="outline"
                disabled={!note.trim()}
                onClick={async () => {
                  if (live) {
                    const open = history.find(
                      (j) => j.status === "In progress",
                    );
                    if (
                      await mutate(() =>
                        saveJob(db, {
                          eq,
                          id: open?.id || "",
                          tech: open?.tech || uid,
                          date: today(),
                          note,
                          status: "Completed",
                        }),
                      )
                    )
                      N("");
                    return;
                  }
                  change((d) => {
                    const open = d.maintenance.find(
                      (j) => j.eq === eq && j.status === "In progress",
                    );
                    jobUpdate(d, {
                      id: open?.id || id("JOB"),
                      date: today(),
                      eq,
                      tech: open?.tech || uid,
                      note,
                      status: "Completed",
                    });
                  });
                  N("");
                }}
              >
                Mark inspected
              </B>
              <Go to="/root-cause">Review shared dependencies</Go>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
export function Reports() {
  const { db, labs, equipment } = useLab(),
    [f, F] = useState<ReportFilter>({
      lab: "",
      eq: "",
      category: "",
      severity: "",
      type: reportTypes[1],
      start: days(6).slice(0, 10),
      end: today(),
    }),
    task = useTask<string>();
  function update(x: Partial<ReportFilter>) {
    F({ ...f, ...x });
    task.clear();
  }
  function generate() {
    task.run(() => ai.generateHealthReport(db, f));
  }
  return (
    <section className="aiBox stack reportBox">
      <AIStamp title="Lab health reports" />
      <div className="row">
        <Select
          value={f.type}
          label="Report type"
          options={live ? reportTypes.slice(0, -1) : reportTypes}
          set={(type) => {
            const n = reportTypes.indexOf(type);
            update({
              type,
              start: days(n === 0 ? 0 : n === 1 ? 6 : 29).slice(0, 10),
              end: today(),
              eq: "",
            });
          }}
        />
        <Select
          all="All laboratories"
          options={labs}
          value={f.lab}
          set={(lab) => update({ lab, eq: "" })}
        />
        <Select
          all="All equipment categories"
          options={
            live ? [...new Set(equipment.map((e) => e.category))] : devices
          }
          value={f.category}
          set={(category) => update({ category, eq: "" })}
        />
        <Select
          all="All severities"
          options={severities}
          value={f.severity}
          set={(severity) => update({ severity })}
        />
        <Select
          all="All equipment"
          value={f.eq}
          options={equipment
            .filter(
              (e) =>
                !e.archived &&
                (!f.lab || f.lab === e.lab) &&
                (!f.category || f.category === e.category),
            )
            .map((e) => e.id)}
          set={(eq) => update({ eq })}
        />
        <label>
          Report from
          <input
            type="date"
            value={f.start}
            max={f.end}
            onChange={(e) => update({ start: e.target.value })}
          />
        </label>
        <label>
          Report until
          <input
            type="date"
            value={f.end}
            min={f.start}
            onChange={(e) => update({ end: e.target.value })}
          />
        </label>
        <B
          disabled={
            task.busy ||
            !f.start ||
            !f.end ||
            f.start > f.end ||
            (f.type === reportTypes[3] && !f.eq)
          }
          onClick={generate}
        >
          {task.result ? "Regenerate report" : "Generate report"}
        </B>
      </div>
      {f.type === reportTypes[3] && !f.eq && (
        <small>Select one equipment ID</small>
      )}
      {task.feedback}
      {task.result && (
        <>
          <div className="aiReport">{task.result}</div>
          <div className="row">
            <B
              variant="outline"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(task.result!);
                  toast.success("Report copied");
                } catch {
                  toast.error(
                    "Clipboard unavailable. Select the report to copy it.",
                  );
                }
              }}
            >
              Copy report
            </B>
            <B
              variant="outline"
              onClick={() => {
                const a = document.createElement("a");
                a.href = URL.createObjectURL(
                  new Blob([task.result!], { type: "text/plain" }),
                );
                a.download = "LabTrace-" + f.end + ".txt";
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 1000);
              }}
            >
              Download text
            </B>
            <B variant="outline" onClick={() => print()}>
              Print summary
            </B>
            <B variant="ghost" onClick={() => task.clear()}>
              Close preview
            </B>
          </div>
        </>
      )}
    </section>
  );
}
