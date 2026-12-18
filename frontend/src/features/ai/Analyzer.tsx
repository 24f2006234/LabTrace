import { live, request } from "../../services/api";
import { mutate } from "../../stores/workspace";
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useLab, change, activity } from "../../stores/workspace";
import { Head, Select, Empty } from "../../components/ui";
import { done } from "../../domain/models";
import { Intake } from "./Intake";
import type { Inputs, Analysis } from "./types";
export default function Analyzer() {
  const { equipment, incidents, staff, uid } = useLab(),
    [params] = useSearchParams(),
    nav = useNavigate();
  const devices = equipment.filter((e) => !e.archived);
  const [key, K] = useState(params.get("eq") || "PC-07"),
    [incident, I] = useState(params.get("incident") || ""),
    [inputs, V] = useState<Inputs>({});
  const device = devices.find((e) => e.id === key) || devices[0];
  if (!device) return <Empty text="No active equipment" />;
  const rows = incidents.filter(
    (i) => i.eq === device.id && !done(i) && (staff || i.reporter === uid),
  );
  const selected = rows.find((i) => i.id === incident);
  async function apply(a: Analysis) {
    if (!selected) {
      const { title, symptom, category, severity, hypotheses, specialization } =
        a;
      nav("/incidents/new?eq=" + device.id, {
        state: {
          proposal: {
            inputs,
            title,
            symptom,
            category,
            severity,
            hypotheses,
            specialization,
          },
        },
      });
      return;
    }
    if (
      !confirm(
        "Add reviewed inputs to " +
          selected.id +
          "? This does not verify suggested causes.",
      )
    )
      return;
    if (live) {
      if (
        !(await mutate(() =>
          request("/incidents/" + selected.id, "PATCH", { evidence: inputs }),
        ))
      )
        return;
    } else
      change((d) => {
        const i = d.incidents.find((i) => i.id === selected.id)!;
        i.additionalInputs ??= [];
        i.additionalInputs.unshift(inputs);
        activity(d, i, "Additional evidence supplied for review");
      });
    nav("/troubleshooting/" + selected.id);
  }
  return (
    <>
      <Head
        title="Fault analyzer"
        sub={
          live
            ? "Local text and log rules · Review evidence before submitting it."
            : "Simulated analysis · Review evidence before sharing it with the laboratory."
        }
      />
      <div className="row">
        <Select
          label="Equipment"
          value={device.id}
          set={(v) => {
            K(v);
            I("");
          }}
          options={devices.map((e) => ({
            id: e.id,
            name: e.id + " · " + e.name,
          }))}
        />
        <Select
          label="Destination"
          all="New incident"
          value={selected?.id || ""}
          set={I}
          options={rows.map((i) => ({
            id: i.id,
            name: i.id + " · " + i.title,
          }))}
        />
      </div>
      <Intake
        key={device.id}
        initial="Error logs"
        inputs={inputs}
        set={(patch) => V((v) => ({ ...v, ...patch }))}
        eq={device.id}
        apply={apply}
        actionLabel={
          selected ? "Attach evidence to " + selected.id : "Review new incident"
        }
      />
    </>
  );
}
