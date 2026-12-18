import { seed } from "../../src/mocks/seed";
import { beforeEach, afterEach, describe, expect, it } from "vitest";
import { render, cleanup, fireEvent, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { rear, driver, now, days } from "../../src/domain/models";
import { allowed } from "../../src/layouts/Shell";
import { record, useStore } from "../../src/stores/workspace";
import { plan } from "../../src/pages/Comparison";
import { upgrade } from "../../src/mocks/scenarios";
import { ai, reportTypes, today } from "../../src/features/ai/service";
import { logSamples, screens } from "../../src/features/ai/analysis";
import { verifyCause } from "../../src/features/ai/Intelligence";
import { Intake } from "../../src/features/ai/Intake";
import { Voice } from "../../src/features/ai/Voice";
import type { Inputs } from "../../src/features/ai/types";
import { useState } from "react";
const setup = () => ({ db: upgrade(seed()), uid: "U1", memory: true });
beforeEach(() => {
  localStorage.clear();
  useStore.setState({ ...setup(), online: true });
});
afterEach(cleanup);
describe("Simulated intelligence", () => {
  it("upgrades existing records once without overwriting custom data", () => {
    const d = seed();
    d.users[0].name = "Custom";
    const first = upgrade(d),
      n = first.incidents.length;
    expect(upgrade(first).incidents).toHaveLength(n);
    expect(first.users[0].name).toBe("Custom");
    expect(
      first.memories.every(
        (m) => first.incidents.find((i) => i.id === m.source)?.eq === m.eq,
      ),
    ).toBe(true);
  });
  it("combines logs, image and transcript without automatically submitting", async () => {
    let applied = "";
    function Form() {
      const [v, V] = useState<Inputs>({
        transcript: "USB পোর্ট",
        log: logSamples[5],
        scenario: screens[0],
      });
      return (
        <Intake
          eq="PC-07"
          inputs={v}
          set={V}
          apply={(a) => (applied = a.category)}
        />
      );
    }
    render(
      <MemoryRouter>
        <Form />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByText("Analyze inputs"));
    const button = await screen.findByText(
      "Apply suggestions to editable fields",
    );
    expect(applied).toBe("");
    fireEvent.click(button);
    expect(applied).toBe("Connectivity");
  });
  it("rejects unsupported uploads and does not infer observations from pixels", () => {
    expect(() =>
      ai.validateImage(new File(["x"], "f.pdf", { type: "application/pdf" })),
    ).toThrow();
    expect(() =>
      ai.validateImage(
        new File([new Uint8Array(500001)], "x.jpg", { type: "image/jpeg" }),
      ),
    ).toThrow();
    expect(ai.analyzeImage({ image: "anything.jpg" })).toBe("");
    for (const scenario of screens)
      expect(ai.analyzeImage({ scenario })).toBe(scenario);
  });
  it("permits a manual transcript without manufacturing speech", () => {
    expect(ai.transcribeAudio({})).toBe("");
    let transcript = "";
    render(
      <Voice inputs={{}} set={(v) => (transcript = v.transcript || "")} />,
    );
    fireEvent.change(screen.getByLabelText("Editable transcript"), {
      target: { value: "কম্পিউটারের USB পোর্ট কাজ করছে না।" },
    });
    expect(
      ai.analyzeIncident({ ...setup(), eq: "PC-07", inputs: { transcript } })
        .category,
    ).toBe("Connectivity");
  });
  it("recognizes the seven supported logs and their line numbers", () => {
    logSamples.forEach((log) => {
      const a = ai.analyzeIncident({
        ...setup(),
        eq: "PC-07",
        inputs: { log: "starting\n" + log },
      });
      expect(a.lines[0]).toContain("L2");
      expect(a.category).not.toBe("Other");
    });
  });
  it("explains severity and finds duplicate records, falls back for unknown symptoms", () => {
    const ctx = setup(),
      a = ai.analyzeIncident({
        ...ctx,
        eq: "PC-07",
        inputs: { text: "USB disconnects" },
      });
    expect(a.duplicates.some((x) => x.id === "INC-1050")).toBe(true);
    expect(a.severity).toBe("High");
    expect(a.reason).toContain("similar");
    expect(
      ai.analyzeIncident({ ...ctx, eq: "PC-07", inputs: { text: "uncertain" } })
        .severity,
    ).toBe("Medium");
  });
  it("keeps suggestions separate from human confirmations", () => {
    const { db } = setup(),
      i = db.incidents[0],
      count = db.memories.length,
      mem = db.memories.filter((m) => m.eq === i.eq);
    const steps = ai.generateTroubleshootingPlan(i, mem, {});
    expect(steps[0].title).toBe(rear);
    expect(steps.at(-1)?.title).toBe(driver);
    expect(db.memories).toHaveLength(count);
    record(db, i, { action: rear, outcome: "Successful", note: "Stable" });
    expect(db.memories[0]).toMatchObject({
      verified: true,
      confirmedBy: "U1",
      source: i.id,
    });
    expect(i.status).toBe("Awaiting verification");
  });
  it("requires verification of a network correlation", () => {
    const { db } = setup(),
      g = ai.correlateIncidents(db)[0];
    expect(g.devices.map((e) => e.id)).toEqual(["PC-07", "PC-12", "PC-19"]);
    expect(g.review).toBeUndefined();
    const review = {
      by: "U1",
      date: now(),
      note: "Verified by technician",
      incidents: g.rows.map((i) => i.id),
      state: "Confirmed" as const,
    };
    expect(() => verifyCause(db, g.node, { ...review, by: "U0" })).toThrow();
    verifyCause(db, g.node, review);
    expect(g.rows.every((i) => i.status === "In progress")).toBe(true);
    expect(db.memories[0].outcome).toBe("Confirmed cause");
  });
  it("caps priority at 100 with severe long-running recurrence", () => {
    const { db } = setup(),
      e = db.equipment[6],
      items = Array.from({ length: 6 }, () => ({
        ...db.incidents[0],
        severity: "Critical",
        date: days(25),
      }));
    expect(ai.calculateMaintenancePriority(e, items)).toMatchObject({
      score: 100,
      level: "Critical",
    });
  });
  it("requires model, OS, symptom, recent verified shared source", () => {
    const ctx = setup(),
      i = ctx.db.incidents.find((i) => i.id === "USB-19")!;
    expect(
      ai.retrieveSharedExperiences(ctx, i).some((x) => x.memory.eq === "PC-07"),
    ).toBe(true);
    expect(ai.retrieveSharedExperiences({ ...ctx, memory: false }, i)).toEqual(
      [],
    );
    ctx.db.memories.forEach((m) => (m.owner = "U1"));
    expect(ai.retrieveSharedExperiences(ctx, i)).toEqual([]);
  });
  it("supports distinct AI and memory modes", () => {
    expect(
      new Set(
        [false, true].flatMap((on) =>
          [false, true].map((reasoning) => plan(on, true, reasoning).join()),
        ),
      ).size,
    ).toBe(4);
    expect(plan(true, true, true)).not.toContain(driver);
  });
  it("restricts student assistant answers and staff routes", () => {
    const ctx = { ...setup(), uid: "U0" };
    expect(allowed("root-cause", "Student")).toBe(false);
    expect(allowed("root-cause", "Technician")).toBe(true);
    expect(
      ai.askAssistant(ctx, "Which computers require maintenance?").equipment,
    ).toEqual([]);
    expect(
      ai.askAssistant(ctx, "What happened to PC-07?").incidents,
    ).not.toContain("NET-1");
  });
  it("uses selected records in all report types", () => {
    for (const type of reportTypes) {
      const report = ai.generateHealthReport(setup().db, {
        start: days(60).slice(0, 10),
        end: today(),
        lab: "LAB-01",
        eq: "PC-07",
        category: "",
        severity: "",
        type,
      });
      expect(report).toContain(type);
      expect(report).toContain("1 device and 4 incidents");
      expect(report).not.toContain("PC-19");
    }
  });
});
