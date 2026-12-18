import { useState, lazy, Suspense } from "react";
import { Link, useLocation } from "react-router-dom";
import { ScanLine, BrainCircuit, CalendarDays } from "lucide-react";
import { live } from "../services/api";
import { saveJob } from "../services/workspace";
import { useLab, change, jobUpdate, mutate } from "../stores/workspace";
import {
  id,
  severities,
  statuses,
  done,
  type MaintenanceRecord,
  type Incident,
} from "../domain/models";
import {
  B,
  Go,
  Head,
  Stats,
  Modal,
  Pill,
  IncidentRows,
  Empty,
  date,
  Select,
} from "../components/ui";
const Analytics = lazy(() => import("./Analytics"));
import { Health } from "../features/ai/Health";
import { calculateMaintenancePriority as priority } from "../features/ai/service";
export { priority };
function Maintenance() {
  const { equipment, incidents, maintenance, users, db } = useLab(),
    [job, J] = useState<MaintenanceRecord>(),
    [state, S] = useState("");
  const devices = equipment.filter((e) => !e.archived),
    techs = users.filter((u) => u.role === "Technician" && u.active),
    queue = devices
      .map((e) => ({ ...priority(e, incidents), eq: e.id }))
      .filter((x) => x.score)
      .sort((a, b) => b.score - a.score);
  function schedule(eq: string) {
    J({
      id: id("JOB"),
      date: "",
      eq,
      tech: techs[0]?.id || "",
      note: "",
      status: "Scheduled",
    });
  }
  const states = ["Scheduled", "In progress", "Completed", "Verified"],
    rows = maintenance
      .filter((j) => !state || j.status === state)
      .sort((a, b) => a.date.localeCompare(b.date));
  return (
    <>
      <Head
        title="Maintenance centre"
        sub={
          live
            ? "Inspection priorities from reported incidents and equipment status."
            : "Inspection priorities from demo records. Scores describe current conditions only."
        }
      >
        <B disabled={!devices.length} onClick={() => schedule(devices[0].id)}>
          <CalendarDays />
          Schedule maintenance
        </B>
      </Head>
      <Health schedule={schedule} />
      <div className="duo">
        <section className="card">
          <h3>Priority queue</h3>
          {live && db.queue && (
            <>
              <IncidentRows
                ids={db.queue.incidents
                  .filter((r) => incidents.some((i) => i.id === r.id))
                  .map((r) => r.id)}
              />
              <small>
                {db.queue.equipment.length} devices need attention ·{" "}
                {db.queue.recurring.length} recurring categories
              </small>
            </>
          )}
          {queue.map((x) => (
            <div className="item" key={x.eq}>
              <div className="grow">
                <Link to={"/equipment/" + x.eq}>{x.eq}</Link> · {x.count}{" "}
                incidents · Score {x.score} · {x.level}
                <small>{x.reason}</small>
              </div>
              <B variant="outline" size="sm" onClick={() => schedule(x.eq)}>
                Schedule
              </B>
            </div>
          ))}
        </section>
        <section className="card">
          <div className="row spread">
            <h3>Maintenance schedule</h3>
            <Select all="All jobs" value={state} set={S} options={states} />
          </div>
          {!rows.length && <Empty />}
          {rows.map((j) => (
            <button key={j.id} className="item" onClick={() => J(j)}>
              <div className="grow">
                <b>
                  {j.eq} · {date(j.date)}
                </b>
                <small>
                  {users.find((u) => u.id === j.tech)?.name} · {j.note}
                </small>
              </div>
              <Pill s={j.status} />
            </button>
          ))}
        </section>
      </div>
      {job && (
        <Modal title="Maintenance record" close={() => J(undefined)}>
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault();
              if (live) {
                if (!(await mutate(() => saveJob(db, job)))) return;
              } else change((d) => jobUpdate(d, job));
              J(undefined);
            }}
          >
            <label>
              Equipment
              <Select
                value={job.eq}
                options={
                  maintenance.some((x) => x.id === job.id)
                    ? [job.eq]
                    : devices.map((x) => x.id)
                }
                set={(eq) => J({ ...job, eq })}
              />
            </label>
            <label>
              Inspection date
              <input
                type="date"
                value={job.date}
                required
                onChange={(e) => J({ ...job, date: e.target.value })}
              />
            </label>
            <label>
              Technician
              <Select
                value={job.tech}
                options={techs}
                set={(tech) => J({ ...job, tech })}
              />
            </label>
            <label>
              Status
              <Select
                options={states}
                value={job.status}
                set={(status) => J({ ...job, status })}
              />
            </label>
            <label>
              Inspection notes
              <textarea
                value={job.note}
                required={["Verified", "Completed"].includes(job.status)}
                onChange={(e) => J({ ...job, note: e.target.value })}
              />
            </label>
            <B disabled={!job.tech}>Save maintenance</B>
          </form>
        </Modal>
      )}
    </>
  );
}
export default function Operations() {
  const { pathname } = useLocation(),
    {
      user,
      uid,
      staff,
      admin,
      db,
      users,
      equipment,
      labs,
      incidents,
      memories,
      maintenance,
    } = useLab();
  const lab =
      labs.find((x) => x.id === user!.lab && !x.archived) ||
      labs.find((x) => !x.archived)!,
    devices = equipment.filter(
      (e) => !e.archived && (live || staff || e.lab === lab?.id),
    ),
    all = incidents.filter((i) => staff || i.reporter === uid),
    active = all
      .filter((i) => !done(i))
      .sort(
        (a, b) =>
          severities.indexOf(b.severity) - severities.indexOf(a.severity),
      ),
    resolved = all.filter(done),
    jobs = maintenance.filter(
      (j) =>
        !["Completed", "Verified"].includes(j.status) &&
        (admin || j.tech === uid),
    ),
    [filter, F] = useState("Priority queue");
  if (pathname === "/maintenance") return <Maintenance />;
  const groups: Record<string, Incident[]> = {
    "Priority queue": active,
    "Assigned to me": active.filter((i) => i.tech === uid),
    Unassigned: active.filter((i) => !i.tech),
    Critical: active.filter((i) => i.severity === "Critical"),
    Verification: active.filter((i) => i.status === "Awaiting verification"),
    "Completed repairs": resolved,
  };
  const mem = memories.find(
    (m) =>
      m.verified &&
      !m.invalid &&
      m.outcome === "Successful" &&
      devices.some((e) => e.id === m.eq),
  );
  return (
    <>
      <Head
        title={"Welcome, " + user!.name.split(" ")[0]}
        sub={
          user!.role +
          " workspace · " +
          (staff
            ? live
              ? "LabTrace"
              : "Demo Institute"
            : lab
              ? lab.name + " · " + lab.location
              : "No laboratory")
        }
      >
        <Go to="/scan">
          <ScanLine /> Scan QR
        </Go>
        <Go primary to="/incidents/new">
          Report a problem
        </Go>
      </Head>
      <div className={admin ? "adminStats" : ""}>
        <Stats
          items={{
            ...(admin
              ? {
                  ...(live ? { Users: users.length } : {}),
                  Laboratories: labs.filter((x) => !x.archived).length,
                  Equipment: db.stats?.total ?? devices.length,
                  "Under maintenance": devices.filter(
                    (e) => e.status === "Under maintenance",
                  ).length,
                  Memories: memories.length,
                  Unavailable: devices.filter((e) => e.status !== statuses[0])
                    .length,
                }
              : {}),
            Operational:
              db.stats?.distribution.operational ??
              devices.filter((e) => e.status === "Operational").length,
            "Active incidents": db.stats?.active ?? active.length,
            ...(staff
              ? {
                  Critical: groups.Critical.length,
                  "Pending verification": groups.Verification.length,
                  "Maintenance jobs": jobs.length,
                }
              : { Resolved: db.stats?.resolved ?? resolved.length }),
          }}
        />
      </div>
      <div className="row">
        {(admin
          ? ["laboratories", "equipment", "users", "maintenance", "analytics"]
          : staff
            ? ["maintenance", "memory"]
            : []
        ).map((x) => (
          <Go key={x} to={"/" + x}>
            {x[0].toUpperCase() + x.slice(1)}
          </Go>
        ))}
        {!staff && lab && (
          <Go to={"/laboratories/" + lab.id}>Explore laboratory</Go>
        )}
        <Go to="/incidents">Incident history</Go>
      </div>
      <div className="trio dash">
        <section className="card">
          <div className="row spread">
            <h3>{staff ? "Incident queue" : "Recent incidents"}</h3>
            {staff && (
              <Select value={filter} set={F} options={Object.keys(groups)} />
            )}
          </div>
          <IncidentRows
            ids={(staff ? groups[filter] : all).slice(0, 10).map((i) => i.id)}
          />
        </section>
        <div className="stack">
          {staff && (
            <>
              <section className="card">
                <h3>Scheduled work</h3>
                {!jobs.length && <Empty />}
                {jobs.map((j) => (
                  <Link to="/maintenance" key={j.id} className="item">
                    {j.eq} · {date(j.date)} <Pill s={j.status} />
                  </Link>
                ))}
              </section>
              <section className="card">
                <h3>Recurring faults</h3>
                {devices
                  .filter((e) => all.filter((i) => i.eq === e.id).length > 1)
                  .slice(0, 5)
                  .map((e) => (
                    <Link className="item" key={e.id} to={"/equipment/" + e.id}>
                      {e.id} · {all.filter((i) => i.eq === e.id).length} reports
                    </Link>
                  ))}
              </section>
            </>
          )}
          <section className="card stack">
            <h3>
              <BrainCircuit /> Memory · {live ? "Shared outcomes" : "simulated"}
            </h3>
            {mem ? (
              <Link to={"/memory/" + mem.id}>
                {mem.eq} · {mem.action}
              </Link>
            ) : (
              <Empty />
            )}
            <Go to="/comparison">See how memory works</Go>
          </section>
          <section className="card">
            <h3>Recent sessions</h3>
            {all
              .filter((i) => i.steps.length || i.sessions?.length)
              .slice(0, 4)
              .map((i) => (
                <Link
                  key={i.id}
                  className="item"
                  to={"/troubleshooting/" + i.id}
                >
                  {i.eq} · {i.steps.length} steps · {date(i.updated)}
                </Link>
              ))}
          </section>
        </div>
      </div>
      {admin && (
        <Suspense fallback="Loading charts…">
          <Analytics compact />
        </Suspense>
      )}
    </>
  );
}
