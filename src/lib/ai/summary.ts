/**
 * AI summaries = deterministic facts + optional AI phrasing.
 *
 * 1. `collectFacts` computes plain-language facts from verified DB records.
 * 2. If Gemini is configured, the model rewrites ONLY those facts into a short
 *    summary (optionally in Amharic). It is told not to add numbers.
 * 3. Without a key (or if the AI call fails, e.g. free-tier quota used up), the
 *    facts are returned as a clearly labelled rule-based summary — this
 *    fallback is NOT presented as AI.
 *
 * Quota protection: summaries use the lighter model (separate free-tier quota
 * from chat) and are cached per (facts, language) for 6 hours per server
 * instance, so reloading a page doesn't call Gemini again unless the
 * underlying facts changed.
 */
import "server-only";
import { createHash } from "node:crypto";
import { generateText } from "ai";
import type { User } from "@/lib/db/schema";
import { getDashboard, getEqubDetail } from "@/lib/equb/queries";
import { formatMoney } from "@/lib/equb/money";
import { isOverdue, relativeDays } from "@/lib/equb/schedule";
import { aiConfigured, aiFallbackModelId, getSummaryModel } from "./model";

export type SummaryScope = { kind: "dashboard" } | { kind: "equb"; equbId: string };
export type SummaryResult = { source: "ai" | "rule-based"; model?: string; text: string; facts: string[] };

export async function collectFacts(user: User, scope: SummaryScope): Promise<string[]> {
  if (scope.kind === "equb") {
    const d = await getEqubDetail(scope.equbId, user);
    return [`Equb: "${d.equb.name.slice(0, 80)}" (Solana escrow).`, ...d.insights.map((i) => i.text)];
  }
  const d = await getDashboard(user);
  const facts: string[] = [
    `You are in ${d.activeCount} active Equb${d.activeCount === 1 ? "" : "s"}, ${d.openCount} forming and ${d.completedCount} completed.`,
    `Verified on-chain contributions so far: ${formatMoney(d.totals.EQUSD, "EQUSD")}.`,
  ];
  if (d.upcoming.length === 0) facts.push("You have no unpaid contributions in any current round.");
  for (const c of d.upcoming.slice(0, 4)) {
    facts.push(
      `${formatMoney(c.amount, c.currency)} for ${c.equbName.slice(0, 60)} (round ${c.roundNumber}) is ${isOverdue(c.dueDate, c.graceDays) ? "OVERDUE, it was due" : "due"} ${relativeDays(c.dueDate)}.`,
    );
  }
  const next = d.upcomingPayouts[0];
  if (next) facts.push(`Your next payout: ${formatMoney(next.expectedAmount, next.currency)} from ${next.equbName.slice(0, 60)} in round ${next.roundNumber}.`);
  return facts;
}

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const cache = new Map<string, { at: number; result: SummaryResult }>();

export async function summarize(user: User, scope: SummaryScope, language: "en" | "am" = "en"): Promise<SummaryResult> {
  const facts = await collectFacts(user, scope);
  if (!aiConfigured()) return { source: "rule-based", text: facts.join(" "), facts };
  // Cache key = the exact facts + language: any change in the data produces a new summary.
  const key = createHash("sha256").update(`${language}\n${facts.join("\n")}`).digest("hex");
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.result;
  try {
    const { text } = await generateText({
      model: getSummaryModel(),
      maxRetries: 0,
      instructions:
        "You write a 2-3 sentence friendly summary of a user's Equb savings status. Use ONLY the facts provided. " +
        "Do not add, change or compute any number, date or name. Do not give financial advice or judge any member. " +
        (language === "am" ? "Write in Amharic (አማርኛ); keep amounts and currency codes as given." : "Write in English."),
      prompt: `Facts (verified by the app):\n- ${facts.join("\n- ")}`,
      temperature: 0.2,
      maxOutputTokens: 300,
    });
    const result: SummaryResult = { source: "ai", model: aiFallbackModelId(), text: text.trim(), facts };
    cache.set(key, { at: Date.now(), result });
    return result;
  } catch (e) {
    console.error("[ai] summary failed, using rule-based fallback:", (e as Error).message?.slice(0, 200));
    return { source: "rule-based", text: facts.join(" "), facts };
  }
}
