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
  University,
} from "lucide-react";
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
  const menu = (
    <>
      {!mini && <Logo />}
      <button
        className="item"
        title="Institution"
        onClick={() => P("Institution")}
      >
        <University />
        {!mini && (
          <>
            {live ? "LabTrace" : "Demo Institute"} <ChevronDown />
          </>
        )}
      </button>
      {["Workspace", "Intelligence", "Manage"].map((s, i) => (
        <details key={s} open>
          <summary>{mini ? "···" : s}</summary>
          {items
            .filter(
              ([n]) =>
                ([
                  "memory",
                  "impact",
                  "knowledge",
                  "analytics",
                  "root-cause",
                  "collective",
                  "analyzer",
                ].includes(n)
                  ? 1
                  : ["users", "settings"].includes(n)
                    ? 2
                    : 0) === i,
            )
            .map(([n, t, I]) => (
              <NavLink title={t} key={n} to={"/" + n}>
                <I />
                {!mini && t}
              </NavLink>
            ))}
        </details>
      ))}
      <button className="item mt-auto" onClick={() => P("Profile")}>
        <span className="avatar">{user!.name[0]}</span>
        {!mini && user!.name}
      </button>
    </>
  );
  useEffect(() => {
    P("");
  }, [pathname]);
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
  return (
    <div className={"shell " + (mini ? "mini" : "")}>
      <aside>{menu}</aside>
      <div className="workspace">
        <header className="row">
          <button
            className="desktop"
            aria-label="Toggle sidebar"
            onClick={() => {
              save("mini", !mini);
              M(!mini);
            }}
          >
            <PanelLeft />
          </button>
          <button
            className="menu"
            aria-label="Open navigation"
            onClick={() => {
              M(false);
              P("Navigation");
            }}
          >
            <Menu />
          </button>
          <div className="crumb grow">
            <Link to={"/" + pathname.split("/")[1]}>
              {links.find((x) => pathname.split("/")[1] === x[0])?.[1] ||
                "Notifications"}
            </Link>
            {pathname.split("/")[2] && " / " + pathname.split("/")[2]}
          </div>
          <button
            aria-label="AI assistant"
            title="AI assistant"
            className="accent"
            onClick={() => P("AI assistant")}
          >
            <BrainCircuit />
          </button>
          <button
            aria-label="Search"
            className="row"
            onClick={() => P("Search")}
          >
            <Search />
            <small className="desktop">Search · Ctrl K</small>
          </button>
          <button
            aria-label="Change theme"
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
            className="row"
            aria-label="Notifications"
            onClick={() => P("Notifications")}
          >
            <Bell />
            {!user!.mute && count > 0 && <sup>{count}</sup>}
          </button>
          <button
            className="avatar"
            aria-label="Profile"
            onClick={() => P("Profile")}
          >
            {user!.name[0]}
          </button>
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
