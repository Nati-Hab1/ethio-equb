import { describe, expect, it } from "vitest";
import { formatMoney, parseAmount, potPerRound, toDecimalString } from "@/lib/equb/money";
import { buildSchedule, isOverdue, roundStartDate } from "@/lib/equb/schedule";

describe("money (bigint minor units)", () => {
  it("parses decimal strings exactly", () => {
    expect(parseAmount("1000", "EQUSD")).toBe(1_000_000_000n);
    expect(parseAmount("1,000.5", "EQUSD")).toBe(1_000_500_000n);
    expect(parseAmount("0.1", "EQUSD")).toBe(100_000n);
    expect(parseAmount("25.123456", "EQUSD")).toBe(25_123_456n);
    expect(parseAmount(100, "EQUSD")).toBe(100_000_000n);
    expect(parseAmount("100.00", "EQUSD")).toBe(100_000_000n);
    expect(parseAmount("1.50000000", "EQUSD")).toBe(1_500_000n); // trailing zeros beyond precision ok
  });

  it("rejects invalid or over-precise amounts", () => {
    expect(() => parseAmount("abc", "EQUSD")).toThrow();
    expect(() => parseAmount("-5", "EQUSD")).toThrow();
    expect(() => parseAmount("1.0000005", "EQUSD")).toThrow();
    expect(() => parseAmount("1e3", "EQUSD")).toThrow();
  });

  it("does not suffer float rounding (0.1 + 0.2)", () => {
    expect(parseAmount("0.1", "EQUSD") + parseAmount("0.2", "EQUSD")).toBe(parseAmount("0.3", "EQUSD"));
  });

  it("formats and serialises", () => {
    expect(toDecimalString(1_000_500_000n, "EQUSD")).toBe("1000.500000");
    expect(formatMoney(5_000_000_000_000n, "EQUSD")).toBe("5,000,000.00 EQUSD");
    expect(formatMoney(25_500_000n, "EQUSD")).toBe("25.50 EQUSD");
  });

  it("computes the pot per round", () => {
    expect(potPerRound(25_000_000n, 4)).toBe(100_000_000n); // 4 x 25 EQUSD = 100 EQUSD
    expect(() => potPerRound(1n, 1)).toThrow();
  });
});

describe("schedule", () => {
  const start = new Date("2026-01-31T09:00:00Z");

  it("has one round per member", () => {
    expect(buildSchedule(start, "weekly", 4)).toHaveLength(4);
  });

  it("weekly and biweekly offsets", () => {
    expect(roundStartDate(start, "weekly", 2).toISOString()).toBe("2026-02-07T09:00:00.000Z");
    expect(roundStartDate(start, "biweekly", 3).toISOString()).toBe("2026-02-28T09:00:00.000Z");
  });

  it("monthly clamps to month end (Jan 31 -> Feb 28)", () => {
    expect(roundStartDate(start, "monthly", 2).toISOString()).toBe("2026-02-28T09:00:00.000Z");
    expect(roundStartDate(start, "monthly", 3).toISOString()).toBe("2026-03-31T09:00:00.000Z");
  });

  it("due date is the next round's start", () => {
    const s = buildSchedule(start, "weekly", 3);
    expect(s[0].dueDate.getTime()).toBe(s[1].startDate.getTime());
  });

  it("overdue respects the grace period", () => {
    const due = new Date("2026-03-01T00:00:00Z");
    expect(isOverdue(due, 2, new Date("2026-03-02T00:00:00Z"))).toBe(false);
    expect(isOverdue(due, 2, new Date("2026-03-03T00:00:01Z"))).toBe(true);
  });
});
