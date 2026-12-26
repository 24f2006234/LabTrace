import { useEffect, useState } from "react";
import {
  NavLink,
  Link,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  LayoutDashboard,
  ChartNoAxesCombined,
  Building2,
  Monitor,
  ScanLine,
  TriangleAlert,
  Wrench,
  CalendarDays,
  BrainCircuit,
  BookOpen,
  ChartColumn,
  Users,
  Settings,
  Network,
  Share2,
  ScanSearch,
  Search,
  Bell,
  Sun,
  Moon,
  PanelLeft,
  ChevronDown,
  LogOut,
  Menu,
  Sparkles,
  MoreHorizontal,
  FileWarning,
  BadgeCheck,
} from "lucide-react";
import { done } from "../domain/models";
import { Assistant } from "../features/ai/Assistant";
import { motion } from "motion/react";
import { live, request, demoBuild } from "../services/api";
import {
  useLab,
  logout,
  mutate,
  change,
  preference,
  save,
  read,
} from "../stores/workspace";
import {
  Logo,
  Go,
  B,
  Find,
  Modal,
  matches,
  Empty,
  date,
} from "../components/ui";
const links = [
  ["dashboard", "Dashboard", LayoutDashboard],
  ["laboratories", "Laboratories", Building2],
  ["equipment", "Equipment", Monitor],
  ["scan", "Scan QR", ScanLine],
  ["incidents", "Incidents", TriangleAlert],
  ["troubleshooting", "Troubleshooting", Wrench],
  ["maintenance", "Maintenance", CalendarDays],
  ["memory", "Memory Intelligence", BrainCircuit],
  ["impact", "Memory impact", ChartNoAxesCombined],
  ["analyzer", "Fault Analyzer", ScanSearch],
  ["root-cause", "Root Cause Intelligence", Network],
  ["collective", "Collective Intelligence", Share2],
  ["knowledge", "Knowledge Library", BookOpen],
  ["analytics", "Analytics", ChartColumn],
  ["users", "Users", Users],
  ["settings", "Settings", Settings],
] as const;
const sections = [
  [
    "Workspace",
    LayoutDashboard,
    [
      "dashboard",
      "laboratories",
      "equipment",
      "scan",
      "incidents",
      "troubleshooting",
      "maintenance",
    ],
  ],
  [
    "Intelligence",
    BrainCircuit,
    [
      "memory",
      "impact",
      "analyzer",
      "root-cause",
      "collective",
      "knowledge",
      "analytics",
    ],
  ],
  ["Manage", Settings, ["users", "settings"]],
] as const;
const sectionOf = (name: string) =>
  Math.max(
    0,
    sections.findIndex(([, , names]) =>
      (names as readonly string[]).includes(name),
    ),
  );
const today = () => new Date().toDateString();
export const allowed = (n: string, r: string) =>
  !["users", "analytics"].includes(n)
    ? !["maintenance", "root-cause"].includes(n) || r !== "Student"
    : r === "Administrator";
export function Missing({ denied = false }: { denied?: boolean }) {
  return (
    <main className="auth">
      <Logo />
      <h1>{denied ? "Access restricted" : "404 · Page not found"}</h1>
      <Go to="/dashboard">Dashboard</Go>
      <Go to="/demo">Switch demo role</Go>
    </main>
  );
}
export function Notices({ short = false }: { short?: boolean }) {
  const { notifications, uid, staff } = useLab(),
    [filter, F] = useState(false);
  const rows = notifications.filter(
    (n) =>
      (staff || !n.link.startsWith("/maintenance")) &&
      (!filter || !n.read.includes(uid)),
  );
  return (
    <div className="stack">
      <div className="row">
        <B variant="outline" onClick={() => F(!filter)}>
          {filter ? "Show all" : "Unread only"}
        </B>
        <B
          variant="ghost"
          onClick={() =>
            live
              ? mutate(
                  () =>
                    request("/notifications/read", "POST", {
                      ids: rows.map((n) => n.id),
                    }),
                  "All read",
                )
              : change(
                  (d) =>
                    d.notifications.forEach((n) => {
                      if (!n.read.includes(uid)) n.read.push(uid);
                    }),
                  "All read",
                )
          }
        >
          Mark all as read
        </B>
      </div>
      {!rows.length && <Empty />}
      {rows.slice(0, short ? 5 : undefined).map((n) => (
        <Link
          key={n.id}
          className="item"
          to={n.link}
          onClick={() =>
            live
              ? mutate(
                  () => request("/notifications/read", "POST", { ids: [n.id] }),
                  "",
                )
              : change((d) => {
                  if (!n.read.includes(uid))
                    d.notifications.find((x) => x.id === n.id)!.read.push(uid);
                }, "")
          }
        >
          <div>
            {!n.read.includes(uid) && <b className="accent">Unread · </b>}
            {n.text}
            <small>{date(n.date)}</small>
          </div>
        </Link>
      ))}
      {short && <Go to="/notifications">View all notifications</Go>}
    </div>
  );
}
export function Shell() {
  const {
      user,
      uid,
      notifications,
      labs,
      equipment,
      incidents,
      memories,
      staff,
    } = useLab(),
    nav = useNavigate(),
    { pathname } = useLocation();
  const [mini, M] = useState(read("mini", false)),
    [panel, P] = useState(""),
    [q, Q] = useState("");
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        P("Search");
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const items = links.filter(([n]) => allowed(n, user!.role)),
    count = notifications.filter(
      (n) =>
        !n.read.includes(uid) && (staff || !n.link.startsWith("/maintenance")),
    ).length;
  const page = pathname.split("/")[1],
    [view, V] = useState(sectionOf(page));
  useEffect(() => {
    P("");
    V(sectionOf(page));
  }, [pathname, page]);
  const visible = incidents
      .filter((i) => staff || i.reporter === uid)
      .sort((a, b) => b.updated.localeCompare(a.updated)),
    fixes = memories.filter(
      (m) => m.verified && !m.invalid && m.outcome === "Successful",
    ),
    badges: Record<string, number> = {
      incidents: visible.filter((i) => !done(i)).length,
      memory: fixes.length,
    },
    recent = visible.slice(0, 8),
    [title, , names] = sections[view],
    org = live ? "LabTrace" : "Demo Institute";
  const menu = (
    <>
      <Logo />
      {sections.map(([s, , names]) => (
        <details key={s} open>
          <summary>{s}</summary>
          {items
            .filter(([n]) => (names as readonly string[]).includes(n))
            .map(([n, t, I]) => (
              <NavLink title={t} key={n} to={"/" + n}>
                <I />
                {t}
              </NavLink>
            ))}
        </details>
      ))}
    </>
  );
  const results = [
    ...items.map(([n, t]) => [t, "/" + n]),
    ...labs
      .filter((x) => !x.archived)
      .map((x) => [x.name, "/laboratories/" + x.id]),
    ...equipment
      .filter((x) => !x.archived)
      .map((x) => [x.id + " " + x.name, "/equipment/" + x.id]),
    ...incidents.map((x) => [x.id + " " + x.title, "/incidents/" + x.id]),
    ...memories.map((x) => [x.id + " " + x.action, "/memory/" + x.id]),
  ]
    .filter(([s]) => matches(q, s))
    .slice(0, 14);
  let lastDay = "";
  return (
    <div className={"shell " + (mini ? "mini" : "")}>
      <aside className="side">
        <nav className="rail" aria-label="Sections">
          <Link className="railMark" to="/dashboard" aria-label="Dashboard">
            <img alt="" src="/mark.svg" width="440" height="392" />
          </Link>
          <button
            className="railBtn"
            aria-label={mini ? "Expand sidebar" : "Collapse sidebar"}
            title={mini ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => {
              save("mini", !mini);
              M(!mini);
            }}
          >
            <PanelLeft />
          </button>
          <div className="railGroup">
            {sections.map(([s, Icon, names], i) =>
              mini ? (
                <NavLink
                  key={s}
                  className={
                    "railBtn" + (sectionOf(page) === i ? " current" : "")
                  }
                  to={"/" + names[0]}
                  title={s}
                  aria-label={s}
                >
                  <Icon />
                </NavLink>
              ) : (
                <button
                  key={s}
                  className={"railBtn" + (view === i ? " current" : "")}
                  aria-pressed={view === i}
                  title={s}
                  aria-label={s}
                  onClick={() => V(i)}
                >
                  <Icon />
                </button>
              ),
            )}
            <button
              className="railBtn spark"
              aria-label="Open AI assistant"
              title="AI assistant"
              onClick={() => P("AI assistant")}
            >
              <Sparkles />
            </button>
          </div>
          <div className="railGroup end">
            {allowed("settings", user!.role) && (
              <NavLink
                className="railBtn"
                to="/settings"
                title="Settings"
                aria-label="Settings"
              >
                <Settings />
              </NavLink>
            )}
            <button
              className="railAvatar"
              aria-label="Open profile"
              title={user!.name}
              onClick={() => P("Profile")}
            >
              {user!.name[0]}
            </button>
          </div>
        </nav>
        {!mini && (
          <div className="panel">
            <button
              className="org"
              title="Institution"
              onClick={() => P("Institution")}
            >
              <span className="orgTile">{org[0]}</span>
              <span className="grow">{org}</span>
              <ChevronDown />
            </button>
            <div className="panelHead">
              <strong>{title}</strong>
              <button
                aria-label="Search pages and records"
                title="Search"
                onClick={() => P("Search")}
              >
                <MoreHorizontal />
              </button>
            </div>
            <nav className="panelNav" aria-label={title}>
              {items
                .filter(([n]) => (names as readonly string[]).includes(n))
                .map(([n, t, I]) => (
                  <NavLink key={n} to={"/" + n}>
                    <I />
                    <span className="grow">{t}</span>
                    {!!badges[n] && <b className="count">{badges[n]}</b>}
                  </NavLink>
                ))}
            </nav>
            <details className="panelList" open>
              <summary>
                <FileWarning />
                <span className="grow">Recent updates</span>
                <b className="count">{visible.length}</b>
                <ChevronDown className="chev" />
              </summary>
              {!recent.length && <Empty text="No reports yet." />}
              {recent.map((i) => {
                const day =
                  new Date(i.updated).toDateString() === today()
                    ? "Today"
                    : "Earlier";
                const label = day !== lastDay ? day : "";
                lastDay = day;
                return (
                  <div key={i.id}>
                    {label && <small className="day">{label}</small>}
                    <Link
                      to={"/incidents/" + i.id}
                      className="recent"
                      title={i.title}
                    >
                      <span
                        className="dot"
                        data-level={done(i) ? "Done" : i.severity}
                      />
                      <span className="grow">{i.title}</span>
                      <span className="tag">{i.eq}</span>
                    </Link>
                  </div>
                );
              })}
            </details>
            <details className="panelList">
              <summary>
                <BadgeCheck />
                <span className="grow">Verified fixes</span>
                <b className="count">{fixes.length}</b>
                <ChevronDown className="chev" />
              </summary>
              {!fixes.length && <Empty text="No verified fixes yet." />}
              {fixes.slice(0, 6).map((m) => (
                <Link
                  key={m.id}
                  to={"/memory/" + m.id}
                  className="recent"
                  title={m.action}
                >
                  <span className="dot" data-level="Done" />
                  <span className="grow">{m.action}</span>
                  <span className="tag">{m.eq}</span>
                </Link>
              ))}
            </details>
          </div>
        )}
      </aside>
      <div className="workspace">
        <header>
          <button
            className="menu tool"
            aria-label="Open navigation"
            onClick={() => P("Navigation")}
          >
            <Menu />
          </button>
          <button
            aria-label="Search"
            className="searchBox"
            onClick={() => P("Search")}
          >
            <span className="searchIcon">
              <Search />
            </span>
            <span className="grow">Search equipment, incidents, fixes…</span>
            <kbd>Ctrl</kbd>
            <kbd>K</kbd>
          </button>
          <div className="headTools">
            <button
              aria-label="AI assistant"
              title="AI assistant"
              className="tool spark"
              onClick={() => P("AI assistant")}
            >
              <Sparkles />
            </button>
            <button
              className="tool"
              aria-label="Change theme"
              title="Change theme"
              onClick={() =>
                preference(
                  "theme",
                  document.documentElement.classList.contains("dark")
                    ? "light"
                    : "dark",
                )
              }
            >
              <Sun className="sun" />
              <Moon className="moon" />
            </button>
            <button
              className="tool"
              aria-label={
                "Notifications" + (count ? ", " + count + " unread" : "")
              }
              title="Notifications"
              onClick={() => P("Notifications")}
            >
              <Bell />
              {!user!.mute && count > 0 && <i className="ping" />}
            </button>
            <button
              className="avatar"
              aria-label="Profile"
              onClick={() => P("Profile")}
            >
              {user!.name[0]}
            </button>
          </div>
        </header>
        <motion.main
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <Outlet />
        </motion.main>
      </div>
      {panel && (
        <Modal
          title={panel}
          drawer={panel === "AI assistant"}
          close={() => P("")}
        >
          {panel === "AI assistant" ? (
            <Assistant />
          ) : panel === "Navigation" ? (
            <div
              className="mobileNav"
              onClick={(e) => {
                if ((e.target as Element).closest("a")) P("");
              }}
            >
              {menu}
            </div>
          ) : panel === "Notifications" ? (
            <Notices short />
          ) : panel === "Institution" ? (
            <div className="stack">
              <p>
                {live
                  ? "Your organisation"
                  : "Demo Institute · Only institution in this demo"}
              </p>
              <Go to="/laboratories">Explore laboratories</Go>
            </div>
          ) : panel === "Profile" ? (
            <div className="stack">
              <b>
                {user!.name} · {user!.role}
              </b>
              <Go to="/settings">Settings</Go>
              {!live && <Go to="/demo">Switch role</Go>}
              {!live && !demoBuild && (
                <a href="/sign-in?live">Return to live sign in</a>
              )}
              <B
                onClick={async () => {
                  if (await logout()) nav("/sign-in");
                }}
              >
                <LogOut /> Sign out
              </B>
            </div>
          ) : (
            <>
              <Find q={q} set={Q} hint="Search pages and records" />
              {!results.length && <Empty />}
              {results.map(([s, url]) => (
                <Link className="item" key={url} to={url} onClick={() => P("")}>
                  {s}
                </Link>
              ))}
            </>
          )}
        </Modal>
      )}
    </div>
  );
}
