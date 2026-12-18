import {
  days,
  done,
  rear,
  driver,
  type Database,
  type Incident,
} from "../domain/models";
export function upgrade(d: Database): Database {
  if (d.intelligence) return d;
  const nodes = ["PC-07", "PC-12", "PC-19"];
  d.intelligence = {
    dependencies: { "SW-02": nodes },
    reviews: {},
    transfers: [],
  };
  if (!d.equipment.some((e) => e.id === "SW-02"))
    d.equipment.push({
      id: "SW-02",
      lab: "LAB-01",
      name: "Cisco Catalyst 1000",
      category: "Switch",
      status: "Operational",
      spec: "24 ports · access switch",
    });
  function add(
    key: string,
    eq: string,
    title: string,
    category: string,
    age: number,
    repair?: [string, string],
  ) {
    const date = days(age),
      updated = repair ? days(age - 0.25) : date;
    const e = d.equipment.find((x) => x.id === eq);
    if (!e || e.archived || d.incidents.some((i) => i.id === key)) return;
    const i: Incident = {
      id: key,
      eq,
      title,
      symptom: title,
      category,
      severity: "Medium",
      status: repair ? "Resolved" : "Open",
      date,
      start: date,
      updated,
      resolved: repair ? updated : undefined,
      reporter: "U3",
      tech: "U1",
      events: [{ user: "U3", date, text: "Incident reported" }],
      steps: [],
      retrieved: [],
    };
    if (repair)
      repair.forEach((action, n) => {
        const outcome = n ? "Successful" : "Failed",
          note = n
            ? "Technician confirmed normal operation"
            : "Problem persisted";
        i.steps.push({ action, outcome, note });
        i.events.unshift({
          user: "U1",
          date: updated,
          text: outcome + " · " + action,
        });
        d.memories.push({
          id: "MEM-" + key + "-" + n,
          eq,
          source: key,
          symptom: title,
          action,
          outcome,
          note,
          type: n ? "Verified repair" : "Failed attempt",
          verified: true,
          date: updated,
          updated,
          hits: 0,
          confirmedBy: "U1",
        });
      });
    d.incidents.push(i);
    if (!done(i) && e.status === "Operational") e.status = "Fault reported";
  }
  nodes.forEach((eq, n) =>
    add(
      "NET-" + (n + 1),
      eq,
      ["Internet disconnects", "Slow internet during class", "Network timeout"][
        n
      ],
      "Network",
      0.17 + n / 48,
    ),
  );
  add("NET-OLD", "PC-12", "Network timeout after login", "Network", 13, [
    "Restart the browser",
    "Reconnect to campus network",
  ]);
  add(
    "USB-19",
    "PC-19",
    "Arduino USB device disconnects on upload",
    "Connectivity",
    1.5,
  );
  add(
    "PY-OLD",
    "PC-03",
    "ModuleNotFoundError after Python update",
    "Software",
    10,
    ["Restart the IDE", "Select the course Python environment"],
  );
  add(
    "PY-NEW",
    "PC-03",
    "ModuleNotFoundError after software update",
    "Software",
    0.8,
  );
  add("WIN-OLD", "PC-08", "USB Device Not Recognized", "Connectivity", 18, [
    driver,
    rear,
  ]);
  add(
    "VOICE-OLD",
    "PC-09",
    "কম্পিউটারের USB পোর্ট কাজ করছে না।",
    "Connectivity",
    8,
    [driver, rear],
  );
  return d;
}
