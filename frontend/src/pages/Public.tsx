import { seed } from "../mocks/seed";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, GraduationCap, Wrench, Building2 } from "lucide-react";

import { toast } from "sonner";
import { live, demoBuild, message } from "../services/api";
import {
  useLab,
  api,
  session,
  hash,
  read,
  save,
  login,
} from "../stores/workspace";
import { upgrade } from "../mocks/scenarios";
import { roles, id } from "../domain/models";
import { Logo, B, Go } from "../components/ui";
export { Landing } from "./Landing";
export function Auth() {
  const { pathname, search } = useLocation(),
    nav = useNavigate(),
    { users, labs } = useLab();
  const [error, Err] = useState(""),
    [busy, setBusy] = useState(false);
  const next = new URLSearchParams(search).get("next") || "/dashboard";
  const target =
    next.startsWith("/") && !next.startsWith("//") && !/[\\\r\n\t]/.test(next)
      ? next
      : "/dashboard";
  function enter(uid: string) {
    if (!live) session(uid);
    nav(target, { replace: true });
  }
  const title =
    (
      {
        "/demo": "Choose a demo role",
        "/register": "Create account",
        "/forgot-password": "Forgot password",
        "/reset-password": "Reset password",
      } as Record<string, string>
    )[pathname] || "Sign in";
  return (
    <main className="auth access">
      <Logo />
      <section className="card stack">
        <h1>{title}</h1>
        <p>
          {pathname === "/demo"
            ? "Explore a workspace with sample data. No account needed."
            : live
              ? "LabTrace server · Sign in with your assigned account."
              : "Local demo only · Use fictional details and a test password."}
        </p>
        {pathname === "/demo" ? (
          <div className="roleOptions">
            {roles.map((r, j) => {
              const Icon = [GraduationCap, Wrench, Building2][j];
              return (
                <button
                  className="roleOption"
                  data-role={r}
                  key={r}
                  onClick={() => {
                    if (live) {
                      const demo = upgrade(read("records", seed()));
                      const picked = demo.users.find(
                        (u) => u.role === r && u.active,
                      );
                      if (!picked)
                        return Err("No active account for this role");
                      if (!save("user", picked.id)) return;
                      sessionStorage.setItem("lt:demo", "1");
                      location.assign(target);
                      return;
                    }
                    const u = users.find((u) => u.role === r && u.active);
                    if (u) enter(u.id);
                    else Err("No active account for this role");
                  }}
                >
                  <span className="roleIcon">
                    <Icon />
                  </span>
                  <span>
                    <b>{r}</b>
                    <small>
                      {
                        [
                          "Report issues and troubleshoot",
                          "Manage repairs and verify memories",
                          "Manage labs, people and analytics",
                        ][j]
                      }
                    </small>
                  </span>
                  <ArrowRight />
                </button>
              );
            })}
          </div>
        ) : live && pathname !== "/sign-in" ? (
          <p role="status">
            {pathname === "/register"
              ? "An administrator can create your account."
              : "Password recovery is unavailable. Contact your administrator."}
          </p>
        ) : (
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget),
                email = String(f.get("email")).trim().toLowerCase(),
                password = String(f.get("password")),
                u = users.find((x) => x.email === email);
              if (live) {
                setBusy(true);
                Err("");
                try {
                  await login(email, password);
                  enter("");
                } catch (e) {
                  Err(message(e));
                } finally {
                  setBusy(false);
                }
                return;
              }
              if (pathname === "/register") {
                if (u) return Err("Email already registered");
                const key = id("U");
                await api.users.save({
                  id: key,
                  name: String(f.get("name")).trim(),
                  email,
                  role: "Student",
                  active: true,
                  lab: labs.find((l) => !l.archived)!.id,
                  passwordHash: await hash(password),
                });
                enter(key);
              } else if (pathname === "/forgot-password") {
                if (!u) return Err("Unknown demo email");
                save("reset", u.id);
                nav("/reset-password");
              } else if (pathname === "/reset-password") {
                const a = users.find((x) => x.id === read("reset", ""));
                if (!a) return Err("Start from Forgot password first");
                await api.users.save({
                  ...a,
                  passwordHash: await hash(password),
                });
                save("reset", "");
                toast.success("Demo password changed");
                nav("/sign-in");
              } else {
                const a = await api.auth.login(email, password);
                if (a) enter(a.id);
                else Err("Invalid email, password or disabled account");
              }
            }}
          >
            {pathname === "/register" && (
              <label>
                Name
                <input name="name" pattern=".*\\S.*" required />
              </label>
            )}
            {pathname !== "/reset-password" && (
              <label>
                {live ? "Username" : "Email"}
                <input type={live ? "text" : "email"} name="email" required />
              </label>
            )}
            {pathname !== "/forgot-password" && (
              <label>
                Password
                <input
                  name="password"
                  type="password"
                  minLength={live ? 1 : 6}
                  required
                />
              </label>
            )}
            <B disabled={busy}>
              {busy
                ? "Signing in…"
                : pathname === "/forgot-password"
                  ? "Continue to local reset"
                  : title}
            </B>
          </form>
        )}
        {!live && !demoBuild && (
          <a href="/sign-in?live">Return to live sign in</a>
        )}
        {error && <p role="alert">{error}</p>}
        {pathname === "/sign-in" ? (
          <>
            <Link to="/forgot-password">Forgot password?</Link>
            <Link to="/register">
              {live ? "Request student access" : "Register as a student"}
            </Link>
          </>
        ) : pathname === "/demo" ? (
          <>
            {!demoBuild && (
              <Go primary to="/comparison?providers=live">
                Try Gemini + Geniffy <ArrowRight />
              </Go>
            )}
            <p className="accessFooter">
              Already have an account?{" "}
              <Link to={"/sign-in" + search}>Sign in</Link>
            </p>
          </>
        ) : (
          <Link to={"/sign-in" + search}>Sign in</Link>
        )}
        {pathname !== "/demo" && (
          <Go to={"/demo" + search}>Choose a demo role</Go>
        )}
      </section>
    </main>
  );
}
