import { seed } from "../mocks/seed";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  GraduationCap,
  Wrench,
  Building2,
  MailCheck,
  UserPlus,
} from "lucide-react";

import { toast } from "sonner";
import { baseUrl, live, demoBuild, message, request } from "../services/api";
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
import type { Role } from "../services/contracts";
import { roleMap } from "../services/workspace";
import { Logo, B, Go } from "../components/ui";
export { Landing } from "./Landing";
const accountRoles = Object.keys(roleMap) as Role[];
export function Auth() {
  const { pathname, search } = useLocation(),
    nav = useNavigate(),
    { users, labs } = useLab();
  const [error, Err] = useState(""),
    [busy, setBusy] = useState(false);
  const [access, setAccess] = useState(false),
    [signup, setSignup] = useState<"off" | "approval" | "open" | "">(""),
    [requested, setRequested] = useState(false);
  useEffect(() => {
    if (!live || !["/sign-in", "/register"].includes(pathname)) return;
    request<{ cloudflare: boolean; signup?: "off" | "approval" | "open" }>(
      "/auth/options",
    )
      .then((options) => {
        setAccess(options.cloudflare);
        setSignup(options.signup ?? "off");
      })
      .catch(() => {
        setAccess(false);
        setSignup("off");
      });
  }, [pathname]);
  const liveSignup =
    live &&
    pathname === "/register" &&
    (signup === "approval" || signup === "open");
  const params = new URLSearchParams(search);
  const role =
    live && pathname === "/sign-in"
      ? accountRoles.find((key) => key === params.get("role"))
      : undefined;
  const next = params.get("next") || "/dashboard";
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
        "/demo": demoBuild ? "Choose a demo role" : "Choose your role",
        "/register": "Create account",
        "/forgot-password": "Forgot password",
        "/reset-password": "Reset password",
      } as Record<string, string>
    )[pathname] || "Sign in";
  return (
    <main className="auth access">
      <Logo />
      <section className="card stack">
        <h1>{role ? roleMap[role] + " sign in" : title}</h1>
        <p>
          {pathname === "/demo"
            ? demoBuild
              ? "Explore a workspace with sample data. No account needed."
              : "Try a role with sample data or sign in with your assigned account."
            : liveSignup
              ? signup === "open"
                ? "Create a student account on the LabTrace server."
                : "Request a student account. An administrator approves new accounts before first sign-in."
              : live
                ? "LabTrace server · Sign in with your assigned account."
                : "Local demo only · Use fictional details and a test password."}
        </p>
        {pathname === "/demo" ? (
          <div className="roleOptions">
            {roles.map((r, j) => {
              const Icon = [GraduationCap, Wrench, Building2][j];
              const key = accountRoles.find((key) => roleMap[key] === r)!;
              const signIn = new URLSearchParams({
                live: "1",
                role: key,
                next: target,
              });
              return (
                <div className="roleChoice" key={r} data-role={r}>
                  <button
                    className="roleOption"
                    aria-label={"Try demo as " + r}
                    onClick={() => {
                      if (live) {
                        const demo = upgrade(read("records", seed()));
                        const picked = demo.users.find(
                          (u) => u.role === r && u.active,
                        );
                        if (!picked)
                          return Err("No active account for this role");
                        sessionStorage.setItem("lt:demoUser", picked.id);
                        sessionStorage.setItem("lt:demo", "1");
                        const destination = new URL(target, location.origin);
                        destination.searchParams.delete("live");
                        location.assign(destination.href);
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
                    <span className="tryDemo">
                      Try demo <ArrowRight size={15} />
                    </span>
                  </button>
                  {!demoBuild && (
                    <a
                      className="roleLogin"
                      href={"/sign-in?" + signIn}
                      aria-label={"Sign in as " + r}
                    >
                      Sign in
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        ) : requested ? (
          <div className="signupDone" role="status">
            <MailCheck aria-hidden="true" />
            <b>Request sent</b>
            <p>
              Your student account is saved and waiting for approval. You can
              sign in once an administrator activates it.
            </p>
            <Go primary to="/sign-in">
              Back to sign in
            </Go>
          </div>
        ) : live && pathname !== "/sign-in" && !liveSignup ? (
          <p role="status">
            {pathname === "/register"
              ? signup === ""
                ? "Checking sign-up availability…"
                : "Sign-up is closed. An administrator can create your account."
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
              if (live && liveSignup) {
                if (password !== String(f.get("confirm")))
                  return Err("Passwords don't match");
                setBusy(true);
                Err("");
                try {
                  const result = await request<{ status: string }>(
                    "/auth/register",
                    "POST",
                    {
                      name: String(f.get("name")).trim(),
                      username: email,
                      password,
                    },
                  );
                  if (result.status === "active") {
                    await login(email, password);
                    enter("");
                  } else setRequested(true);
                } catch (e) {
                  Err(message(e));
                } finally {
                  setBusy(false);
                }
                return;
              }
              if (live) {
                setBusy(true);
                Err("");
                try {
                  await login(email, password, role);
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
                <input
                  name="name"
                  autoComplete="name"
                  pattern={liveSignup ? ".*\\S.*\\S.*" : ".*\\S.*"}
                  maxLength={120}
                  required
                />
              </label>
            )}
            {pathname !== "/reset-password" && (
              <label>
                {live ? "Username" : "Email"}
                <input
                  type={live ? "text" : "email"}
                  name="email"
                  autoComplete="username"
                  required
                  {...(liveSignup && {
                    pattern: "[A-Za-z0-9][A-Za-z0-9._\\-]{2,39}",
                    title: "3–40 letters, numbers, dots, dashes or underscores",
                  })}
                />
                {liveSignup && (
                  <small>
                    3–40 letters, numbers, dots, dashes or underscores.
                  </small>
                )}
              </label>
            )}
            {pathname !== "/forgot-password" && (
              <label>
                Password
                <input
                  name="password"
                  type="password"
                  autoComplete={
                    pathname === "/sign-in"
                      ? "current-password"
                      : "new-password"
                  }
                  minLength={liveSignup ? 10 : live ? 1 : 6}
                  required
                />
                {liveSignup && <small>At least 10 characters.</small>}
              </label>
            )}
            {liveSignup && (
              <label>
                Confirm password
                <input
                  name="confirm"
                  type="password"
                  autoComplete="new-password"
                  minLength={10}
                  required
                />
              </label>
            )}
            <B disabled={busy}>
              {busy
                ? liveSignup
                  ? "Sending request…"
                  : "Signing in…"
                : liveSignup
                  ? signup === "open"
                    ? "Create account"
                    : "Request account"
                  : pathname === "/forgot-password"
                    ? "Continue to local reset"
                    : title}
            </B>
          </form>
        )}
        {live && pathname === "/sign-in" && access && (
          <a
            className="roleOption"
            href={baseUrl + "/auth/cloudflare" + (role ? "?role=" + role : "")}
          >
            Continue with Cloudflare Access <ArrowRight />
          </a>
        )}
        {!live && !demoBuild && pathname !== "/demo" && (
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
            {(() => {
              const content = (
                <>
                  <span className="roleIcon">
                    <UserPlus />
                  </span>
                  <span className="grow">
                    <b>New to LabTrace?</b>
                    <small>Create a student account for your lab</small>
                  </span>
                  <span className="tryDemo">
                    Create account <ArrowRight size={15} />
                  </span>
                </>
              );
              return demoBuild ? (
                <Link className="signupCta" to="/register">
                  {content}
                </Link>
              ) : (
                <a className="signupCta" href="/register?live">
                  {content}
                </a>
              );
            })()}
            {!demoBuild && (
              <Go primary to="/comparison?providers=live">
                Try Gemini + Geniffy <ArrowRight />
              </Go>
            )}
            <p className="accessFooter">
              Already have an account?{" "}
              {demoBuild ? (
                <Link to={"/sign-in" + search}>Sign in</Link>
              ) : (
                <a href={"/sign-in?live&next=" + encodeURIComponent(target)}>
                  Sign in without choosing a role
                </a>
              )}
            </p>
          </>
        ) : requested ? null : (
          <Link to={"/sign-in" + search}>Sign in</Link>
        )}
        {pathname !== "/demo" && (
          <Go to={"/demo?next=" + encodeURIComponent(target)}>
            {role ? "Choose another role" : "Choose a demo role"}
          </Go>
        )}
      </section>
    </main>
  );
}
