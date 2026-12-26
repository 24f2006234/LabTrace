import { seed } from "../../src/mocks/seed";
import { beforeEach, afterEach, describe, it, expect } from "vitest";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { allowed } from "../../src/layouts/Shell";
import { Auth } from "../../src/pages/Public";
import { Floor } from "../../src/components/Floor";
import Cases from "../../src/pages/Cases";
import { plan } from "../../src/pages/Comparison";
import { priority } from "../../src/pages/Operations";
import {
  rear,
  driver,
  generic,
  recommend,
  statuses,
} from "../../src/domain/models";
import {
  useStore,
  jobUpdate,
  record,
  preference,
  read,
} from "../../src/stores/workspace";
import { Find, matches } from "../../src/components/ui";
beforeEach(() => {
  localStorage.clear();
  useStore.setState({ db: seed(), uid: "U0", memory: true, online: true });
});
afterEach(cleanup);
describe("Local LabTrace workflows", () => {
  it("preserves every equipment and source reference", () => {
    const d = seed();
    expect(d.equipment.length).toBe(100);
    for (const m of d.memories)
      expect(d.incidents.find((i) => i.id === m.source)?.eq).toBe(m.eq);
    for (const i of [...d.incidents, ...d.maintenance])
      expect(d.equipment.some((e) => e.id === i.eq)).toBe(true);
  });
  it("logs in as a demo technician", () => {
    render(
      <MemoryRouter initialEntries={["/demo"]}>
        <Routes>
          <Route path="/demo" element={<Auth />} />
          <Route path="/dashboard" element={<p>Logged in</p>} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByText("Technician"));
    expect(sessionStorage.getItem("lt:demoUser")).toBe("U1");
    expect(screen.getByText("Logged in")).toBeTruthy();
  });
  it("protects restricted routes by role", () => {
    expect(allowed("users", "Student")).toBe(false);
    expect(allowed("maintenance", "Student")).toBe(false);
    expect(allowed("analytics", "Technician")).toBe(false);
    expect(allowed("users", "Administrator")).toBe(true);
  });
  it("selects an SVG workstation and opens its drawer", () => {
    render(
      <MemoryRouter>
        <Floor lab={seed().labs[0]} />
      </MemoryRouter>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "PC-07 Fault reported" }),
    );
    expect(screen.getByRole("dialog").textContent).toContain("Dell OptiPlex");
  });
  it("submits a new incident and updates device availability", async () => {
    render(
      <MemoryRouter initialEntries={["/incidents/new"]}>
        <Routes>
          <Route path="/incidents/:id" element={<Cases />} />
        </Routes>
      </MemoryRouter>,
    );
    const fill = (label: string, value: string) =>
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    fill("Laboratory", "LAB-01");
    fill("Equipment", "PC-01");
    const next = () => fireEvent.click(screen.getByText("Continue"));
    next();
    await screen.findByText("Incident title");
    fill("Incident title", "No sound");
    fill("Symptom description", "Audio unavailable");
    fill("When did it start?", "2025-12-01T12:00");
    next();
    await screen.findByText(/Step 3/);
    next();
    fireEvent.click(await screen.findByText("Submit incident"));
    await waitFor(() =>
      expect(useStore.getState().db.incidents).toHaveLength(51),
    );
    expect(useStore.getState().db.equipment[0].status).toBe("Fault reported");
  });
  it("records attempts on the timeline without inventing success", () => {
    const d = seed(),
      i = d.incidents[0],
      count = d.memories.length;
    record(d, i, { outcome: "Attempted", action: rear, note: "" });
    expect(d.memories).toHaveLength(count);
    expect(i.events[0].text).toContain("Attempted");
  });
  it("creates an unverified memory from a confirmed failure and reranks steps", () => {
    const d = seed(),
      i = d.incidents[0];
    record(d, i, {
      outcome: "Failed",
      action: rear,
      note: "Disconnected again",
    });
    expect(d.memories[0]).toMatchObject({
      source: i.id,
      verified: false,
      type: "Failed attempt",
    });
    expect(
      recommend(
        i,
        d.memories.filter((m) => m.eq === i.eq),
      ),
    ).not.toContain(rear);
  });
  it("changes the PC-07 plan only after memory is saved and enabled", () => {
    expect(plan(false, true)).toEqual(generic);
    expect(plan(true, false)).toEqual(generic);
    expect(plan(true, true)[0]).toBe(rear);
    expect(plan(true, true).at(-1)).toBe(driver);
  });
  it("synchronizes maintenance status and availability", () => {
    const d = seed(),
      job = d.maintenance[0],
      device = d.equipment.find((x) => x.id === job.eq)!;
    expect(device.status).toBe(statuses[3]);
    expect(priority(device, d.incidents).score).toBe(15);
    jobUpdate(d, { ...job, status: "Completed" });
    expect(device.status).toBe(statuses[0]);
  });
  it("filters records case insensitively by ID", () => {
    let query = "";
    render(<Find q="" set={(x) => (query = x)} />);
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "pc-07" },
    });
    expect(seed().equipment.filter((e) => matches(query, e.id))).toHaveLength(
      1,
    );
  });
  it("persists appearance", () => {
    preference("theme", "dark");
    expect(read("theme", "system")).toBe("dark");
  });
});
