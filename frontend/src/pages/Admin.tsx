import { useState, lazy } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { live } from "../services/api";
import { saveUser } from "../services/workspace";
import {
  useLab,
  preference,
  reset,
  api,
  logout,
  mutate,
} from "../stores/workspace";
import { roles, id, type User } from "../domain/models";
import {
  Head,
  B,
  Go,
  Select,
  Tabs,
  Empty,
  Pill,
  Modal,
  matches,
  useFilters,
} from "../components/ui";
import { Notices } from "../layouts/Shell";
const Analytics = lazy(() => import("./Analytics"));
function UserForm({
  u,
  close,
  manage = false,
}: {
  u: User;
  close: () => void;
  manage?: boolean;
}) {
  const { users, uid, labs, db } = useLab();
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const obj = Object.fromEntries(new FormData(e.currentTarget)),
          email = String(obj.email).trim().toLowerCase(),
          name = String(obj.name).trim();
        if (!name || users.some((x) => x.id !== u.id && x.email === email))
          return toast.error("Enter a name and unique email");
        const active = obj.active ? obj.active === "Active" : u.active;
        if (
          (active !== u.active || (obj.role && u.role !== obj.role)) &&
          u.id &&
          !confirm("Confirm account changes?")
        )
          return;
        if (live) {
          const values = {
            ...u,
            name,
            email,
            role: (obj.role || u.role) as User["role"],
            lab: String(obj.lab || u.lab),
            active,
          };
          if (
            !(await mutate(() =>
              saveUser(
                db,
                values,
                manage,
                obj.password ? String(obj.password) : undefined,
              ),
            ))
          )
            return;
        } else
          await api.users.save({
            ...u,
            ...obj,
            id: u.id || id("U"),
            email,
            name,
            active,
          });
        close();
      }}
    >
      <label>
        Full name
        <input name="name" defaultValue={u.name} required />
      </label>
      <label>
        {live ? "Username" : "Email"}
        <input
          name="email"
          type={live ? "text" : "email"}
          defaultValue={u.email}
          required
        />
      </label>
      {live && manage && !u.id && (
        <label>
          Initial password
          <input
            type="password"
            name="password"
            autoComplete="new-password"
            minLength={8}
            required
          />
        </label>
      )}
      {manage && (
        <>
          <label>
            Role
            <select name="role" disabled={uid === u.id} defaultValue={u.role}>
              {roles.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Account status
            <select
              disabled={uid === u.id}
              name="active"
              defaultValue={u.active ? "Active" : "Disabled"}
            >
              <option>Active</option>
              <option>Disabled</option>
            </select>
          </label>
          <label>
            Laboratory
            <select name="lab" defaultValue={u.lab}>
              {labs
                .filter((l) => !l.archived)
                .map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
            </select>
          </label>
        </>
      )}
      <B>Save profile</B>
    </form>
  );
}
function Users() {
  const { users, labs } = useLab(),
    f = useFilters(),
    [u, U] = useState<User>();
  const rows = users.filter(
    (x) =>
      matches(f.q, x.name, x.email) &&
      (!f.category || x.role === f.category) &&
      (!f.status || x.active === (f.status === "Active")),
  );
  return (
    <>
      <Head
        title="Users"
        sub={live ? "Organisation accounts" : "Local demo accounts"}
      >
        <B
          onClick={() =>
            U({
              name: "",
              email: "",
              id: "",
              active: true,
              role: "Student",
              lab: labs[0]?.id || "",
            })
          }
        >
          {live ? "Add user" : "Add demo user"}
        </B>
      </Head>
      <div className="row">
        {f.search}
        <Select all="All roles" options={roles} value={f.category} set={f.C} />
        <Select
          all="All accounts"
          options={["Active", "Disabled"]}
          value={f.status}
          set={f.S}
        />
      </div>
      <div className="card">
        {!rows.length && <Empty />}
        {rows.map((x) => (
          <button className="item" key={x.id} onClick={() => U(x)}>
            <div className="grow">
              <b>{x.name}</b>
              <small>{x.email}</small>
            </div>
            {x.role}
            <Pill s={x.active ? "Active" : "Disabled"} />
            Edit
          </button>
        ))}
      </div>
      {u && (
        <Modal
          title={live ? "User account" : "Demo account"}
          close={() => U(undefined)}
        >
          <UserForm u={u} manage close={() => U(undefined)} />
        </Modal>
      )}
    </>
  );
}
export default function Admin() {
  const { pathname } = useLocation(),
    nav = useNavigate(),
    { user, theme, memory, db } = useLab(),
    [tab, T] = useState("Profile"),
    tabs = [
      "Profile",
      "Account",
      "Appearance",
      "Notifications",
      "Privacy",
      "Memory preferences",
      "About LabTrace",
    ];
  if (pathname === "/users") return <Users />;
  if (pathname === "/analytics") return <Analytics />;
  if (pathname === "/notifications")
    return (
      <>
        <Head title="Notifications" />
        <section className="card">
          <Notices />
        </section>
      </>
    );
  const u = user!;
  return (
    <>
      <Head title="Settings" />
      <Tabs items={tabs} value={tab} set={T} />
      <div className="card stack max-w-2xl">
        <h3>{tab}</h3>
        {
          [
            <UserForm u={u} close={() => T("Profile")} />,
            <>
              <p>
                {u.email} · {u.role}
              </p>
              <Go to="/forgot-password">
                {live ? "Password recovery" : "Change demo password"}
              </Go>
              <B
                onClick={async () => {
                  if (await logout()) nav("/sign-in");
                }}
              >
                Sign out
              </B>
            </>,
            <Tabs
              items={["light", "dark", "system"]}
              value={theme}
              set={(s) => preference("theme", s)}
            />,
            <label className="row">
              <input
                type="checkbox"
                checked={!u.mute}
                onChange={() =>
                  live
                    ? mutate(() => saveUser(db, { ...u, mute: !u.mute }))
                    : api.users.save({ ...u, mute: !u.mute })
                }
              />{" "}
              Show unread count
            </label>,
            <>
              <p>
                Shared memories omit your profile from the equipment summary.
                Source incidents retain reporter details. Keep sensitive data
                out of reports.
              </p>
              <label className="row">
                <input
                  type="checkbox"
                  checked={!!u.private}
                  onChange={() =>
                    live
                      ? mutate(() =>
                          saveUser(db, { ...u, private: !u.private }),
                        )
                      : api.users.save({ ...u, private: !u.private })
                  }
                />{" "}
                {live
                  ? "Default to private outcome saving"
                  : "Keep new memories personal"}
              </label>
            </>,
            <>
              <label className="row">
                <input
                  type="checkbox"
                  checked={memory}
                  onChange={() => preference("memory", !memory)}
                />{" "}
                {live
                  ? "Recall Geniffy evidence in new sessions"
                  : "Simulate Geniffy retrieval and saving"}
              </label>
              <Go to="/comparison">Open comparison</Go>
            </>,
            <>
              <p>LabTrace · Studio1 Buildathon 2026 · PS-06 Open Innovation</p>
              {live ? (
                <p>
                  LabTrace server · Records stored in the organisation database.
                </p>
              ) : (
                <>
                  <p>
                    Every failure teaches the next user. This demo stores
                    records in this browser. Role protection is simulated.
                  </p>
                  <B
                    variant="destructive"
                    onClick={() => {
                      if (
                        confirm(
                          "Erase all local demo changes and restore sample records?",
                        )
                      ) {
                        reset();
                        nav("/demo");
                      }
                    }}
                  >
                    Reset demo data
                  </B>
                </>
              )}
            </>,
          ][tabs.indexOf(tab)]
        }
      </div>
    </>
  );
}
