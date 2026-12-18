import {
  BarChart,
  Bar,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { live } from "../services/api";
import { Reports } from "../features/ai/Health";
import { useState } from "react";
import { useLab } from "../stores/workspace";
import { devices, done } from "../domain/models";
import {
  Head,
  Stats,
  B,
  Select,
  csv,
  useFilters,
  Empty,
} from "../components/ui";
function counts(values: string[]) {
  return [...new Set(values)].map((name) => ({
    name,
    value: values.filter((x) => x === name).length,
  }));
}
export default function Analytics({ compact = false }: { compact?: boolean }) {
  const { labs, equipment, incidents, maintenance, memories, users } = useLab(),
    f = useFilters(),
    [start, S] = useState(""),
    [end, E] = useState("");
  const range = (s: string) =>
    (!start || s.slice(0, 10) >= start) && (!end || s.slice(0, 10) <= end);
  const rows = equipment.filter(
      (e) =>
        !e.archived &&
        (!f.lab || e.lab === f.lab) &&
        (!f.category || e.category === f.category),
    ),
    has = (id: string) => rows.some((e) => e.id === id),
    issues = incidents.filter((i) => has(i.eq) && range(i.date)),
    closed = issues.filter((i) => done(i) && i.resolved),
    jobs = maintenance.filter((j) => has(j.eq) && range(j.date)),
    steps = issues.flatMap((i) => i.steps),
    ms = memories.filter((m) => has(m.eq) && range(m.date)),
    repeat = counts(issues.map((i) => i.eq)).filter((x) => x.value > 1);
  const metrics = {
    "Availability now": rows.length
      ? Math.round(
          (100 * rows.filter((e) => e.status === "Operational").length) /
            rows.length,
        ) + "%"
      : "—",
    "Mean resolution": closed.length
      ? (
          closed.reduce(
            (a, i) => a + Date.parse(i.resolved!) - Date.parse(i.date),
            0,
          ) /
          closed.length /
          3600000
        ).toFixed(1) + " h"
      : "—",
    "Recurring devices": repeat.length,
    "Steps recorded": steps.length,
    "Repeated failures": counts(
      steps.filter((s) => s.outcome === "Failed").map((s) => s.action),
    ).reduce((a, r) => a + r.value - 1, 0),
    ...(!live
      ? { "Memory retrieves": ms.reduce((a, m) => a + m.hits, 0) }
      : {}),
  };
  const charts: Record<string, string[]> = {
    "Equipment status": rows.map((e) => e.status),
    "Incidents over time": issues.map((i) => i.date.slice(0, 10)).sort(),
    "Incidents by laboratory": issues.map(
      (i) =>
        labs.find((l) => l.id === rows.find((e) => e.id === i.eq)?.lab)!.name,
    ),
    "Severity distribution": issues.map((i) => i.severity),
    "Recurring fault categories": issues
      .filter((i) => repeat.some((r) => r.name === i.eq))
      .map((i) => i.category),
    "Maintenance completion": jobs.map((j) => j.status),
    "Memory activity": ms.map((m) => m.type),
  };
  const workload = users
    .filter((u) => u.role === "Technician")
    .map((u) => [
      u.name,
      issues.filter((i) => i.tech === u.id && !done(i)).length,
      closed.filter((i) => i.tech === u.id).length,
    ]);
  return (
    <>
      <Head
        title={compact ? "Institution overview" : "Analytics"}
        sub={
          live
            ? "Server records · Equipment, incidents, maintenance and shared outcomes"
            : "Demo data · Current availability, incident creation dates, maintenance dates and memory creation dates"
        }
      >
        {!compact && (
          <>
            <B
              onClick={() =>
                csv("analytics", [
                  [live ? "Metric" : "Demo metric", "Value"],
                  ...Object.entries(metrics),
                  ...Object.entries(charts).flatMap(([k, v]) =>
                    counts(v).map((r) => [k, r.name, r.value]),
                  ),
                  ["Technician", "Active", "Resolved"],
                  ...workload,
                ])
              }
            >
              Export CSV
            </B>
            <B variant="outline" onClick={() => print()}>
              Print report
            </B>
          </>
        )}
      </Head>
      {!compact && <Reports />}
      {!compact && (
        <div className="row">
          <label>
            From
            <input
              type="date"
              max={end}
              value={start}
              onChange={(e) => S(e.target.value)}
            />
          </label>
          <label>
            Until
            <input
              type="date"
              min={start}
              value={end}
              onChange={(e) => E(e.target.value)}
            />
          </label>
          {f.labSelect}
          <Select
            value={f.category}
            set={f.C}
            options={
              live ? [...new Set(equipment.map((e) => e.category))] : devices
            }
            all="All categories"
          />
        </div>
      )}
      <Stats items={metrics} />
      <div className="duo">
        {Object.entries(charts).map(([name, values], j) => (
          <div key={name} className="card">
            <h3>{name}</h3>
            {values.length ? (
              <ResponsiveContainer width="100%" height={235}>
                <BarChart data={counts(values)}>
                  <CartesianGrid vertical={false} stroke="var(--line)" />
                  <XAxis
                    dataKey="name"
                    fontSize={10}
                    tickFormatter={(x) => String(x).slice(0, 14)}
                  />
                  <YAxis width={30} allowDecimals={false} />
                  <Tooltip contentStyle={{ background: "var(--surface)" }} />
                  <Bar
                    dataKey="value"
                    fill={j % 2 ? "#7c3aed" : "#2563eb"}
                    radius={[4, 4, 0, 0]}
                    animationDuration={350}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <Empty />
            )}
          </div>
        ))}
        <div className="card">
          <h3>Technician workload</h3>
          {workload.map(([n, a, r]) => (
            <p className="item" key={n}>
              {n} · {a} active · {r} resolved
            </p>
          ))}
        </div>
      </div>
    </>
  );
}
