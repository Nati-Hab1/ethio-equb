/**
 * AI provider configuration: Google Gemini (free tier) via the Vercel AI SDK
 * `@ai-sdk/google` provider. The key (GOOGLE_GENERATIVE_AI_API_KEY) is read
 * server-side only. Billing is never enabled by this app.
 */
import "server-only";
import { google } from "@ai-sdk/google";

export const DEFAULT_AI_MODEL = "gemini-2.5-flash";

export function aiConfigured(): boolean {
  return !!process.env.GOOGLE_GENERATIVE_AI_API_KEY;
}

export function aiModelId(): string {
  return process.env.AI_MODEL || DEFAULT_AI_MODEL;
}

export function getModel() {
  return google(aiModelId());
}
