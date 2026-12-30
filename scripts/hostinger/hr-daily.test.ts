import { it, expect, vi, beforeEach, afterEach } from "vitest";
import { runExtraAction } from "../../deploy/hostinger/mysql/account-extra.mjs";
const date = "2026-12-22",
  id = "11111111-1111-4111-8111-111111111111";
const row = { id, status: "present", version: null, start: null, end: null };
const record = {
  user_id: id,
  status: "present",
  stamp: "version",
  check_in: "09:00",
  check_out: "17:00",
};
const approval = {
  mode: "approve",
  date,
  rows: [{ ...row, version: "version", start: "09:00", end: "17:00" }],
};
const save = { mode: "save", date, rows: [row] };
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-22T08:00:00Z"));
});
afterEach(() => vi.useRealTimers());
function fixture(role = "hr_executive", saved: object[] = [], block = "") {
  const execute = vi.fn(async (sql: string, params: unknown[]) => {
    if (sql.includes("FROM hostinger_sessions")) return [[{ id: "hr" }]];
    if (sql.startsWith("SELECT role")) return [[{ role }]];
    if (sql.includes("FROM profiles p")) return block === "inactive" ? [[]] : [[{ id }]];
    if (sql.includes("FROM attendance")) return [saved];
    if (sql.includes("FROM salary_slips") && block === "closed") return [[{ user_id: id }]];
    if (sql.includes("FROM leave_requests") && block === "leave")
      return [[{ user_id: id, status: "approved" }]];
    if (sql.includes("FROM holidays") && block === "off") return [[{ id }]];
    if (sql.startsWith("UPDATE attendance")) return [{ affectedRows: params.length - 2 }];
    return [[]];
  });
  const c = {
    execute,
    beginTransaction: vi.fn(),
    commit: vi.fn(),
    rollback: vi.fn(),
    release: vi.fn(),
  };
  const pool = { execute, getConnection: async () => c };
  return {
    ...c,
    run: (data: object) => runExtraAction("hr-daily", { pool, token: "x".repeat(43), data }),
  };
}
it.each(["hr_executive", "hr_head", "super_admin"])(
  "allows %s to save and approve only today",
  async (role) => {
    const a = fixture(role);
    expect(await a.run(save)).toMatchObject({ body: { count: 1 } });
    expect(a.commit).toHaveBeenCalledOnce();
    const b = fixture(role, [record]);
    await b.run(approval);
    expect(b.execute).toHaveBeenCalledWith(
      expect.stringContaining("WHERE work_date=? AND approved_at IS NULL"),
      ["hr", date, id],
    );
  },
);
it.each(["team_head", "team_member", "sales_executive"])(
  "refuses %s on the server",
  async (role) => {
    const a = fixture(role);
    await expect(a.run(save)).rejects.toThrow("permission-denied");
    expect(a.beginTransaction).not.toHaveBeenCalled();
  },
);
it.each(["inactive", "closed", "leave", "off"])("rolls back %s", async (flag) => {
  const a = fixture("hr_head", [], flag);
  await expect(a.run(save)).rejects.toThrow();
  expect(a.rollback).toHaveBeenCalledOnce();
});
it("rejects changed dates, missing punches, stale edits and approved records", async () => {
  await expect(fixture().run({ ...save, date: "2026-12-21" })).rejects.toThrow("daily-stale");
  await expect(fixture("hr_head", [record]).run(save)).rejects.toThrow("daily-stale");
  await expect(
    fixture("hr_head", [{ ...record, check_out: null }]).run({
      ...approval,
      rows: [{ ...approval.rows[0], end: null }],
    }),
  ).rejects.toThrow("daily-stale");
  await expect(
    fixture("hr_head", [{ ...record, approved_at: "today" }]).run(approval),
  ).rejects.toThrow("daily-stale");
});

import { payrollPreview } from "../../deploy/hostinger/mysql/hr-payroll.mjs";
it("keeps 1000 payroll rows isolated with a single policy read", async () => {
  const people = Array.from({ length: 1000 }, (_, i) => ({ id: String(i), full_name: String(i) }));
  const records = people.flatMap((p) =>
    Array.from({ length: 28 }, (_, i) => ({
      user_id: p.id,
      work_date: "2026-12-" + String(i + 1).padStart(2, "0"),
      status: "present",
      approved_at: p.id === "12" ? null : date,
    })),
  );
  let reads = 0;
  const pool = {
    execute: async (sql: string) => {
      if (sql.includes("FROM hostinger_sessions")) return [[{ id: "hr" }]];
      if (sql.startsWith("SELECT role")) return [[{ role: "hr_head" }]];
      if (sql.includes("FROM profiles p")) return [people];
      if (sql.includes("FROM attendance")) return [records];
      if (sql.includes("FROM app_settings")) reads++;
      if (sql.includes("FROM salary_slips"))
        return [[{ id: "slip", user_id: "15", status: "draft" }]];
      return [[]];
    },
  };
  const result = await payrollPreview(pool, "x".repeat(43), { month: "2026-12-01" });
  expect(reads).toBe(1);
  expect(result.rows).toHaveLength(1000);
  expect(result.rows[12]).toMatchObject({ unapprovedDays: 28, slip: null });
  expect(result.rows[15]).toMatchObject({ unapprovedDays: 0, slip: { id: "slip" } });
});
import { saveReview, listReviews } from "../../deploy/hostinger/mysql/hr.mjs";
import { research } from "../../deploy/hostinger/mysql/vidiq.mjs";
import { createEmailDispatcher } from "../../deploy/hostinger/mysql/email-dispatcher.mjs";
it("restricts monthly reviews to reporting lines and the 5 point scale", async () => {
  const writes: string[] = [];
  const me = "22222222-2222-4222-8222-222222222222";
  const execute = async (sql: string, params: unknown[]) => {
    if (sql.includes("FROM hostinger_sessions")) return [[{ id: me }]];
    if (sql.startsWith("SELECT role")) return [[{ role: "team_member" }]];
    if (sql.includes("p.manager_id")) return [[{ id, manager_id: me }, { id: me }]];
    if (sql.startsWith("SELECT id FROM profiles") || sql.startsWith("SELECT p.id FROM profiles"))
      return [[{ id }]];
    if (sql.startsWith("INSERT INTO performance_reviews")) writes.push(String(params.at(-1)));
    if (sql.includes("FROM performance_reviews WHERE period_month"))
      expect(params).toEqual(["2026-12-01", me]);
    return [[]];
  };
  const pool = {
    execute,
    getConnection: async () => ({
      execute,
      beginTransaction: vi.fn(),
      commit: vi.fn(),
      rollback: vi.fn(),
      release: vi.fn(),
    }),
  };
  const token = "x".repeat(43),
    input = { user_id: id, period_month: "2026-12-01", rating: 4.5 };
  await saveReview(pool, token, input);
  await expect(saveReview(pool, token, { ...input, user_id: me })).rejects.toThrow(
    "permission-denied",
  );
  await expect(
    saveReview(pool, token, { ...input, user_id: "33333333-3333-4333-8333-333333333333" }),
  ).rejects.toThrow("permission-denied");
  await expect(saveReview(pool, token, { ...input, rating: 6 })).rejects.toThrow();
  await listReviews(pool, token, { month: "2026-12-01", mode: "self" });
  expect(writes).toEqual(["2026-12-01"]);
});
it("runs an independent publishing wake every 15 seconds", async () => {
  const run = vi.fn();
  const worker = createEmailDispatcher({}, {}, run, 15000);
  try {
    await vi.advanceTimersByTimeAsync(30001);
    expect(run).toHaveBeenCalledTimes(3);
  } finally {
    worker.stop();
  }
});
it("limits vidIQ to an advertised tool and supports streamed replies", async () => {
  const f = vi.fn(async (_url: string, init: { body: string }) => {
    const { method, id, params } = JSON.parse(init.body);
    if (!id) return new Response(null, { status: 202 });
    if (method === "tools/call") {
      expect(params).toEqual({ name: "vidiq_generate_titles", arguments: { topic: "Bedroom" } });
      return new Response(
        "data: " +
          JSON.stringify({ id, result: { content: [{ type: "text", text: "Bedroom tour" }] } }) +
          "\n\n",
        { headers: { "content-type": "text/event-stream" } },
      );
    }
    return Response.json({
      id,
      result: {
        tools: [
          { name: "publish_video" },
          {
            name: "vidiq_generate_titles",
            inputSchema: { properties: { topic: { type: "string" } } },
          },
        ],
      },
    });
  });
  expect(await research(f, "me", "titles", "Bedroom", "fake-key")).toEqual({
    output: "Bedroom tour",
  });
  expect(await research(f, "me", "titles", "Bedroom", "")).toHaveProperty("problem");
});

import { videoSettings, videoKey } from "../../deploy/hostinger/mysql/vidiq-settings.mjs";
it("protects the vidIQ setting, verifies before rotation and disables the fallback explicitly", async () => {
  const env = { SOCIAL_CREDENTIALS_KEY: "ab".repeat(32), VIDIQ_API_KEY: "environment-key" };
  const admin = { id: "admin", superAdmin: true };
  let value = "";
  const writes: unknown[] = [];
  const execute = async (sql: string, args: string[]) => {
    if (sql.startsWith("SELECT")) return [value ? [{ value }] : []];
    writes.push(args);
    if (sql.startsWith("INSERT INTO app_settings")) value = args[1];
    if (sql.startsWith("DELETE")) value = "";
    return [[]];
  };
  const db = {
    execute,
    getConnection: async () => ({
      execute,
      beginTransaction: vi.fn(),
      commit: vi.fn(),
      rollback: vi.fn(),
      release: vi.fn(),
    }),
  };
  const f = vi.fn(async (_url: string, init: { body: string }) => {
    const { id, method } = JSON.parse(init.body);
    if (method === "tools/call") throw Error();
    return Response.json({
      id,
      result: {
        tools: [
          {
            name: "keyword_research",
            inputSchema: { properties: { keyword: { type: "string" } } },
          },
        ],
      },
    });
  });
  const run = (action: string, key?: string) =>
    videoSettings(db, admin, { action, ...(key ? { key } : {}) }, f, env);
  for (const action of ["status", "test", "save", "disconnect", "environment"])
    await expect(videoSettings(db, { superAdmin: false }, { action }, f, env)).rejects.toThrow(
      "permission-denied",
    );
  expect(await videoKey(db, env)).toBe(env.VIDIQ_API_KEY);
  const key = "test-private-key";
  const result = await run("save", key);
  expect(result.tools).toEqual(["keywords"]);
  expect(JSON.stringify([writes, result, await run("status")])).not.toContain(key);
  expect(await videoKey(db, env)).toBe(key);
  f.mockResolvedValueOnce(new Response(null, { status: 401 }));
  expect(await run("save", "bad-secret")).toHaveProperty("problem");
  expect(await videoKey(db, env)).toBe(key);
  await run("disconnect");
  expect(await videoKey(db, env)).toBe("");
  await run("environment");
  expect(await videoKey(db, env)).toBe(env.VIDIQ_API_KEY);
});
