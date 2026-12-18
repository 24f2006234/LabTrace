import {
  categories,
  days,
  devices,
  driver,
  rear,
  roles,
  severities,
  stages,
  statuses,
  types,
  type Database,
  type Incident,
} from "../domain/models";

const make = <T>(n: number, f: (i: number) => T) =>
  Array.from({ length: n }, (_, i) => f(i));
export function seed(): Database {
  const labs = [
    "Computer Science Lab 01",
    "Computer Science Lab 02",
    "Electronics Lab",
    "Networking Lab",
    "AI and Robotics Lab",
  ].map((name, i) => ({
    name,
    id: "LAB-0" + (i + 1),
    location: [
      "Block A · Room 101",
      "Block A · Room 102",
      "Block B · Room 204",
      "Block B · Room 210",
      "Innovation Centre · Room 301",
    ][i],
    cols: 5,
    supervisor: "U" + (1 + (i % 3) * 3),
  }));
  const users = [
    "Aarav Mehta",
    "Maya Rao",
    "Anika Sen",
    "Sara Khan",
    "Arjun Das",
    "Leah Paul",
    "Riya Shah",
    "Dev Nair",
    "Nora Ali",
    "Nikhil Jain",
    "Asha Roy",
    "Aditya Bose",
    "Isha Patel",
    "Kabir Singh",
    "Zoya Ray",
  ].map((name, i) => ({
    id: "U" + i,
    name,
    email: name.split(" ")[0].toLowerCase() + "@labtrace.test",
    role: roles[i % 3],
    active: true,
    lab: labs[i % 5].id,
  }));
  const equipment = make(100, (i) => {
    const k = i < 20 ? 0 : i % 20 < 14 ? 0 : (i % 20) - 13;
    return {
      id:
        ["PC", "MON", "ARD", "RTR", "SW", "PR", "LAB"][k] +
        "-" +
        String(i + 1).padStart(2, "0"),
      name: [
        "Dell OptiPlex 7010",
        "Dell P2422H",
        "Arduino Uno R3",
        "Cisco ISR 1100",
        "Cisco Catalyst 1000",
        "HP LaserJet Pro",
        "Logitech C920",
      ][k],
      category: devices[k],
      lab: labs[Math.floor(i / 20)].id,
      status: statuses[0],
      spec: [
        "Intel Core i5 · 16 GB RAM · 512 GB SSD · Windows 11",
        "24″ IPS · HDMI",
        "ATmega328P · USB-B",
        "Gigabit WAN",
        "24 ports",
        "USB · Ethernet",
        "1080p · USB",
      ][k],
    };
  });
  const issues = [
    ["Arduino disconnects during upload", rear, 3],
    ["Display flickers", "Check display cable seating", 0],
    ["Network unavailable", "Reconnect to campus network", 2],
    ["IDE freezes at launch", "Reset the IDE workspace", 1],
    ["Login loop", "Restart the workstation", 4],
    ["Keyboard unresponsive", "Reconnect the keyboard", 5],
  ] as const;
  const incidents: Incident[] = make(50, (i) => {
    const e =
      equipment[
        [
          6, 13, 3, 25, 34, 46, 59, 64, 78, 82, 95, 90, 30, 51, 71, 84, 98, 21,
          40, 61,
        ][i % 20]
      ];
    const [title, action, k] = issues[(i % 20) % 6],
      date = days(i + 1),
      resolved = i >= 16 ? days(i + 0.6) : undefined;
    const status = i >= 16 ? "Resolved" : stages[[0, 2, 1, 5, 3][i % 5]];
    if (!resolved) e.status = i === 2 ? statuses[1] : statuses[2];
    return {
      id: "INC-" + (1050 - i),
      eq: e.id,
      title,
      symptom:
        i === 0
          ? "My USB device disappears during uploads."
          : title + " during lab practical.",
      category: categories[k],
      severity: severities[[2, 3, 1, 2, 0][i % 5]],
      date,
      start: date,
      updated: resolved || date,
      resolved,
      status,
      reporter: users[(i % 5) * 3].id,
      tech: i < 4 && i % 2 === 0 ? "" : "U" + (1 + (i % 3) * 3),
      events: [
        ...(resolved
          ? [{ user: "U" + (1 + (i % 3) * 3), text: action, date: resolved }]
          : []),
        { user: users[(i % 5) * 3].id, text: "Incident reported", date },
      ],
      steps: resolved
        ? [{ action, outcome: "Successful", note: "Confirmed in lab" }]
        : [],
      retrieved: [],
    };
  });
  const memories = incidents.slice(16).flatMap((i, j) => {
    const steps = i.steps;
    if (j % 6 === 4 || j % 6 === 1)
      steps.unshift({
        action: i.eq === "PC-07" ? driver : "Restart the application",
        outcome: "Failed",
        note: "Symptom persisted",
      });
    return steps.map((s, n) => ({
      id: "MEM-" + j + n,
      eq: i.eq,
      source: i.id,
      symptom: i.symptom,
      action: s.action,
      outcome: s.outcome,
      type:
        s.outcome === "Failed"
          ? types[1]
          : types[i.eq === "PC-07" ? 3 : j % 4 === 0 ? 2 : 3],
      verified: j % 4 !== 0 || i.eq === "PC-07",
      date: i.updated,
      updated: i.updated,
      hits: j % 5,
      note: s.note,
    }));
  });
  const maintenance = make(15, (i) => {
    const e =
      equipment[[10, 27, 48, 66, 86, 6, 13, 3, 25, 34, 46, 59, 64, 78, 82][i]];
    if (i < 3) e.status = statuses[3];
    return {
      id: "JOB-" + i,
      eq: e.id,
      date: days(i < 5 ? -i : 10 + i).slice(0, 10),
      tech: "U" + (1 + (i % 3) * 3),
      status: i < 3 ? "In progress" : i < 5 ? "Scheduled" : "Verified",
      note: "Routine inspection and diagnostics",
    };
  });
  equipment[17].status = statuses[4];
  return {
    labs,
    users,
    equipment,
    incidents,
    memories,
    maintenance,
    notifications: incidents.slice(0, 5).map((i) => ({
      id: i.id,
      text: i.severity + " · " + i.eq + " · " + i.title,
      date: i.date,
      link: "/incidents/" + i.id,
      read: [],
    })),
  };
}
