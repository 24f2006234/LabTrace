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
const colors = ["#10b981", "#f59e0b", "#ef4444", "#3b82f6", "#94a3b8"];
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
              strokeWidth="4"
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
                    x="-3"
                    y="-5"
                    width="98"
                    height="95"
                    rx="10"
                    fill={sel ? color + "0c" : "transparent"}
                    stroke={sel ? color : "transparent"}
                    strokeWidth="2"
                    strokeDasharray="5 3"
                  />
                  <rect
                    x="34"
                    y="49"
                    width="25"
                    height="18"
                    rx="6"
                    fill="#c6d1df"
                    stroke="#96a6bc"
                  />
                  <path
                    d="M34 63q12 5 25 0"
                    stroke="#899ab2"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                  <rect
                    y="3"
                    x="3"
                    width="86"
                    height="51"
                    rx="6"
                    fill="var(--wall)"
                  />
                  <rect
                    x="3"
                    width="86"
                    height="51"
                    rx="6"
                    fill="var(--desk)"
                    stroke="var(--wall)"
                  />
                  <path
                    d="M46 28v6m-10 0h20"
                    stroke="#768ba6"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                  <rect
                    x="26"
                    y="6"
                    width="40"
                    height="24"
                    rx="3"
                    fill="#33465f"
                  />
                  <rect
                    x="28.5"
                    y="8.5"
                    width="35"
                    height="18"
                    rx="1"
                    fill={color}
                  />
                  <path d="M29 9h27L29 24Z" fill="white" opacity=".21" />
                  <rect
                    x="30"
                    y="38"
                    width="32"
                    height="8"
                    rx="2"
                    fill="#95a7bc"
                  />
                  <path
                    d="M33 41h26m-26 2h26"
                    stroke="white"
                    strokeDasharray="2 1"
                  />
                  <rect
                    x="67"
                    y="37"
                    width="5"
                    height="9"
                    rx="2.5"
                    fill="#8496ae"
                  />
                  <circle
                    cx="79"
                    cy="10"
                    r="6"
                    fill={color}
                    stroke="white"
                    strokeWidth="1.5"
                  />
                  <text
                    x="79"
                    y="13"
                    fill="white"
                    fontSize="9"
                    fontWeight="700"
                    textAnchor="middle"
                  >
                    {["✓", "!", "×", "+", "–"][k]}
                  </text>
                  <text
                    x="46"
                    y="83"
                    fill={sel ? color : "var(--ink)"}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="600"
                  >
                    {e.id}
                  </text>
                </g>
              );
            })}
            <g
              transform={"translate(30 " + (h - 79) + ")"}
              fill="var(--muted)"
              fontSize="11"
            >
              <rect
                width="124"
                height="49"
                fill="var(--desk)"
                stroke="var(--wall)"
                rx="6"
              />
              <rect x="42" y="5" width="40" height="21" rx="3" />
              <text x="35" y="41">
                Instructor
              </text>
              <rect
                x={w - 180}
                width="108"
                height="49"
                fill="var(--desk)"
                stroke="var(--wall)"
                rx="6"
              />
              <path
                d={"M" + (w - 160) + " 15h70"}
                stroke="currentColor"
                strokeDasharray="7 3"
                strokeWidth="6"
              />
              <text x={w - 162} y="41">
                Network rack
              </text>
              <text x={w / 2 - 30} y="52" textAnchor="middle">
                Entrance ↑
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
