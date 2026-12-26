import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import * as Dialog from "@radix-ui/react-dialog";
import { X, Search, ArrowRight } from "lucide-react";
import { Button } from "./button";
import { live } from "../../services/api";
import { useLab } from "../../stores/workspace";
import { toast } from "sonner";
export { Button as B };
export function Logo() {
  return (
    <Link className="logo" to="/">
      <img alt="" src="/mark.svg" width="440" height="392" />
      <img alt="LabTrace" src="/wordmark.svg" width="1498" height="285" />
    </Link>
  );
}
export function Go({
  to,
  children,
  primary = false,
}: {
  to: string;
  children: ReactNode;
  primary?: boolean;
}) {
  return (
    <Button asChild variant={primary ? "default" : "outline"}>
      <Link to={to}>{children}</Link>
    </Button>
  );
}
export function Modal({
  title,
  close,
  children,
  drawer = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  drawer?: boolean;
}) {
  return (
    <Dialog.Root open onOpenChange={(v) => !v && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content
          aria-describedby={undefined}
          className={"modal " + (drawer ? "drawer" : "")}
        >
          <div className="row spread">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close className="p-2" aria-label="Close">
              <X />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Head({
  title,
  sub,
  children,
}: {
  title: string;
  sub?: string;
  children?: ReactNode;
}) {
  return (
    <div className="row spread head">
      <div>
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
      <div className="row">{children}</div>
    </div>
  );
}
export function Priority({ level }: { level: string }) {
  if (level === "Critical")
    return (
      <svg viewBox="0 0 16 16" aria-hidden="true" className="prioIcon urgent">
        <rect x="1" y="1" width="14" height="14" rx="3.5" />
        <path d="M8 4.5v4.2M8 11.2v.3" />
      </svg>
    );
  const filled = level === "High" ? 3 : level === "Medium" ? 2 : 1;
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="prioIcon">
      {[0, 1, 2].map((n) => (
        <rect
          key={n}
          x={1.5 + n * 5}
          y={10 - n * 3.5}
          width="3"
          height={4.5 + n * 3.5}
          rx="1"
          data-on={n < filled}
        />
      ))}
    </svg>
  );
}
const severities = ["Critical", "High", "Medium", "Low"];
function tone(s: string) {
  if (/critical|fault|failed|escalated|offline|invalid|unavailable/i.test(s))
    return "red";
  if (/attention|high|awaiting|temporary|open|before/i.test(s)) return "amber";
  if (/resolved|verified|operational|successful|closed|active/i.test(s))
    return "green";
  if (/progress|maintenance|loading|medium/i.test(s)) return "blue";
  return "grey";
}
function StatusIcon({ t }: { t: string }) {
  if (t === "green")
    return (
      <svg viewBox="0 0 14 14" aria-hidden="true">
        <circle cx="7" cy="7" r="6" fill="currentColor" />
        <path
          d="M4.3 7.2 6.1 9l3.6-3.8"
          fill="none"
          stroke="var(--surface)"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  if (t === "red")
    return (
      <svg viewBox="0 0 14 14" aria-hidden="true">
        <circle cx="7" cy="7" r="6" fill="currentColor" />
        <path
          d="M7 3.9v3.6M7 9.8v.1"
          fill="none"
          stroke="var(--surface)"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    );
  if (t === "blue")
    return (
      <svg viewBox="0 0 14 14" aria-hidden="true">
        <circle
          cx="7"
          cy="7"
          r="5.6"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <path d="M7 3.4a3.6 3.6 0 0 1 0 7.2z" fill="currentColor" />
      </svg>
    );
  return (
    <svg viewBox="0 0 14 14" aria-hidden="true">
      <circle
        cx="7"
        cy="7"
        r="5.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeDasharray={t === "grey" ? "2.2 1.8" : undefined}
      />
    </svg>
  );
}
export function Pill({ s }: { s: string }) {
  const t = tone(s);
  return (
    <span className="pill" data-tone={severities.includes(s) ? "severity" : t}>
      {severities.includes(s) ? <Priority level={s} /> : <StatusIcon t={t} />}
      {s}
    </span>
  );
}
export function Select({
  value,
  set,
  options,
  all,
  label,
}: {
  value: string;
  set: (s: string) => void;
  options: readonly (string | { id: string; name: string })[];
  all?: string;
  label?: string;
}) {
  return (
    <select
      aria-label={label || all || value}
      value={value}
      onChange={(e) => set(e.target.value)}
    >
      {all && <option value="">{all}</option>}
      {options.map((o) =>
        typeof o === "string" ? (
          <option key={o}>{o}</option>
        ) : (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ),
      )}
    </select>
  );
}
export function Find({
  q,
  set,
  hint = "Search",
}: {
  q: string;
  set: (s: string) => void;
  hint?: string;
}) {
  return (
    <label className="find">
      <Search />
      <input
        type="search"
        placeholder={hint}
        aria-label={hint}
        value={q}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}
export function Tabs({
  items,
  value,
  set,
}: {
  items: string[];
  value: string;
  set: (s: string) => void;
}) {
  return (
    <div className="tabs">
      {items.map((x) => (
        <button
          type="button"
          key={x}
          aria-pressed={x === value}
          onClick={() => set(x)}
        >
          {x}
        </button>
      ))}
    </div>
  );
}
export function Stats({ items }: { items: Record<string, ReactNode> }) {
  return (
    <div className="stats">
      {Object.entries(items).map(([k, v]) => (
        <div className="card" key={k}>
          <small>{k}</small>
          <strong>{v}</strong>
        </div>
      ))}
    </div>
  );
}
export function Empty({ text = "No matching records" }: { text?: string }) {
  return <p className="empty">{text}</p>;
}
export const matches = (q: string, ...values: string[]) =>
  values.join(" ").toLowerCase().includes(q.trim().toLowerCase());
export const date = (s?: string) =>
  s
    ? new Date(s).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
export function csv(name: string, rows: (string | number)[][]) {
  const url = URL.createObjectURL(
    new Blob(
      [
        rows
          .map((r) =>
            r
              .map(
                (v) =>
                  '"' +
                  String(v)
                    .replace(/^[=+@-]/, "'$&")
                    .replaceAll('"', '""') +
                  '"',
              )
              .join(","),
          )
          .join("\n"),
      ],
      { type: "text/csv" },
    ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name + ".csv";
  a.click();
  URL.revokeObjectURL(url);
}
export function FileField({
  value,
  set,
}: {
  value?: string;
  set: (s: string) => void;
}) {
  return (
    <label>
      {live ? "Incident attachment" : "Local attachment"} · image or text log up
      to 500 KB
      <input
        type="file"
        accept="image/png,image/jpeg,.txt,.log"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          if (f.size > 500000 || !/[.](png|jpe?g|log|txt)$/i.test(f.name)) {
            toast.error("Choose a supported file under 500 KB");
            return;
          }
          const r = new FileReader();
          r.onload = () => set(f.name + "|" + r.result);
          r.readAsDataURL(f);
        }}
      />
      {value && <Attachment file={value} />}
    </label>
  );
}
export function Attachment({ file }: { file: string }) {
  const [name, url] = file.split("|");
  return (
    <a href={url} download={name}>
      {url.startsWith("data:image") && (
        <img className="max-h-36" src={url} alt={name} />
      )}
      {name}
    </a>
  );
}
export function IncidentRows({ ids }: { ids: string[] }) {
  const { incidents } = useLab();
  return (
    <>
      {!ids.length && <Empty />}
      {ids.map((key) => {
        const i = incidents.find((x) => x.id === key)!;
        return (
          <Link className="item" key={key} to={"/incidents/" + key}>
            <div className="grow">
              <b>{i.title}</b>
              <small>
                {i.eq} · {i.id} · {date(i.updated)}
              </small>
            </div>
            <Pill s={i.severity} />
            <Pill s={i.status} />
            <ArrowRight />
          </Link>
        );
      })}
    </>
  );
}
export function useFilters() {
  const [q, Q] = useState(""),
    [lab, L] = useState(""),
    [eq, E] = useState(""),
    [status, S] = useState(""),
    [category, C] = useState(""),
    [view, V] = useState("Grid"),
    [reverse, R] = useState(false);
  const { labs, equipment } = useLab();
  return {
    q,
    Q,
    lab,
    L,
    eq,
    E,
    status,
    S,
    category,
    C,
    view,
    V,
    reverse,
    search: <Find q={q} set={Q} />,
    labSelect: (
      <Select
        all="All laboratories"
        options={labs}
        value={lab}
        set={(x) => {
          L(x);
          E("");
        }}
      />
    ),
    eqSelect: (
      <Select
        all="All equipment"
        options={equipment
          .filter((e) => !lab || e.lab === lab)
          .map((e) => e.id)}
        value={eq}
        set={E}
      />
    ),
    sort: (
      <Button variant="outline" onClick={() => R(!reverse)}>
        {reverse ? "Oldest first" : "Newest first"}
      </Button>
    ),
  };
}
