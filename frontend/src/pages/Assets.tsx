import { useEffect, useRef, useState } from "react";
import { useLocation, useParams, Link } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import QrScanner from "qr-scanner";
import {
  useReactTable,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  flexRender,
  type ColumnDef,
} from "@tanstack/react-table";
import { Building2, MapPin, Plus, Download, ScanLine } from "lucide-react";
import { toast } from "sonner";
import { live, request } from "../services/api";
import { saveAsset, saveLab, health } from "../services/workspace";
import { useLab, api, change, mutate } from "../stores/workspace";
import {
  statuses,
  devices,
  id,
  done,
  type Equipment,
  type Laboratory,
} from "../domain/models";
import {
  Head,
  B,
  Go,
  Modal,
  Select,
  Tabs,
  Stats,
  Empty,
  Pill,
  IncidentRows,
  date,
  matches,
  csv,
  useFilters,
} from "../components/ui";
import { Missing } from "../layouts/Shell";
import { Floor, Info } from "../components/Floor";
import { SoftwareSetup } from "../components/SoftwareSetup";
function Edit({
  item,
  close,
}: {
  item: Equipment | Laboratory;
  close: () => void;
}) {
  const { labs, users, equipment, db } = useLab(),
    device = "spec" in item;
  return (
    <Modal title={device ? "Equipment" : "Laboratory"} close={close}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const obj = Object.fromEntries(new FormData(e.currentTarget)),
            name = String(obj.name).trim();
          if (!name) return toast.error("Enter a name");
          if (device) {
            const key = String(obj.id).trim().toUpperCase();
            if (!item.id && equipment.some((x) => x.id === key))
              return toast.error("ID already in use");
            const values = { ...item, ...obj, id: item.id || key, name };
            if (live) {
              if (!(await mutate(() => saveAsset(db, values)))) return;
            } else await api.equipment.save(values);
          } else {
            const values = {
              ...item,
              ...obj,
              name,
              cols: Number(obj.cols),
              id: item.id || id("LAB"),
            };
            if (live) {
              if (!(await mutate(() => saveLab(db, values)))) return;
            } else await api.labs.save(values);
          }
          close();
        }}
      >
        <label>
          Name
          <input name="name" defaultValue={item.name} required />
        </label>
        {device ? (
          <>
            <label>
              Equipment ID
              <input
                name="id"
                maxLength={24}
                required
                pattern="[a-zA-Z0-9\-]+"
                readOnly={!!item.id}
                defaultValue={item.id}
              />
            </label>
            <label>
              Category
              <select name="category" defaultValue={item.category}>
                {Array.from(new Set([...devices, item.category]))
                  .filter(Boolean)
                  .map((x) => (
                    <option key={x}>{x}</option>
                  ))}
              </select>
            </label>
            <label>
              Laboratory
              <select name="lab" defaultValue={item.lab}>
                {labs
                  .filter((l) => !l.archived)
                  .map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
              </select>
            </label>
            {item.asset && <p>{item.spec}</p>}
            <label>
              Specifications
              <textarea
                name="spec"
                maxLength={live ? 500 : undefined}
                defaultValue={
                  item.asset
                    ? (item.asset.specifications.Description ?? "")
                    : item.spec
                }
                required={!item.asset}
              />
            </label>
            {live && !item.id && (
              <>
                <label>
                  Manufacturer
                  <input name="manufacturer" required />
                </label>
                <label>
                  Model
                  <input name="model" required />
                </label>
                <label>
                  Operating system
                  <input name="os" required />
                </label>
              </>
            )}

            <label>
              Status
              <select name="status" defaultValue={item.status}>
                {(live ? statuses.slice(0, 4) : statuses).map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          </>
        ) : (
          <>
            <label>
              Location
              <input name="location" defaultValue={item.location} required />
            </label>
            <label>
              Supervisor
              <select name="supervisor" defaultValue={item.supervisor}>
                {users
                  .filter((u) => u.active && u.role !== "Student")
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Workstations per row
              <input
                type="number"
                name="cols"
                min="3"
                max="10"
                defaultValue={item.cols}
                required
              />
            </label>
          </>
        )}
        <B>Save changes</B>
        {item.id && (
          <B
            type="button"
            variant="destructive"
            onClick={async () => {
              if (
                !device &&
                equipment.some((x) => x.lab === item.id && !x.archived)
              )
                return toast.error("Move or archive assigned equipment first");
              if (!device && labs.filter((l) => !l.archived).length === 1)
                return toast.error("Keep one active laboratory");
              if (confirm("Archive " + item.name + "?")) {
                if (live) {
                  if (
                    !(await mutate(() =>
                      device
                        ? saveAsset(db, { ...item, archived: true })
                        : saveLab(db, { ...item, archived: true }),
                    ))
                  )
                    return;
                } else if (device)
                  api.equipment.save({ ...item, archived: true });
                else api.labs.save({ ...item, archived: true });
                close();
              }
            }}
          >
            Archive
          </B>
        )}
      </form>
    </Modal>
  );
}
export default function Assets() {
  const { pathname } = useLocation(),
    { id: key } = useParams(),
    { labs, equipment, admin } = useLab(),
    [edit, E] = useState<Laboratory | Equipment>(),
    f = useFilters(),
    [sort, S] = useState("Name");
  const lab = labs.find((x) => x.id === key && !x.archived),
    eq = equipment.find((x) => x.id === key || (!!key && x.asset?.id === key)),
    isLab = pathname.startsWith("/laboratories");
  const rows = labs
    .filter((l) => !l.archived && matches(f.q, l.name, l.location))
    .map((l) => {
      const devices = equipment.filter((x) => !x.archived && x.lab === l.id),
        counts = statuses.map(
          (s) => devices.filter((e) => e.status === s).length,
        );
      return {
        l,
        counts,
        total: devices.length,
        status:
          counts[2] || counts[1] || counts[4]
            ? "Attention needed"
            : counts[3]
              ? "Under maintenance"
              : "Operational",
      };
    })
    .filter((r) => !f.status || r.status === f.status)
    .sort((a, b) =>
      sort === "Name" ? a.l.name.localeCompare(b.l.name) : b.total - a.total,
    );
  if (pathname === "/scan") return <Scan />;
  if (key && !(isLab ? lab : eq)) return <Missing />;
  return (
    <>
      {edit && <Edit item={edit} close={() => E(undefined)} />}
      <Head
        title={
          lab?.name || eq?.id || (isLab ? "Laboratories" : "Equipment registry")
        }
        sub={lab?.location || eq?.name}
      >
        {admin && !eq?.archived && (
          <B
            onClick={() =>
              E(
                lab ||
                  eq ||
                  (isLab
                    ? {
                        id: "",
                        name: "",
                        location: "",
                        cols: 5,
                        supervisor: "",
                      }
                    : {
                        id: "",
                        name: "",
                        spec: "",
                        status: statuses[0],
                        category: devices[0],
                        lab: "",
                      }),
              )
            }
          >
            <Plus />
            {key ? "Edit" : isLab ? "Create laboratory" : "Add equipment"}
          </B>
        )}
        {lab && <Go to={"/equipment?lab=" + key}>Manage equipment</Go>}
      </Head>
      {isLab ? (
        lab ? (
          <div className="card">
            <Floor lab={lab} />
          </div>
        ) : (
          <>
            <div className="row">
              {f.search}
              <Select
                value={f.status}
                set={f.S}
                all="All statuses"
                options={[statuses[0], statuses[1], statuses[3]]}
              />
              <Select
                value={sort}
                set={S}
                options={["Name", "Equipment count"]}
              />
              <Tabs items={["Grid", "List"]} value={f.view} set={f.V} />
            </div>
            <div className={f.view === "Grid" ? "grid3" : "stack"}>
              {!rows.length && <Empty />}
              {rows.map(({ l, status, total, counts: c }) => (
                <Link
                  className="card stack"
                  key={l.id}
                  to={"/laboratories/" + l.id}
                >
                  <Building2 />
                  <h3>{l.name}</h3>
                  <p>
                    <MapPin /> {l.location}
                  </p>
                  <Pill s={status} />
                  <div>
                    {total} devices · {c[0]} available · {c[2]} faulty · {c[3]}{" "}
                    maintenance
                  </div>
                </Link>
              ))}
            </div>
          </>
        )
      ) : eq ? (
        <Detail e={eq} />
      ) : (
        <Registry />
      )}
    </>
  );
}
function Registry() {
  const { equipment, labs, incidents, maintenance } = useLab(),
    f = useFilters(),
    [pick, P] = useState<Equipment>();
  useEffect(() => {
    f.L(new URLSearchParams(location.search).get("lab") || "");
  }, []);
  const rows = equipment
    .filter(
      (e) =>
        !e.archived &&
        matches(f.q, e.name, e.id) &&
        (!f.category || e.category === f.category) &&
        (!f.lab || e.lab === f.lab) &&
        (!f.status || e.status === f.status),
    )
    .map((e) => ({
      ...e,
      location: labs.find((l) => l.id === e.lab)?.name,
      issues: incidents.filter((i) => i.eq === e.id && !done(i)).length,
      last:
        maintenance
          .filter(
            (m) =>
              m.eq === e.id && ["Completed", "Verified"].includes(m.status),
          )
          .map((m) => m.date)
          .sort()
          .pop() || "",
    }));
  const fields = {
    id: "ID",
    name: "Name",
    category: "Category",
    location: "Laboratory",
    status: "Status",
    issues: "Active incidents",
    last: "Last service",
  };
  const columns: ColumnDef<(typeof rows)[number]>[] = Object.entries(
    fields,
  ).map(([accessorKey, header]) => ({
    accessorKey,
    header,
    cell: ({ row, getValue }) =>
      accessorKey === "id" ? (
        <Link to={"/equipment/" + row.original.id}>{row.original.id}</Link>
      ) : accessorKey === "status" ? (
        <Pill s={row.original.status} />
      ) : accessorKey === "last" ? (
        date(row.original.last)
      ) : (
        String(getValue())
      ),
  }));
  const t = useReactTable({
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    autoResetPageIndex: false,
  });
  const page = t.getState().pagination.pageIndex;
  useEffect(() => {
    if (page >= t.getPageCount() && page) t.setPageIndex(0);
  }, [page, rows.length]);
  return (
    <>
      <div className="row">
        {f.search}
        {f.labSelect}
        <Select
          value={f.category}
          set={f.C}
          options={
            live ? [...new Set(equipment.map((e) => e.category))] : devices
          }
          all="All categories"
        />
        <Select
          value={f.status}
          set={f.S}
          options={live ? statuses.slice(0, 4) : statuses}
          all="All statuses"
        />
        <B
          variant="outline"
          onClick={() =>
            csv("equipment", [
              Object.values(fields),
              ...rows.map((r) => [
                r.id,
                r.name,
                r.category,
                r.location || "",
                r.status,
                r.issues,
                r.last,
              ]),
            ])
          }
        >
          <Download /> CSV
        </B>
      </div>
      <details>
        <summary>Columns</summary>
        <div className="row">
          {t.getAllColumns().map((c) => (
            <label className="row" key={c.id}>
              <input
                type="checkbox"
                checked={c.getIsVisible()}
                onChange={c.getToggleVisibilityHandler()}
              />
              {String(c.columnDef.header)}
            </label>
          ))}
        </div>
      </details>
      <div className="scroll card">
        <table>
          <thead>
            <tr>
              {t.getHeaderGroups()[0].headers.map((h) => (
                <th key={h.id}>
                  <button onClick={h.column.getToggleSortingHandler()}>
                    {String(h.column.columnDef.header)}{" "}
                    {h.column.getIsSorted() === "desc"
                      ? "↓"
                      : h.column.getIsSorted()
                        ? "↑"
                        : "↕"}
                  </button>
                </th>
              ))}
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {t.getRowModel().rows.map((r) => (
              <tr key={r.id}>
                {r.getVisibleCells().map((c) => (
                  <td key={c.id}>
                    {flexRender(c.column.columnDef.cell, c.getContext())}
                  </td>
                ))}
                <td>
                  <B size="sm" variant="outline" onClick={() => P(r.original)}>
                    Details
                  </B>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <Empty />}
      </div>
      <div className="row">
        <B disabled={!t.getCanPreviousPage()} onClick={() => t.previousPage()}>
          Previous
        </B>
        {page + 1} / {t.getPageCount() || 1}
        <B disabled={!t.getCanNextPage()} onClick={() => t.nextPage()}>
          Next
        </B>
      </div>
      {pick && (
        <Modal title="Equipment details" drawer close={() => P(undefined)}>
          <Info e={pick} />
        </Modal>
      )}
    </>
  );
}
function Detail({ e }: { e: Equipment }) {
  const [tab, T] = useState("Overview"),
    { labs, staff, incidents, maintenance, memories } = useLab(),
    url = location.origin + "/equipment/" + (e.asset?.id ?? e.id);
  const tabs = [
      "Overview",
      "Specifications",
      "Incident history",
      "Maintenance history",
      "Stored memories",
      "QR identification",
    ],
    rows = incidents.filter((i) => i.eq === e.id),
    jobs = maintenance.filter((j) => j.eq === e.id),
    ms = memories.filter((m) => m.eq === e.id);
  return (
    <>
      <Tabs items={tabs} value={tab} set={T} />
      <section className="card stack">
        {
          [
            <>
              <Pill s={e.archived ? "Archived" : e.status} />
              <p>
                {e.category} · {labs.find((l) => l.id === e.lab)?.name}
              </p>
              <Stats
                items={{
                  Incidents: rows.length,
                  Memories: ms.length,
                  Inspections: jobs.length,
                }}
              />
              {staff && !e.archived && (
                <label>
                  Update status
                  <Select
                    value={e.status}
                    options={live ? statuses.slice(0, 4) : statuses}
                    set={(s) =>
                      live
                        ? mutate(() =>
                            request(
                              "/equipment/" + e.asset!.id + "/status",
                              "PATCH",
                              { status: health(s) },
                            ),
                          )
                        : change((d) => {
                            d.equipment.find((x) => x.id === e.id)!.status = s;
                          })
                    }
                  />
                </label>
              )}
              {!e.archived && (
                <>
                  {live && (
                    <Go to={"/memory?eq=" + encodeURIComponent(e.id)}>
                      Geniffy memory
                    </Go>
                  )}
                  <Go primary to={"/incidents/new?eq=" + e.id}>
                    Report issue
                  </Go>
                </>
              )}
            </>,
            <>
              <p>{e.name} · {e.spec}</p>
              {live && e.asset && (
                <SoftwareSetup key={e.asset.id} assetId={e.asset.id} canEdit={!!staff && !e.archived} />
              )}
            </>,
            <IncidentRows ids={rows.map((i) => i.id)} />,
            jobs.length ? (
              jobs.map((j) => (
                <p key={j.id}>
                  {date(j.date)} · {j.status} · {j.note}
                </p>
              ))
            ) : (
              <Empty />
            ),
            ms.length ? (
              ms.map((m) => (
                <Link key={m.id} to={"/memory/" + m.id}>
                  {m.action} · {m.outcome}
                </Link>
              ))
            ) : (
              <Empty />
            ),
            <div className="label stack">
              <QRCodeSVG id="qr" value={url} marginSize={4} size={224} />
              <b>
                {e.id} · {e.name}
              </b>
              <div className="row">
                <B
                  onClick={() => {
                    const a = document.createElement("a");
                    a.href =
                      "data:image/svg+xml;charset=utf-8," +
                      encodeURIComponent(
                        new XMLSerializer().serializeToString(
                          document.querySelector("#qr")!,
                        ),
                      );
                    a.download = e.id + ".svg";
                    a.click();
                  }}
                >
                  Download QR
                </B>
                <B onClick={() => print()}>Print label</B>
                <B
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(url);
                      toast.success("Copied");
                    } catch {
                      prompt("Copy URL", url);
                    }
                  }}
                >
                  Copy URL
                </B>
              </div>
            </div>,
          ][tabs.indexOf(tab)]
        }
      </section>
    </>
  );
}
function Scan() {
  const { equipment } = useLab(),
    [manual, M] = useState(""),
    [result, R] = useState(""),
    [error, E] = useState(""),
    [camera, C] = useState(false),
    video = useRef<HTMLVideoElement>(null);
  const checking = useRef(false);
  async function check(s: string) {
    if (checking.current) return;
    const value = s.trim(),
      key = (
        value.includes("/")
          ? value.startsWith(location.origin + "/equipment/")
            ? value.slice((location.origin + "/equipment/").length)
            : ""
          : value
      ).toUpperCase();
    const match = equipment.find(
      (e) =>
        !e.archived &&
        (e.id.toUpperCase() === key || e.asset?.id.toUpperCase() === key),
    );
    if (key && match) {
      if (live) {
        checking.current = true;
        try {
          await request("/equipment/" + match.asset!.id);
        } catch (e) {
          E(e instanceof Error ? e.message : "Device lookup failed");
          return;
        } finally {
          checking.current = false;
        }
      }
      R(match.id);
      C(false);
      E("");
    } else E("Invalid QR or unknown equipment ID. Try again.");
  }
  useEffect(() => {
    if (!camera) return;
    const scanner = new QrScanner(video.current!, (x) => check(x.data), {
      highlightScanRegion: true,
    });
    scanner.start().catch(() => {
      E("Camera unavailable. Allow permission or use manual entry.");
      C(false);
    });
    return () => scanner.destroy();
  }, [camera]);
  return (
    <>
      <Head title="Scan QR" sub="Identify a device by its LabTrace label." />
      <div className="card stack max-w-xl">
        {result ? (
          <>
            <h2>Identified · {result}</h2>
            <Go primary to={"/equipment/" + result}>
              Open equipment
            </Go>
            <B variant="outline" onClick={() => R("")}>
              Scan again
            </B>
          </>
        ) : (
          <>
            <div className="scanner">
              <video
                className={camera ? "" : "hidden"}
                ref={video}
                muted
                playsInline
              />
              {!camera && <ScanLine />}
            </div>
            <B onClick={() => C(!camera)}>
              {camera ? "Stop camera" : "Allow camera and scan"}
            </B>
            <label>
              Upload QR image
              <input
                type="file"
                accept="image/*"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file)
                    try {
                      check(await QrScanner.scanImage(file));
                    } catch {
                      E("Unable to read QR image");
                    }
                }}
              />
            </label>
            <form
              className="row"
              onSubmit={async (e) => {
                e.preventDefault();
                check(manual);
              }}
            >
              <input
                required
                aria-label="Equipment ID"
                placeholder="PC-07"
                value={manual}
                onChange={(e) => M(e.target.value)}
              />
              <B>Find device</B>
            </form>
            {error && <p role="alert">{error}</p>}
          </>
        )}
      </div>
    </>
  );
}
