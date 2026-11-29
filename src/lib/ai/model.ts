/**
 * AI provider configuration: Google Gemini (free tier) via the Vercel AI SDK
 * `@ai-sdk/google` provider. The key (GOOGLE_GENERATIVE_AI_API_KEY) is read
 * server-side only. Billing is never enabled by this app.
 *
 * Free-tier reality (verified 2026-11-29 with this project's key):
 *   - `gemini-2.5-flash` / `gemini-2.5-flash-lite` return 404 ("no longer
 *     available to new users").
 *   - `gemini-3.5-flash` works and calls tools well, but its free tier allows
 *     only ~20 requests/day. Each chat question uses 2-3 requests (tool steps).
 *   - `gemini-3.5-flash-lite` also works (incl. tool calling) and has its own
 *     separate free-tier quota.
 * Therefore: chat uses the primary model and automatically falls back to the
 * lite model when the primary is out of quota or unavailable; summaries use
 * the lite model directly (and are cached, see summary.ts). Both are
 * overridable with env vars, no code change needed if Google retires a model.
 */
import "server-only";
import { google } from "@ai-sdk/google";
import { wrapLanguageModel, type LanguageModelMiddleware } from "ai";

export const DEFAULT_AI_MODEL = "gemini-3.5-flash";
export const DEFAULT_AI_FALLBACK_MODEL = "gemini-3.5-flash-lite";

export function aiConfigured(): boolean {
  return !!process.env.GOOGLE_GENERATIVE_AI_API_KEY;
}

/** Primary chat model id. */
export function aiModelId(): string {
  return process.env.AI_MODEL || DEFAULT_AI_MODEL;
}

/** Fallback (and summary) model id. */
export function aiFallbackModelId(): string {
  return process.env.AI_FALLBACK_MODEL || DEFAULT_AI_FALLBACK_MODEL;
}

/** Quota exhausted (429), model retired (404) or provider overloaded (5xx) — worth trying another model. */
export function isRecoverableModelError(e: unknown): boolean {
  const err = e as { statusCode?: number; message?: string; lastError?: unknown };
  if (err?.lastError) return isRecoverableModelError(err.lastError);
  const status = err?.statusCode;
  if (status === 429 || status === 404 || (status !== undefined && status >= 500)) return true;
  return /quota|rate limit|RESOURCE_EXHAUSTED|no longer available|overloaded|UNAVAILABLE/i.test(String(err?.message ?? ""));
}

/** True when the error means the free-tier daily quota is used up. */
export function isQuotaError(e: unknown): boolean {
  const err = e as { statusCode?: number; message?: string; lastError?: unknown };
  if (err?.lastError) return isQuotaError(err.lastError);
  return err?.statusCode === 429 || /quota|RESOURCE_EXHAUSTED/i.test(String(err?.message ?? ""));
}

/**
 * Wraps the primary model so a recoverable error on the initial request is
 * retried once on the fallback model. Errors surface on the first HTTP call
 * (before any tokens stream), so the switch is invisible to the user.
 */
function fallbackMiddleware(fallbackId: string): LanguageModelMiddleware {
  const fallback = google(fallbackId);
  return {
    specificationVersion: "v4",
    wrapGenerate: async ({ doGenerate, params }) => {
      try {
        return await doGenerate();
      } catch (e) {
        if (!isRecoverableModelError(e)) throw e;
        console.warn(`[ai] primary model failed (${(e as Error).message?.slice(0, 80)}); using ${fallbackId}`);
        return fallback.doGenerate(params);
      }
    },
    wrapStream: async ({ doStream, params }) => {
      try {
        return await doStream();
      } catch (e) {
        if (!isRecoverableModelError(e)) throw e;
        console.warn(`[ai] primary model failed (${(e as Error).message?.slice(0, 80)}); using ${fallbackId}`);
        return fallback.doStream(params);
      }
    },
  };
}

/** Chat model: primary with automatic fallback. */
export function getModel() {
  const primary = aiModelId();
  const fallback = aiFallbackModelId();
  if (primary === fallback) return google(primary);
  return wrapLanguageModel({ model: google(primary), middleware: fallbackMiddleware(fallback) });
}

/** Summary model: the lighter model, so routine page loads don't consume the chat model's quota. */
export function getSummaryModel() {
  return google(aiFallbackModelId());
}
