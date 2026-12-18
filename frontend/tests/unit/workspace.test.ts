import { describe, it, expect, vi, afterEach } from "vitest";
import { empty, reportBody, load } from "../../src/services/workspace";
import { request } from "../../src/services/api";
import type { Asset, Account } from "../../src/services/contracts";
vi.mock("../../src/services/api", () => ({ request: vi.fn() }));
const actor: Account = {
  id: "a",
  name: "Tester",
  role: "student",
  username: "test",
  lab_id: null,
  active: true,
};
const device: Asset = {
  id: "key",
  asset_code: "PC-01",
  equipment_type: "Desktop",
  status: "attention",
  laboratory_id: "lab",
  name: "Test",
  position: 0,
  model: "Model",
  manufacturer: "Test",
  operating_system: "OS",
  specifications: {},
};
afterEach(() => vi.resetAllMocks());
describe("server adapters", () => {
  it("loads only visible data and keeps duplicate asset codes distinct", async () => {
    const responses: Record<string, unknown> = {
      "/workspace": {
        users: [actor],
        preferences: {},
        layouts: [],
        archived: [],
        jobs: [],
        details: [],
        activities: [],
        attempts: [],
        sessions: [],
      },
      "/equipment": [
        device,
        { ...device, id: "other", laboratory_id: "second" },
      ],
      "/laboratories": [],
      "/incidents": [],
      "/dashboard/stats": { active: 0 },
    };
    vi.mocked(request).mockImplementation(async (path) => responses[path]);
    const db = await load(actor, new AbortController().signal);
    expect(db.users[0].role).toBe("Student");
    expect(db.equipment.map((e) => e.id)).toEqual(["key", "other"]);
    expect(db.equipment[0].status).toBe("Attention needed");
    expect(db.incidents).toEqual([]);
    expect(
      vi
        .mocked(request)
        .mock.calls.some(([path]) => path === "/maintenance/queue"),
    ).toBe(false);
  });
  it("preserves severity and maps IDs to server keys", () => {
    const db = empty();
    db.equipment.push({
      id: "PC-01",
      asset: device,
      name: "Test",
      category: "Desktop",
      spec: "",
      lab: "lab",
      status: "Operational",
    });
    const form = {
      eq: "PC-01",
      symptom: "USB disconnect",
      title: "USB problem",
      severity: "Critical",
      category: "Connectivity",
      start: "2026-01-01T00:00:00Z",
    };
    expect(reportBody(db, form)).toMatchObject({
      equipment_id: "key",
      category: "usb",
      severity: "high",
      details: { critical: true },
    });
    expect(() => reportBody(empty(), form)).toThrow();
  });
  it("does not replace server errors with samples", async () => {
    vi.mocked(request).mockRejectedValue(new Error("Unavailable"));
    await expect(load(actor, new AbortController().signal)).rejects.toThrow(
      "Unavailable",
    );
  });
});
