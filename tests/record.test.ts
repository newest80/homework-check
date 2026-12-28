import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ role: "child", tables: [] as string[] }));

vi.mock("next/headers", () => ({ headers: vi.fn(), cookies: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/session", () => ({ getSession: async () => ({ role: state.role }) }));
vi.mock("@/lib/db", () => ({
  must: (r: { data: unknown }) => r.data,
  db: () => ({
    from: (table: string) => {
      state.tables.push(table);
      return { insert: () => ({ select: async () => ({ data: [{ id: 1 }] }) }) };
    },
  }),
}));

import { recordQuizAction } from "@/app/actions";

const input = { mode: "type" as const, label: "1세트", items: [{ hangul: "유유상종", correct: true }] };

describe("퀴즈 기록", () => {
  beforeEach(() => {
    state.tables = [];
  });
  it("선생님이 푼 것은 추천 과제라도 DB를 건드리지 않는다", async () => {
    state.role = "teacher";
    expect(await recordQuizAction({ ...input, assignmentId: 1 })).toEqual({ ok: true, skipped: true });
    expect(state.tables).toEqual([]);
  });
  it("학생이 푼 것은 기록한다", async () => {
    state.role = "child";
    expect(await recordQuizAction(input)).toEqual({ ok: true });
    expect(state.tables).toEqual(["quiz_attempts", "quiz_answers"]);
  });
});
