import { describe, expect, it } from "vitest";
import { formatMoney, parseAmount, potPerRound, toDecimalString } from "@/lib/equb/money";
import { buildSchedule, isOverdue, roundStartDate } from "@/lib/equb/schedule";

describe("money (bigint minor units)", () => {
  it("parses decimal strings exactly", () => {
    expect(parseAmount("1000", "ETB")).toBe(100_000n);
    expect(parseAmount("1,000.5", "ETB")).toBe(100_050n);
    expect(parseAmount("0.1", "ETB")).toBe(10n);
    expect(parseAmount("25.123456", "EQUSD")).toBe(25_123_456n);
    expect(parseAmount(100, "ETB")).toBe(10_000n); // Chapa returns numbers
    expect(parseAmount("100.00", "ETB")).toBe(10_000n);
    expect(parseAmount("100.000", "ETB")).toBe(10_000n); // trailing zeros beyond precision ok
  });

  it("rejects invalid or over-precise amounts", () => {
    expect(() => parseAmount("abc", "ETB")).toThrow();
    expect(() => parseAmount("-5", "ETB")).toThrow();
    expect(() => parseAmount("1.005", "ETB")).toThrow();
    expect(() => parseAmount("1e3", "ETB")).toThrow();
  });

  it("does not suffer float rounding (0.1 + 0.2)", () => {
    expect(parseAmount("0.1", "ETB") + parseAmount("0.2", "ETB")).toBe(parseAmount("0.3", "ETB"));
  });

  it("formats and serialises", () => {
    expect(toDecimalString(100_050n, "ETB")).toBe("1000.50");
    expect(formatMoney(500_000_000n, "ETB")).toBe("5,000,000.00 ETB");
    expect(formatMoney(25_500_000n, "EQUSD")).toBe("25.50 EQUSD");
  });

  it("computes the pot per round", () => {
    expect(potPerRound(100_000n, 5)).toBe(500_000n); // 5 x 1,000 ETB = 5,000 ETB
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
