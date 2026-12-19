import { createRoot } from "react-dom/client";
import { lazy, Suspense, useEffect, Component, type ReactNode } from "react";
import {
  BrowserRouter,
  Route,
  Routes,
  useLocation,
  Navigate,
} from "react-router-dom";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { Toaster } from "sonner";
import { live } from "./services/api";
import { refresh, useLab, useStore } from "./stores/workspace";
import { Shell, Missing, allowed } from "./layouts/Shell";
import "@fontsource-variable/inter";
import "@fontsource/jetbrains-mono";
import "./styles/global.css";
const Landing = lazy(() =>
    import("./pages/Public").then((m) => ({ default: m.Landing })),
  ),
  Auth = lazy(() =>
    import("./pages/Public").then((m) => ({ default: m.Auth })),
  ),
  Assets = lazy(() => import("./pages/Assets")),
  Cases = lazy(() => import("./pages/Cases")),
  Memory = lazy(() => import("./pages/Memory")),
  Analyzer = lazy(() => import("./features/ai/Analyzer")),
  Intelligence = lazy(() => import("./features/ai/Intelligence")),
  Operations = lazy(() => import("./pages/Operations")),
  Impact = lazy(() => import("./pages/Impact")),
  Admin = lazy(() => import("./pages/Admin")),
  Comparison = lazy(() => import("./pages/Comparison"));
const client = new QueryClient();
const authRoutes = [
  "sign-in",
  "demo",
  "register",
  "forgot-password",
  "reset-password",
];
class Boundary extends Component<{ children: ReactNode }> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? (
      <div className="auth">
        <h1>Unable to load this view</h1>
        <button onClick={() => location.reload()}>Retry</button>
        <a href="/">Home</a>
      </div>
    ) : (
      this.props.children
    );
  }
}
function App() {
  const { user, theme, landingTheme, online, loadError } = useLab(),
    { pathname: p, search } = useLocation();
  const activeTheme =
    p === "/" || authRoutes.includes(p.slice(1)) ? landingTheme : theme;
  const { isLoading, isError, refetch } = useQuery({
    queryKey: ["workspace"],
    queryFn: async () => {
      await refresh();
      return true;
    },
    enabled:
      live &&
      p !== "/" &&
      p !== "/comparison" &&
      !authRoutes.includes(p.slice(1)),
    refetchInterval: 60000,
    retry: false,
    networkMode: "always",
  });
  useEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)"),
      apply = () =>
        document.documentElement.classList.toggle(
          "dark",
          activeTheme === "dark" || (activeTheme === "system" && mq.matches),
        ),
      network = () => useStore.setState({ online: navigator.onLine });
    apply();
    mq.addEventListener("change", apply);
    window.addEventListener("online", network);
    window.addEventListener("offline", network);
    return () => {
      mq.removeEventListener("change", apply);
      window.removeEventListener("online", network);
      window.removeEventListener("offline", network);
    };
  }, [activeTheme]);
  useEffect(() => {
    if (!location.hash) window.scrollTo(0, 0);
  }, [p]);
  const skeleton = (
    <div className="skeleton" role="status">
      Loading LabTrace…
    </div>
  );
  if (isLoading) return skeleton;
  if (
    (isError || loadError) &&
    p !== "/demo" &&
    p !== "/" &&
    p !== "/comparison"
  )
    return (
      <main className="auth">
        <p role="alert">{loadError}</p>
        <button onClick={() => refetch()}>Retry loading records</button>
        <a href="/demo">Open isolated demo</a>
      </main>
    );
  const groups = [
    [Assets, "laboratories", "equipment", "scan"],
    [Cases, "incidents"],
    [Memory, "troubleshooting", "memory", "knowledge"],
    [Analyzer, "analyzer"],
    [Intelligence, "root-cause", "collective"],
    [Operations, "dashboard", "maintenance"],
    [Impact, "impact"],
    [Admin, "analytics", "settings", "users", "notifications"],
  ] as const;
  return (
    <Boundary key={p}>
      <Toaster richColors />
      {!online && (
        <p role="status" className="offline">
          {live
            ? "Offline · Server actions unavailable"
            : "Offline · Local records available, memory retrieval paused"}
        </p>
      )}
      <Suspense fallback={skeleton}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/comparison" element={<Comparison />} />
          {authRoutes.map((x) => (
            <Route key={x} path={x} element={<Auth />} />
          ))}
          <Route
            element={
              user ? (
                <Shell key={user.id} />
              ) : (
                <Navigate
                  replace
                  to={"/sign-in?next=" + encodeURIComponent(p + search)}
                />
              )
            }
          >
            {groups.map(([Page, ...names]) =>
              names.map((n) => (
                <Route
                  key={n}
                  path={
                    n +
                    ([
                      "laboratories",
                      "equipment",
                      "incidents",
                      "memory",
                      "troubleshooting",
                    ].includes(n)
                      ? "/:id?"
                      : "")
                  }
                  element={
                    user && allowed(n, user.role) ? (
                      <Page />
                    ) : (
                      <Missing denied />
                    )
                  }
                />
              )),
            )}
            <Route path="unauthorized" element={<Missing denied />} />
          </Route>
          <Route path="*" element={<Missing />} />
        </Routes>
      </Suspense>
    </Boundary>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </MotionConfig>
  </QueryClientProvider>,
);
