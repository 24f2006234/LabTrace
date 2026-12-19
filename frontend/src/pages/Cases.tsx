import { live, request, message } from "../services/api";
import { reportBody } from "../services/workspace";
import { mutate, refresh } from "../stores/workspace";
import { Intake } from "../features/ai/Intake";
import { InputEvidence } from "../features/ai/shared";
import { useState } from "react";
import { Link, useParams, useLocation } from "react-router-dom";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { motion } from "motion/react";
import {
  useLab,
  read,
  save,
  change,
  createIncident,
  statusChange,
  activity,
  record,
} from "../stores/workspace";
import {
  categories,
  severities,
  stages,
  type Database,
  type Incident,
  done,
} from "../domain/models";
import {
  Head,
  B,
  Go,
  Select,
  Tabs,
  Empty,
  Pill,
  IncidentRows,
  date,
  matches,
  useFilters,
  FileField,
  Attachment,
} from "../components/ui";
import { Missing } from "../layouts/Shell";
const schema = z.object({
  lab: z.string().min(1),
  eq: z.string().min(1),
  title: z.string().trim().min(4),
  symptom: z.string().trim().min(8),
  category: z.string().min(1),
  severity: z.string().min(1),
  start: z
    .string()
    .refine(
      (x) => new Date(x).getTime() <= Date.now(),
      "Enter a start time in the past",
    ),
  file: z.string().optional(),
  inputs: z
    .object({
      text: z.string().optional(),
      transcript: z.string().optional(),
      language: z.string().optional(),
      image: z.string().optional(),
      scenario: z.string().optional(),
      log: z.string().optional(),
    })
    .optional(),
  specialization: z.string().optional(),
  hypotheses: z.string().optional(),
});
type Form = z.infer<typeof schema>;
function Report() {
  const proposal = useLocation().state?.proposal as Partial<Form> | undefined;
  const { equipment, labs, uid, db } = useLab(),
    [step, S] = useState(proposal ? 1 : 0),
    [success, Y] = useState(""),
    initial = equipment.find(
      (e) =>
        e.id === new URLSearchParams(location.search).get("eq") && !e.archived,
    );
  const draft = live ? {} : read<Partial<Form>>("draft:" + uid, {});
  const {
    register,
    handleSubmit,
    watch,
    getValues,
    trigger,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: initial
      ? { ...proposal, eq: initial.id, lab: initial.lab }
      : draft,
  });
  const data = watch(),
    choices = equipment.filter((e) => !e.archived && e.lab === data.lab),
    labels = ["Equipment", "Problem details", "Attachments", "Review"];
  if (success)
    return (
      <section className="card stack">
        <h2>Incident submitted · {success}</h2>
        <Go primary to={"/incidents/" + success}>
          View incident
        </Go>
        <Go to={"/troubleshooting/" + success}>Start troubleshooting</Go>
      </section>
    );
  async function next() {
    if (!choices.some((x) => x.id === data.eq)) {
      toast.error("Select equipment in this laboratory");
      S(0);
      return;
    }
    if (await trigger(step === 0 ? ["lab", "eq"] : undefined)) S(step + 1);
  }
  return (
    <>
      <Head
        title="Report a problem"
        sub={"Step " + (step + 1) + " of 4 · " + labels[step]}
      />
      <form
        className={"card stack " + (step === 1 ? "max-w-5xl" : "max-w-2xl")}
        onSubmit={(e) => {
          if (step < 3) {
            e.preventDefault();
            next();
            return;
          }
          handleSubmit(async (values) => {
            if (live) {
              try {
                const row = await request<{ id: string }>(
                  "/incidents",
                  "POST",
                  reportBody(db, values),
                );
                await refresh();
                Y(row.id);
              } catch (e) {
                toast.error(message(e));
              }
              return;
            }
            await new Promise((r) => setTimeout(r, 300));
            const key = createIncident(values, uid);
            save("draft:" + uid, null);
            Y(key);
          })(e);
        }}
      >
        <progress value={step + 1} max={4} />
        {step === 0 ? (
          <>
            <label>
              Laboratory
              <select
                {...register("lab", { onChange: () => setValue("eq", "") })}
              >
                <option value="">Select laboratory</option>
                {labs
                  .filter((l) => !l.archived)
                  .map((l) => (
                    <option value={l.id} key={l.id}>
                      {l.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Equipment
              <select {...register("eq")}>
                <option value="">Select equipment</option>
                {choices.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.id} · {e.name}
                  </option>
                ))}
              </select>
            </label>
          </>
        ) : step === 1 ? (
          <>
            <Intake
              eq={data.eq}
              inputs={data.inputs || {}}
              set={(patch) =>
                setValue("inputs", { ...getValues("inputs"), ...patch })
              }
              apply={(a) => {
                for (const k of [
                  "title",
                  "symptom",
                  "category",
                  "severity",
                  "specialization",
                  "hypotheses",
                ] as const)
                  setValue(k, a[k], { shouldValidate: true });
                toast.success("Suggestions applied. Review before submitting.");
              }}
            />
            <label>
              Incident title
              <input
                maxLength={live ? 500 : undefined}
                {...register("title")}
              />
            </label>
            <label>
              Symptom description
              <textarea
                maxLength={live ? 500 : undefined}
                {...register("symptom")}
              />
            </label>
            <label>
              Category
              <select {...register("category")}>
                {categories.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Severity
              <select {...register("severity")}>
                {severities.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Suggested specialization
              <input {...register("specialization")} />
            </label>
            <label>
              Possible causes (unconfirmed)
              <input {...register("hypotheses")} />
            </label>
            <label>
              When did it start?
              <input type="datetime-local" {...register("start")} />
            </label>
          </>
        ) : step === 2 ? (
          <FileField value={data.file} set={(s) => setValue("file", s)} />
        ) : (
          <>
            {Object.entries(data)
              .filter(([k]) => !["file", "inputs"].includes(k))
              .map(([k, v]) => (
                <p key={k}>
                  <b>{k.toUpperCase()}</b> · {String(v ?? "")}
                </p>
              ))}
            <InputEvidence i={{ inputs: data.inputs, file: data.file }} />
          </>
        )}
        {Object.entries(errors).map(([k, v]) => (
          <p key={k} role="alert">
            {k} · {v.message}
          </p>
        ))}
        <div className="row">
          <B
            type="button"
            variant="outline"
            disabled={!step || isSubmitting}
            onClick={() => S(step - 1)}
          >
            Back
          </B>
          {!live && (
            <B
              type="button"
              variant="ghost"
              onClick={() => {
                if (save("draft:" + uid, getValues()))
                  toast.success("Draft saved locally");
              }}
            >
              Save draft
            </B>
          )}
          <B disabled={isSubmitting}>
            {step < 3
              ? "Continue"
              : isSubmitting
                ? "Submitting…"
                : "Submit incident"}
          </B>
        </div>
      </form>
    </>
  );
}
export function Timeline({ i }: { i: Incident }) {
  const { users } = useLab();
  return (
    <div className="stack">
      <h3>Activity timeline</h3>
      {i.events.map((x, j) => (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="event"
          key={x.date + j}
        >
          <b>{x.text}</b>
          <small>
            {users.find((u) => u.id === x.user)?.name || "Workflow"} ·{" "}
            {new Date(x.date).toLocaleString()}
          </small>
          {x.file && <Attachment file={x.file} />}
        </motion.div>
      ))}
    </div>
  );
}
function Details({ i }: { i: Incident }) {
  const { users, staff, uid, memories } = useLab(),
    [note, N] = useState("");
  const patch = (body: unknown) =>
    mutate(() => request("/incidents/" + i.id, "PATCH", body));
  const status = (s: string) =>
    mutate(() =>
      s === "Resolved" || s === "Escalated"
        ? request(
            "/incidents/" +
              i.id +
              (s === "Resolved" ? "/resolve" : "/escalate"),
            "POST",
          )
        : request("/incidents/" + i.id, "PATCH", {
            status: s.toLowerCase().replaceAll(" ", "_"),
          }),
    );
  function update(fn: (d: Database, x: Incident) => void) {
    change((d) =>
      fn(
        d,
        d.incidents.find((j) => i.id === j.id)!,
      ),
    );
  }
  const techs = users.filter((u) => u.active && u.role === "Technician"),
    name = (key: string) =>
      users.find((u) => u.id === key)?.name || "Unassigned";
  return (
    <>
      <Head title={i.title} sub={i.id + " · " + date(i.date)}>
        {!done(i) && (
          <Go primary to={"/troubleshooting/" + i.id}>
            Troubleshoot
          </Go>
        )}
        {(staff || i.reporter === uid) && (
          <Go to={"/impact?incident=" + encodeURIComponent(i.id)}>
            Replay incident
          </Go>
        )}
        <Go to={"/equipment/" + i.eq}>{i.eq}</Go>
      </Head>
      <div className="duo">
        <div className="stack">
          <section className="card stack">
            <div className="row">
              <Pill s={i.status} />
              <Pill s={i.severity} />
              {i.category}
            </div>
            <p>{i.symptom}</p>
            <small>Started {new Date(i.start).toLocaleString()}</small>
            <p>
              Reported by {name(i.reporter)} · Technician {name(i.tech)}
            </p>
            <InputEvidence i={i} />
            {staff && (!live || !done(i)) && (
              <>
                {live && (
                  <label>
                    Severity
                    <Select
                      value={i.severity}
                      options={severities}
                      set={(s) => patch({ severity: s.toLowerCase() })}
                    />
                  </label>
                )}
                <label>
                  Assign technician
                  <Select
                    all="Unassigned"
                    options={techs}
                    value={i.tech}
                    set={(t) =>
                      live
                        ? patch({ technician_id: t || null })
                        : update((d, x) => {
                            x.tech = t;
                            activity(d, x, "Assignment · " + name(t));
                          })
                    }
                  />
                </label>
                <label>
                  Update status
                  <Select
                    value={i.status}
                    options={live ? stages.slice(0, -1) : stages}
                    set={(s) =>
                      live ? status(s) : update((d, x) => statusChange(d, x, s))
                    }
                  />
                </label>
              </>
            )}
            <div className="row">
              {!done(i) && i.status !== "Escalated" && (
                <B
                  variant="destructive"
                  onClick={() =>
                    live
                      ? status("Escalated")
                      : update((d, x) => statusChange(d, x, "Escalated"))
                  }
                >
                  Escalate
                </B>
              )}
              {(staff || (!live && i.reporter === uid)) &&
                i.status === "Awaiting verification" && (
                  <B
                    onClick={() =>
                      live
                        ? status("Resolved")
                        : update((d, x) => statusChange(d, x, "Resolved"))
                    }
                  >
                    Confirm resolution
                  </B>
                )}
            </div>
            <label>
              Comment or repair note
              <textarea
                maxLength={live ? 500 : undefined}
                value={note}
                onChange={(e) => N(e.target.value)}
              />
            </label>
            <div className="row">
              <B
                disabled={!note.trim()}
                onClick={async () => {
                  if (live) {
                    if (await patch({ comment: note })) N("");
                    return;
                  }
                  update((d, x) => activity(d, x, note));
                  N("");
                }}
              >
                Add comment
              </B>
              {live && staff && !done(i) && (
                <Go to={"/troubleshooting/" + i.id}>Record verified repair</Go>
              )}
              {!live && staff && !done(i) && (
                <B
                  variant="outline"
                  disabled={!note.trim()}
                  onClick={() => {
                    update((d, x) =>
                      record(d, x, {
                        action: note,
                        note: "Technician repair",
                        outcome: "Successful",
                      }),
                    );
                    N("");
                  }}
                >
                  Record solution
                </B>
              )}
            </div>
          </section>
          <section className="card stack">
            <h3>Attempted solutions</h3>
            {!i.steps.length && <Empty />}
            {i.steps.map((s, k) => (
              <p key={k}>
                {s.action} · {s.outcome} · {s.note}
              </p>
            ))}
            <h3>Retrieved memories</h3>
            {live ? (
              <Go to={"/troubleshooting/" + i.id}>View session evidence</Go>
            ) : (
              !i.retrieved.length && <Empty />
            )}
            {memories
              .filter((m) => i.retrieved.includes(m.id))
              .map((m) => (
                <Link key={m.id} to={"/memory/" + m.id}>
                  {m.id} · {m.action}
                </Link>
              ))}
          </section>
        </div>
        <section className="card">
          <Timeline i={i} />
        </section>
      </div>
    </>
  );
}
export default function Cases() {
  const { id: key } = useParams(),
    { incidents, equipment } = useLab(),
    f = useFilters(),
    i = incidents.find((i) => i.id === key);
  if (key === "new") return <Report />;
  if (key) return i ? <Details i={i} /> : <Missing />;
  const rows = incidents
    .filter(
      (i) =>
        matches(f.q, i.title, i.id, i.eq, i.symptom) &&
        (!f.status || i.status === f.status) &&
        (!f.category || i.severity === f.category) &&
        (!f.eq || i.eq === f.eq) &&
        (!f.lab || equipment.find((x) => x.id === i.eq)?.lab === f.lab),
    )
    .sort((a, b) => b.updated.localeCompare(a.updated) * (f.reverse ? -1 : 1));
  return (
    <>
      <Head title="Incidents" sub={rows.length + " records"}>
        <Go primary to="/incidents/new">
          Report a problem
        </Go>
      </Head>
      <div className="row">
        {f.search}
        {f.labSelect}
        {f.eqSelect}
        <Select
          value={f.status}
          set={f.S}
          options={stages}
          all="All statuses"
        />
        <Select
          value={f.category}
          set={f.C}
          options={severities}
          all="All severities"
        />
        {f.sort}
        <Tabs
          items={["Table", "Kanban"]}
          value={f.view === "Grid" ? "Table" : f.view}
          set={f.V}
        />
      </div>
      {f.view === "Kanban" ? (
        <div className="board">
          {stages
            .filter((s) => !f.status || s === f.status)
            .map((s) => (
              <div className="card" key={s}>
                <h3>{s}</h3>
                <IncidentRows
                  ids={rows.filter((i) => i.status === s).map((i) => i.id)}
                />
              </div>
            ))}
        </div>
      ) : (
        <div className="card scroll">
          <table>
            <thead>
              <tr>
                {[
                  "Incident",
                  "Equipment",
                  "Problem",
                  "Severity",
                  "Status",
                  "Updated",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((i) => (
                <tr key={i.id}>
                  <td>
                    <Link to={"/incidents/" + i.id}>{i.id}</Link>
                  </td>
                  <td>
                    <Link to={"/equipment/" + i.eq}>{i.eq}</Link>
                  </td>
                  <td>
                    <Link to={"/incidents/" + i.id}>{i.title}</Link>
                  </td>
                  <td>
                    <Pill s={i.severity} />
                  </td>
                  <td>
                    <Pill s={i.status} />
                  </td>
                  <td>{date(i.updated)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <Empty />}
        </div>
      )}
    </>
  );
}
