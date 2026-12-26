import { seed } from "../mocks/seed";
import { useState, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Minus,
  Plus,
  Maximize,
  RotateCcw,
  Scan,
  ChevronDown,
  ArrowRight,
  Monitor,
  BrainCircuit,
  LayoutGrid,
  TriangleAlert,
  MapPin,
  PanelLeft,
  ChevronRight,
} from "lucide-react";
import { live } from "../services/api";
let sample: ReturnType<typeof seed> | undefined;
function useFloor(preview: boolean) {
  const db = useLab();
  return preview && live ? (sample ??= seed()) : db;
}
import { useLab } from "../stores/workspace";
import {
  statuses,
  done,
  type Equipment,
  type Laboratory,
} from "../domain/models";
import {
  Go,
  Pill,
  Select,
  Find,
  matches,
  Modal,
  Empty,
  IncidentRows,
} from "./ui";
const colors = ["#16a34a", "#d97706", "#dc2626", "#2563eb", "#94a3b8"],
  short = ["Operational", "Attention", "Fault", "Maintenance", "Offline"];
export function Info({
  e,
  preview = false,
}: {
  e: Equipment;
  preview?: boolean;
}) {
  const { incidents, memories } = useFloor(preview),
    rows = incidents.filter((i) => i.eq === e.id),
    active = rows.find((i) => !done(i)),
    m = memories.filter((x) => x.eq === e.id && !x.invalid);
  return (
    <div className="stack info">
      <div className="row">
        <div className="square">
          <Monitor />
        </div>
        <div>
          <h3>{e.id}</h3>
          <small>{e.name}</small>
        </div>
      </div>
      <Pill s={e.status} />
      {!preview && <p>{e.spec}</p>}
      {active && (
        <div className="issue">
          <b>
            <TriangleAlert /> Active incident
          </b>
          <p>{active.title}</p>
          <Link to={live && preview ? "/demo" : "/incidents/" + active.id}>
            {active.id} <ArrowRight />
          </Link>
        </div>
      )}
      <div className="recall">
        <b>
          <BrainCircuit /> Memory intelligence
        </b>
        <p>
          {m.find((x) => x.outcome === "Successful")?.action ||
            "No confirmed fixes yet"}
        </p>
        <small>
          {m.length}{" "}
          {live && !preview
            ? "shared outcomes"
            : "stored experiences · Simulated"}
        </small>
      </div>
      {!preview && (
        <>
          <h3>Recent incidents</h3>
          <IncidentRows ids={rows.slice(0, 3).map((i) => i.id)} />
          {m.map((x) => (
            <Link key={x.id} to={"/memory/" + x.id}>
              {x.action} · {x.outcome}
            </Link>
          ))}
        </>
      )}
      <Go primary to={live && preview ? "/demo" : "/equipment/" + e.id}>
        View equipment <ArrowRight />
      </Go>
      {!e.archived && <Go to={"/incidents/new?eq=" + e.id}>Report issue</Go>}
    </div>
  );
}
export function Preview() {
  const { labs } = useFloor(true),
    [lab, L] = useState(""),
    l =
      labs.find((x) => x.id === lab && !x.archived) ||
      labs.find((x) => !x.archived)!;
  return (
    <section className="preview" id="preview">
      <div className="previewTop row">
        <PanelLeft />
        <span className="separator" />
        <LayoutGrid /> Laboratories <ChevronRight />
        <label>
          {l.name}
          <ChevronDown />
          <select
            aria-label="Preview laboratory"
            value={l.id}
            onChange={(e) => L(e.target.value)}
          >
            {labs
              .filter((x) => !x.archived)
              .map((x) => (
                <option value={x.id} key={x.id}>
                  {x.name}
                </option>
              ))}
          </select>
        </label>
        <span className="grow" />
        <span className="live">
          <i /> Interactive preview
        </span>
      </div>
      <Floor key={l.id} lab={l} preview />
    </section>
  );
}
export function Floor({
  lab,
  preview = false,
}: {
  lab: Laboratory;
  preview?: boolean;
}) {
  const { equipment, labs } = useFloor(preview),
    nav = useNavigate(),
    rows = equipment.filter((e) => e.lab === lab.id && !e.archived),
    [selected, S] = useState(preview ? rows[6] || rows[0] : undefined),
    [zoom, Z] = useState(1),
    [q, Q] = useState(""),
    [filter, F] = useState(""),
    [full, A] = useState(false);
  const box = useRef<HTMLDivElement>(null),
    drag = useRef<number[]>([]),
    cols = lab.cols,
    w = cols * 116 + 74,
    h = Math.ceil(rows.length / cols) * 108 + 140;
  function fit() {
    Z(1);
    box.current?.scrollTo(0, 0);
  }
  const filtered = rows.filter(
    (e) => (!filter || filter === e.status) && matches(q, e.name, e.id),
  );
  const body = (
    <div className={preview ? "floorPreview" : "stack"}>
      <div className="plan">
        <div className="row spread">
          <h3>{preview ? "Lab floor plan" : lab.name}</h3>
          <div className="row tools">
            {!preview && (
              <button
                title="Reset view"
                onClick={() => {
                  fit();
                  Q("");
                  F("");
                }}
              >
                <RotateCcw />
              </button>
            )}
            <button
              title="Zoom out"
              onClick={() => Z(Math.max(0.5, zoom - 0.25))}
            >
              <Minus />
            </button>
            <small>{Math.round(zoom * 100)}%</small>
            <button title="Zoom in" onClick={() => Z(Math.min(3, zoom + 0.25))}>
              <Plus />
            </button>
            <button title="Fit to screen" onClick={fit}>
              <Scan />
            </button>
            <button title="Full screen" onClick={() => A(!full)}>
              <Maximize />
            </button>
          </div>
        </div>
        {!preview && (
          <div className="row">
            <MapPin />
            {lab.location}
            <Select
              label="Laboratory"
              options={labs.filter((l) => !l.archived)}
              value={lab.id}
              set={(s) => nav("/laboratories/" + s)}
            />
            <Find q={q} set={Q} hint="Find equipment" />
            <span>
              {filtered.length} / {rows.length} devices
            </span>
          </div>
        )}
        <div className="legend row">
          {statuses.map((s, k) => (
            <button
              aria-pressed={filter === s}
              key={s}
              onClick={() => F(filter === s ? "" : s)}
            >
              <i style={{ background: colors[k] }} />
              {s} <b>{rows.filter((e) => e.status === s).length}</b>
            </button>
          ))}
        </div>
        {!filtered.length && <Empty />}
        <div
          className="map"
          ref={box}
          onPointerDown={(e) => {
            const a = e.currentTarget;
            if (e.pointerType === "mouse")
              drag.current = [
                e.clientX + a.scrollLeft,
                e.clientY + a.scrollTop,
              ];
          }}
          onPointerMove={(e) => {
            if (e.buttons === 1 && drag.current.length) {
              e.currentTarget.scrollLeft = drag.current[0] - e.clientX;
              e.currentTarget.scrollTop = drag.current[1] - e.clientY;
            }
          }}
          onPointerUp={() => (drag.current = [])}
        >
          <svg
            viewBox={"0 0 " + w + " " + h}
            style={{ width: zoom * 100 + "%", minWidth: w * 0.77 * zoom }}
            aria-label="Laboratory floor plan"
          >
            <rect
              x="8"
              y="9"
              width={w - 16}
              height={h - 18}
              rx="12"
              fill="var(--surface)"
              stroke="var(--wall)"
              strokeWidth="2"
            />
            {rows.map((e, i) => {
              const k = statuses.indexOf(e.status),
                color = colors[k],
                sel = selected?.id === e.id,
                visible = filtered.includes(e);
              return (
                <g
                  key={e.id}
                  transform={
                    "translate(" +
                    (24 + (i % cols) * 116 + (i % cols >= cols / 2 ? 26 : 0)) +
                    " " +
                    (28 + Math.floor(i / cols) * 108) +
                    ")"
                  }
                  className="desk"
                  opacity={visible ? 1 : 0.13}
                  tabIndex={visible ? 0 : -1}
                  role="button"
                  aria-label={e.id + " " + e.status}
                  onKeyDown={(a) => {
                    if (visible && ["Enter", " "].includes(a.key)) {
                      a.preventDefault();
                      S(e);
                    }
                  }}
                  onClick={() => visible && S(e)}
                >
                  <title>
                    {e.id} · {e.name} · {e.status}
                  </title>
                  <rect
                    className="deskTile"
                    x="0"
                    y="0"
                    width="92"
                    height="80"
                    rx="9"
                    fill={sel ? color + "10" : "var(--surface)"}
                    stroke={sel ? color : "var(--wall)"}
                    strokeWidth={sel ? 2 : 1}
                  />
                  <g
                    transform="translate(12 13)"
                    fill="none"
                    stroke="var(--muted)"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <rect x="0" y="0" width="18" height="12" rx="2" />
                    <path d="M6 16h6M9 12v4" />
                  </g>
                  <circle cx="78" cy="19" r="4" fill={color} />
                  <text
                    x="12"
                    y="54"
                    fill="var(--ink)"
                    fontSize="13"
                    fontWeight="600"
                  >
                    {e.id}
                  </text>
                  <text
                    x="12"
                    y="69"
                    fill="var(--muted)"
                    fontSize="9.5"
                    fontFamily="Inter Variable, sans-serif"
                  >
                    {short[k]}
                  </text>
                </g>
              );
            })}
            <g
              transform={"translate(30 " + (h - 79) + ")"}
              fill="var(--muted)"
              fontSize="11"
              fontFamily="Inter Variable, sans-serif"
            >
              <rect
                width="124"
                height="49"
                fill="var(--surface)"
                stroke="var(--wall)"
                rx="9"
              />
              <rect
                x="50"
                y="9"
                width="24"
                height="15"
                rx="2"
                fill="none"
                stroke="var(--muted)"
                strokeWidth="1.5"
              />
              <text x="62" y="39" textAnchor="middle">
                Instructor
              </text>
              <rect
                x={w - 180}
                width="108"
                height="49"
                fill="var(--surface)"
                stroke="var(--wall)"
                rx="9"
              />
              <path
                d={
                  "M" +
                  (w - 156) +
                  " 11h60M" +
                  (w - 156) +
                  " 17h60M" +
                  (w - 156) +
                  " 23h60"
                }
                stroke="var(--muted)"
                strokeWidth="1.5"
                strokeLinecap="round"
                opacity=".7"
              />
              <text x={w - 126} y="39" textAnchor="middle">
                Network rack
              </text>
              <text x={w / 2 - 30} y="52" textAnchor="middle">
                Entrance
              </text>
              <path
                d={"M" + (w / 2 - 70) + " 70h80"}
                stroke="var(--surface)"
                strokeWidth="6"
              />
            </g>
          </svg>
        </div>
      </div>
      {preview && selected && (
        <div className="peek">
          <h3>Equipment details</h3>
          <Info e={selected} preview />
        </div>
      )}
      {!preview && selected && (
        <Modal title="Equipment details" drawer close={() => S(undefined)}>
          <Info e={selected} />
        </Modal>
      )}
    </div>
  );
  return full ? (
    <Modal title="Floor plan" close={() => A(false)}>
      <div className="full">{body}</div>
    </Modal>
  ) : (
    body
  );
}
