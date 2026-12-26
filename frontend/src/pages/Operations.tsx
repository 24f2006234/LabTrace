import { useState, lazy, Suspense } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  ScanLine,
  ArrowRight,
  CalendarDays,
  MapPin,
  BadgeCheck,
  Plus,
  ChevronRight,
  ChevronLeft,
  Monitor,
  CircleAlert,
  Building2,
  Wrench,
  CheckCircle2,
  LayoutGrid,
  List,
  BookOpenCheck,
  Stethoscope,
} from "lucide-react";
import { live, demoBuild } from "../services/api";
import { saveJob } from "../services/workspace";
import {
  useLab,
  change,
  jobUpdate,
  mutate,
  read,
  save,
} from "../stores/workspace";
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
  Priority,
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
  recurring,
  to,
}: {
  selected: string;
  setSelected: (name: string) => void;
  devices: Equipment[];
  recurring: { id: string; count: number }[];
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
      {recurring.length > 0 && (
        <div className="mostReported">
          <small>Most reported</small>
          {recurring.map((e) => (
            <Link key={e.id} className="repChip" to={"/equipment/" + e.id}>
              <b>{e.id}</b>
              {e.count}
            </Link>
          ))}
        </div>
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

function ago(s: string) {
  const mins = Math.round((Date.now() - new Date(s).getTime()) / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return mins + "m ago";
  if (mins < 1440) return Math.round(mins / 60) + "h ago";
  if (mins < 10080) return Math.round(mins / 1440) + "d ago";
  return new Date(s).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  });
}
function IncidentCard({ i }: { i: Incident }) {
  const worked = i.steps.filter((st) => st.outcome === "Successful").length,
    symptom = i.symptom?.trim() || "",
    repeatsTitle = symptom
      .toLowerCase()
      .startsWith(i.title.trim().toLowerCase());
  return (
    <Link className="incCard" to={"/incidents/" + i.id}>
      <div className="incTop">
        <span className="incRef">{i.eq}</span>
        <span className="incCat">{i.category}</span>
        <time dateTime={i.updated}>{ago(i.updated)}</time>
      </div>
      <strong className="incTitle">{i.title}</strong>
      {symptom && !repeatsTitle && <p className="incText">{symptom}</p>}
      {i.steps.length > 0 && (
        <span className="tries" data-worked={worked > 0}>
          {worked && i.steps.length === 1
            ? "Worked on the first attempt"
            : worked
              ? worked + " of " + i.steps.length + " attempts worked"
              : i.steps.length +
                (i.steps.length === 1 ? " attempt so far" : " attempts so far")}
        </span>
      )}
      <div className="incFoot">
        <span className="prio" data-level={i.severity}>
          <Priority level={i.severity} />
          {i.severity}
        </span>
        <Pill s={i.status} />
      </div>
    </Link>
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
    [showAnalytics, setShowAnalytics] = useState(false),
    [view, setView] = useState<"grid" | "list">(read("dashView", "grid"));
  function changeView(v: "grid" | "list") {
    save("dashView", v);
    setView(v);
  }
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
  const operational =
      db.stats?.distribution.operational ??
      devices.filter((e) => e.status === statuses[0]).length,
    totalDevices = db.stats?.total ?? devices.length,
    activeCount = db.stats?.active ?? active.length,
    resolvedCount = db.stats?.resolved ?? resolved.length;
  type Metric = {
    label: string;
    value: number;
    note: string;
    Icon: typeof Monitor;
    tone: string;
    action: string | (() => void);
    meter?: number;
  };
  const metrics: Metric[] = [
    {
      label: staff ? "Equipment" : "Equipment in your lab",
      value: totalDevices,
      note: operational + " operational",
      Icon: Monitor,
      tone: "blue",
      action: "/equipment",
      meter: totalDevices ? operational / totalDevices : 0,
    },
    {
      label: staff ? "Active incidents" : "My open reports",
      value: activeCount,
      note: staff
        ? groups.Critical.length + " critical"
        : active.filter((i) => !i.tech).length + " waiting for a technician",
      Icon: CircleAlert,
      tone: "red",
      action: () => focusQueue(staff ? "Priority queue" : "Active"),
    },
    staff
      ? {
          label: "Awaiting verification",
          value: groups.Verification.length,
          note: jobs.length + " maintenance jobs open",
          Icon: BadgeCheck,
          tone: "amber",
          action: () => focusQueue("Verification"),
        }
      : {
          label: "Resolved",
          value: resolvedCount,
          note: "Closed with a recorded fix",
          Icon: CheckCircle2,
          tone: "green",
          action: () => focusQueue("Resolved"),
        },
    {
      label: "Verified fixes",
      value: verified.length,
      note: staff ? "Shared in lab memory" : "For equipment in your lab",
      Icon: BookOpenCheck,
      tone: "violet",
      action: "/memory",
    },
  ];
  const hour = new Date().getHours(),
    greeting =
      hour < 12
        ? "Good morning"
        : hour < 18
          ? "Good afternoon"
          : "Good evening",
    today = new Date().toLocaleDateString("en-GB", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  return (
    <div className="dashboardView">
      <header className="head hello">
        <div>
          <p className="helloDate">
            <time dateTime={new Date().toISOString().slice(0, 10)}>
              {today}
            </time>
          </p>
          <h1>
            {greeting}, {user!.name.split(" ")[0]}
          </h1>
          <div className="helloMeta">
            <span className="helloRole">{user!.role}</span>
            <span className="helloPlace">
              <MapPin aria-hidden="true" />
              {staff ? (
                live ? (
                  "LabTrace"
                ) : (
                  "Demo Institute"
                )
              ) : lab ? (
                <>
                  {lab.name}
                  <span>{lab.location}</span>
                </>
              ) : (
                "No laboratory assigned"
              )}
            </span>
          </div>
        </div>
      </header>
      <nav className="quick" aria-label="Quick actions">
        {(
          [
            [
              "/incidents/new",
              "Report a problem",
              "Log an equipment fault",
              Plus,
              "blue",
            ],
            [
              "/scan",
              "Scan QR",
              "Open a workstation record",
              ScanLine,
              "green",
            ],
            staff
              ? [
                  "/maintenance",
                  "Plan maintenance",
                  "Schedule inspections",
                  CalendarDays,
                  "amber",
                ]
              : [
                  "/troubleshooting",
                  "Troubleshoot",
                  "Guided repair steps",
                  Stethoscope,
                  "amber",
                ],
            [
              "/memory",
              "Search memory",
              "Fixes that worked before",
              BookOpenCheck,
              "violet",
            ],
          ] as [string, string, string, typeof Plus, string][]
        ).map(([to, title, text, Icon, tone]) => (
          <Link key={to} to={to} className="quickCard">
            <span className="quickIcon" data-tone={tone}>
              <Icon />
            </span>
            <span className="grow">
              <b>{title}</b>
              <small>{text}</small>
            </span>
          </Link>
        ))}
      </nav>
      <div className="kpis">
        {metrics.map(({ label, value, note, Icon, tone, action, meter }) => {
          const content = (
            <>
              <span className="kpiTop">
                <span className="kpiIcon" data-tone={tone}>
                  <Icon />
                </span>
                {label}
              </span>
              <strong>{value}</strong>
              <small>{note}</small>
              {meter !== undefined && (
                <span className="kpiMeter" aria-hidden="true">
                  <i style={{ width: Math.round(meter * 100) + "%" }} />
                </span>
              )}
            </>
          );
          return typeof action === "function" ? (
            <button className="kpi" key={label} onClick={action}>
              {content}
            </button>
          ) : (
            <Link className="kpi" key={label} to={action}>
              {content}
            </Link>
          );
        })}
      </div>
      <section
        className="card incBoard dashQueue"
        id="incidentQueue"
        tabIndex={-1}
        aria-labelledby="boardTitle"
      >
        <div className="boardHead">
          <h3 id="boardTitle">
            {staff ? "All incidents" : "My incidents"}
            <span className="count">{rows.length}</span>
          </h3>
          <div className="boardTools">
            <div className="viewToggle" role="group" aria-label="Layout">
              <button
                aria-label="Grid view"
                aria-pressed={view === "grid"}
                onClick={() => changeView("grid")}
              >
                <LayoutGrid />
              </button>
              <button
                aria-label="List view"
                aria-pressed={view === "list"}
                onClick={() => changeView("list")}
              >
                <List />
              </button>
            </div>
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
        {view === "grid" ? (
          <div className={"incGrid" + (expanded ? " expanded" : "")}>
            {rows.slice(0, expanded ? undefined : 8).map((i) => (
              <IncidentCard key={i.id} i={i} />
            ))}
          </div>
        ) : (
          rows.slice(0, expanded ? undefined : 10).map((i) => (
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
          ))
        )}
        <div className="boardFoot">
          {rows.length > (view === "grid" ? 8 : 10) && (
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
        </div>
      </section>
      <div className="dashColumns">
        <EquipmentStatus
          selected={selected}
          setSelected={setSelected}
          devices={devices}
          recurring={staff ? recurring : []}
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
      <div className={"dashPair" + (staff ? "" : " single")}>
        {staff && (
          <section className="card compactList">
            <div className="row spread">
              <h3>Scheduled work</h3>
              <Link className="dashLink" to="/maintenance">
                Maintenance <ArrowRight />
              </Link>
            </div>
            {!jobs.length && <Empty text="No upcoming maintenance." />}
            {jobs
              .sort((a, b) => a.date.localeCompare(b.date))
              .slice(0, 4)
              .map((j) => (
                <Link to="/maintenance" key={j.id} className="miniRow">
                  <span className="miniIcon">
                    <CalendarDays />
                  </span>
                  <b>{j.eq}</b>
                  <small>{date(j.date)}</small>
                  <Pill s={j.status} />
                </Link>
              ))}
          </section>
        )}
        <section className="card compactList">
          <div className="row spread">
            <h3>Recent sessions</h3>
            <Link className="dashLink" to="/troubleshooting">
              Troubleshooting <ArrowRight />
            </Link>
          </div>
          {!sessions.length && (
            <Empty text="No troubleshooting sessions yet." />
          )}
          {sessions.map((i) => (
            <Link
              key={i.id}
              className="miniRow"
              to={"/troubleshooting/" + i.id}
            >
              <span className="miniIcon">
                <Wrench />
              </span>
              <b>{i.eq}</b>
              <small>{date(i.updated)}</small>
              <span className="steps">
                {i.steps.length} {i.steps.length === 1 ? "step" : "steps"}
              </span>
            </Link>
          ))}
        </section>
      </div>
      {admin && (
        <section className="card overview">
          <div className="overviewHead">
            <span className="kpiIcon" data-tone="blue">
              <Building2 />
            </span>
            <div className="grow">
              <h3>Institution overview</h3>
              <small>
                {labs.filter((x) => !x.archived).length} laboratories ·{" "}
                {users.length} people · charts across equipment and incidents
              </small>
            </div>
            <B
              variant="outline"
              aria-expanded={showAnalytics}
              onClick={() => setShowAnalytics(!showAnalytics)}
            >
              {showAnalytics ? "Hide charts" : "Show charts"}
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
        </section>
      )}
    </div>
  );
}
