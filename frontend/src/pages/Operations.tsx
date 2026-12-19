import { useState, lazy, Suspense } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  ScanLine,
  ArrowRight,
  CalendarDays,
  BadgeCheck,
  Plus,
  ChevronRight,
  ChevronLeft,
  Monitor,
  CircleAlert,
  Building2,
  Users,
  Wrench,
  CheckCircle2,
  TriangleAlert,
} from "lucide-react";
import { live, demoBuild } from "../services/api";
import { saveJob } from "../services/workspace";
import { useLab, change, jobUpdate, mutate } from "../stores/workspace";
import {
  id,
  severities,
  statuses,
  done,
  type MaintenanceRecord,
  type Incident,
  type Equipment,
} from "../domain/models";
import {
  B,
  Go,
  Head,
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
import "../styles/dashboard.css";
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
function EquipmentStatus({
  selected,
  setSelected,
  devices,
  to,
}: {
  selected: string;
  setSelected: (name: string) => void;
  devices: Equipment[];
  to: string;
}) {
  const groups = statuses.map((name) => ({
    name,
    items: devices.filter((e) => e.status === name),
  }));
  const current = groups.find((group) => group.name === selected);
  return (
    <section className="card deviceStatus">
      <div className="row spread">
        <h3>Equipment status</h3>
        <Link className="dashLink" to={to}>
          {to === "/equipment" ? "All equipment" : "Explore laboratory"}{" "}
          <ArrowRight />
        </Link>
      </div>
      {devices.length ? (
        <>
          <div className="deviceScale" aria-hidden="true">
            {groups.map(
              ({ name, items }) =>
                items.length > 0 && (
                  <span
                    key={name}
                    data-state={name}
                    style={{ flex: items.length }}
                  />
                ),
            )}
          </div>
          <div className="deviceKeys">
            {groups.map(({ name, items }) => (
              <button
                key={name}
                data-state={name}
                disabled={!items.length}
                aria-haspopup="dialog"
                onClick={() => setSelected(name)}
              >
                <i />
                {name} <b>{items.length}</b>
              </button>
            ))}
          </div>
        </>
      ) : (
        <Empty text="No equipment registered yet." />
      )}
      {current && (
        <Modal
          title={current.name + " (" + current.items.length + ")"}
          close={() => setSelected("")}
        >
          {!current.items.length && <Empty />}
          {current.items.map((e) => (
            <Link className="item" key={e.id} to={"/equipment/" + e.id}>
              <div className="grow">
                <b>{e.id}</b>
                <small>{e.name}</small>
              </div>
              <ArrowRight />
            </Link>
          ))}
        </Modal>
      )}
    </section>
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
    all = incidents
      .filter((i) => staff || i.reporter === uid)
      .sort((a, b) => b.updated.localeCompare(a.updated)),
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
    [filter, setFilter] = useState(""),
    [expanded, setExpanded] = useState(false),
    [selected, setSelected] = useState(""),
    [fixIndex, setFixIndex] = useState(0),
    [showAnalytics, setShowAnalytics] = useState(false);
  if (pathname === "/maintenance") return <Maintenance />;
  const groups: Record<string, Incident[]> = {
    "Priority queue": active,
    "Assigned to me": active.filter((i) => i.tech === uid),
    Unassigned: active.filter((i) => !i.tech),
    Critical: active.filter((i) => i.severity === "Critical"),
    Verification: active.filter((i) => i.status === "Awaiting verification"),
    "Completed repairs": resolved,
  };
  const activeDevices = new Set(active.map((i) => i.eq));
  const verified = memories
    .filter(
      (m) =>
        m.verified &&
        !m.invalid &&
        m.outcome === "Successful" &&
        devices.some((e) => e.id === m.eq),
    )
    .sort(
      (a, b) =>
        Number(activeDevices.has(b.eq)) - Number(activeDevices.has(a.eq)) ||
        b.updated.localeCompare(a.updated),
    );
  const mem = verified[fixIndex] ?? verified[0];
  const reports = new Map<string, number>();
  for (const i of all) reports.set(i.eq, (reports.get(i.eq) ?? 0) + 1);
  const recurring = devices
    .map((e) => ({ id: e.id, count: reports.get(e.id) ?? 0 }))
    .filter((e) => e.count > 1)
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
  const sessions = all
    .filter((i) => i.steps.length || i.sessions?.length)
    .slice(0, 4);
  const queues: Record<string, Incident[]> = staff
    ? groups
    : { "All reports": all, Active: active, Resolved: resolved };
  const currentFilter = filter in queues ? filter : Object.keys(queues)[0];
  const rows = queues[currentFilter];
  function changeQueue(name: string) {
    setFilter(name);
    setExpanded(false);
  }
  function focusQueue(name: string) {
    changeQueue(name);
    document.getElementById("incidentQueue")?.focus();
  }
  type Metric = [string, number, typeof Monitor, string | (() => void)];
  const metrics: Metric[] = [
    ["Equipment", db.stats?.total ?? devices.length, Monitor, "/equipment"],
    [
      "Operational",
      db.stats?.distribution.operational ??
        devices.filter((e) => e.status === statuses[0]).length,
      CheckCircle2,
      () => setSelected(statuses[0]),
    ],
    [
      "Active incidents",
      db.stats?.active ?? active.length,
      CircleAlert,
      () => focusQueue(staff ? "Priority queue" : "Active"),
    ],
  ];
  if (staff)
    metrics.push(
      [
        "Critical",
        groups.Critical.length,
        TriangleAlert,
        () => focusQueue("Critical"),
      ],
      [
        "Verification",
        groups.Verification.length,
        BadgeCheck,
        () => focusQueue("Verification"),
      ],
      ["Jobs", jobs.length, Wrench, "/maintenance"],
    );
  else
    metrics.push([
      "Resolved",
      db.stats?.resolved ?? resolved.length,
      BadgeCheck,
      () => focusQueue("Resolved"),
    ]);
  if (admin)
    metrics.push(
      [
        "Laboratories",
        labs.filter((x) => !x.archived).length,
        Building2,
        "/laboratories",
      ],
      ["Users", users.length, Users, "/users"],
    );
  return (
    <div className="dashboardView">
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
          <Plus />
          Report a problem
        </Go>
      </Head>
      <div className="stats dashMetrics" data-size={metrics.length}>
        {metrics.map(([label, count, Icon, action]) => {
          const content = (
            <>
              <small>
                <Icon />
                {label}
              </small>
              <strong>{count}</strong>
            </>
          );
          return typeof action === "function" ? (
            <button className="card" key={label} onClick={action}>
              {content}
            </button>
          ) : (
            <Link className="card" key={label} to={action}>
              {content}
            </Link>
          );
        })}
      </div>
      <div className="dashColumns">
        <EquipmentStatus
          selected={selected}
          setSelected={setSelected}
          devices={devices}
          to={!staff && lab ? "/laboratories/" + lab.id : "/equipment"}
        />
        <section className="card fixSample">
          <div className="row spread">
            <h3>
              <BadgeCheck /> Verified fix
            </h3>
            <Link className="dashLink" to="/memory">
              {live ? "Memory" : "Demo memory"} <ArrowRight />
            </Link>
          </div>
          {mem ? (
            <Link
              key={mem.id}
              aria-live="polite"
              className="fixRecord"
              to={"/memory/" + mem.id}
            >
              <small>
                {mem.eq} · {mem.symptom}
              </small>
              <strong>{mem.action}</strong>
            </Link>
          ) : (
            <p>Confirmed repairs will appear here.</p>
          )}
          <div className="row spread">
            <Link className="dashLink" to="/impact">
              Memory impact &amp; replay <ArrowRight />
            </Link>
            {!live && !demoBuild && (
              <Link className="dashLink" to="/comparison?providers=live">
                Try Gemini + Geniffy <ArrowRight />
              </Link>
            )}
            {verified.length > 1 && (
              <div className="fixControls">
                <button
                  aria-label="Previous verified fix"
                  onClick={() =>
                    setFixIndex(
                      (fixIndex + verified.length - 1) % verified.length,
                    )
                  }
                >
                  <ChevronLeft />
                </button>
                <button
                  aria-label="Next verified fix"
                  onClick={() => setFixIndex((fixIndex + 1) % verified.length)}
                >
                  <ChevronRight />
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
      <div className="dashColumns workLists">
        <section className="card dashQueue" id="incidentQueue" tabIndex={-1}>
          <div className="row spread">
            <h3>
              {staff ? "Incident queue" : "My incidents"}{" "}
              <span>{rows.length}</span>
            </h3>
            <Select
              label="Filter incident queue"
              value={currentFilter}
              set={changeQueue}
              options={Object.entries(queues).map(([id, items]) => ({
                id,
                name: id + " (" + items.length + ")",
              }))}
            />
          </div>
          {!rows.length && (
            <Empty
              text={
                staff
                  ? "No incidents in this queue."
                  : "You haven't reported any incidents."
              }
            />
          )}
          {rows.slice(0, expanded ? undefined : 10).map((i) => (
            <Link className="queueRow" key={i.id} to={"/incidents/" + i.id}>
              <div>
                <b>{i.title}</b>
                <small>
                  {i.eq} · {i.id} · {date(i.updated)}
                </small>
              </div>
              <span className="urgency" data-level={i.severity}>
                {i.severity}
              </span>
              <Pill s={i.status} />
              <ChevronRight />
            </Link>
          ))}
          {rows.length > 10 && (
            <button
              className="dashLink"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded
                ? "Show fewer"
                : "Show all " + rows.length + " incidents"}
            </button>
          )}
          <Link className="dashLink" to="/incidents">
            Incident history <ArrowRight />
          </Link>
        </section>
        <div className="stack">
          {staff && (
            <>
              <section className="card">
                <div className="row spread">
                  <h3>Scheduled work</h3>
                  <Link className="dashLink" to="/maintenance">
                    Maintenance <ArrowRight />
                  </Link>
                </div>
                {!jobs.length && <Empty text="No upcoming maintenance." />}
                {jobs
                  .sort((a, b) => a.date.localeCompare(b.date))
                  .slice(0, 5)
                  .map((j) => (
                    <Link to="/maintenance" key={j.id} className="item">
                      <CalendarDays />
                      <div className="grow">
                        <b>{j.eq}</b>
                        <small>{date(j.date)}</small>
                      </div>
                      <Pill s={j.status} />
                    </Link>
                  ))}
              </section>
              <section className="card">
                <h3>Repeat reports</h3>
                {!recurring.length && (
                  <Empty text="No equipment has multiple reports." />
                )}
                {recurring.map((e) => (
                  <Link className="item" key={e.id} to={"/equipment/" + e.id}>
                    <b>{e.id}</b>
                    <span
                      className="reportBar"
                      style={{ flexGrow: e.count / recurring[0].count }}
                    />
                    <small>{e.count} reports</small>
                  </Link>
                ))}
              </section>
            </>
          )}
          <section className="card">
            <h3>Recent sessions</h3>
            {!sessions.length && (
              <Empty text="No troubleshooting sessions yet." />
            )}
            {sessions.map((i) => (
              <Link key={i.id} className="item" to={"/troubleshooting/" + i.id}>
                <div className="grow">
                  <b>{i.eq}</b>
                  <small>{date(i.updated)}</small>
                </div>
                {i.steps.length} {i.steps.length === 1 ? "step" : "steps"}{" "}
                <ChevronRight />
              </Link>
            ))}
          </section>
        </div>
      </div>
      {admin && (
        <>
          <div className="row spread">
            <B
              variant="outline"
              aria-expanded={showAnalytics}
              onClick={() => setShowAnalytics(!showAnalytics)}
            >
              {showAnalytics ? "Hide" : "Show"} institution overview
            </B>
            <Go to="/analytics">
              Analytics <ArrowRight />
            </Go>
          </div>
          {showAnalytics && (
            <Suspense fallback="Loading charts...">
              <Analytics compact />
            </Suspense>
          )}
        </>
      )}
    </div>
  );
}
