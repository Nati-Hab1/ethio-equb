# AI assistant

**Purpose.** Help members understand their own Equbs ("when is my next payment?", "who hasn't paid?", "ዕቁብ እንዴት ይሰራል?")
and explain Equb/blockchain concepts in plain English or Amharic — **without** giving the model any power to act.

Stack: Vercel AI SDK 7 (`streamText`, `generateText`, `tool`, `useChat` with `DefaultChatTransport`, `wrapLanguageModel`)
+ `@ai-sdk/google` (Gemini free tier).

**Models (verified 2026-11-29 with the project key):** chat uses `gemini-3.5-flash` and automatically falls back to
`gemini-3.5-flash-lite` when the primary is out of free-tier quota (~20 requests/day), retired (404) or overloaded;
summaries use `gemini-3.5-flash-lite` and are cached for 6 h per identical set of facts. Override with `AI_MODEL` /
`AI_FALLBACK_MODEL`. (`gemini-2.5-flash` and `gemini-2.5-flash-lite` now return 404 for new users.)

| File | Responsibility |
|---|---|
| [model.ts](model.ts) | provider/model config, quota-aware fallback middleware (`getModel`), `getSummaryModel` |
| [assistant.ts](assistant.ts) | system instructions + the 5 **read-only** tools, created per request and bound to the signed-in user |
| [context.ts](context.ts) | the only data the AI can see: minimised, formatted, user-scoped snapshots |
| [summary.ts](summary.ts) | deterministic facts → optional AI phrasing (EN/AM, cached) → labelled rule-based fallback |
| [../../app/api/ai/chat/route.ts](../../app/api/ai/chat/route.ts) | `POST /api/ai/chat` streaming (auth, 20 req/min) |
| [../../app/api/ai/summary/route.ts](../../app/api/ai/summary/route.ts) | `POST /api/ai/summary` |
| [../../components/ai/AssistantChat.tsx](../../components/ai/AssistantChat.tsx) | chat UI (posts to `/api/ai/chat`); shows which tool read data; renders a safe Markdown subset via `MessageText` (no HTML injection) |
| [../../components/ai/AiSummaryCard.tsx](../../components/ai/AiSummaryCard.tsx) | summary card with source badge |

## Data access

```mermaid
flowchart LR
  U[Signed-in user] -->|messages| R[/api/ai/chat/]
  R -->|requireApiUser| A[Clerk session → User]
  R --> M[Gemini]
  M -- tool call --> T{{read-only tools<br/>closed over User}}
  T --> Q[queries.ts / getEqubAccess<br/>same authorization as UI]
  Q --> DB[(Neon)]
  T -- minimised JSON<br/>amounts preformatted --> M
  M -->|streamed text| U
  X[[No tools for: pay, sign, release,<br/>join, edit, delete]] -.-> M
```

Tools: `list_my_equbs`, `get_equb_status(equbId)`, `get_my_transactions`, `explain_transaction(signature)`, `budget_fit(...)`.

## Safety rules

- **Cannot act**: no tool moves money, signs, releases payouts, or mutates any record; no wallet or key access.
- **User-scoped**: tools receive the server-resolved `User`; an Equb id from the model still passes `getEqubAccess`
  (non-member ⇒ "Equb not found."). Prompt injection can't widen access because access is decided in code.
- **Untrusted content**: Equb names/descriptions/rules are wrapped as `<<user_text>>…<</user_text>>` and the
  instructions forbid following them.
- **Minimised data**: other members by first name only; no emails or Clerk ids are sent.
  Solana signatures (public data) are included.
- **No invented numbers**: amounts/dates/statuses come from deterministic code (`insights.ts`, `budgetFit`); the model is told to quote, not compute.
- **No scoring**: instructions forbid trust/credit judgements of members.
- Summaries say whether they were written by **AI · model** or are **Rule-based**; the fallback is never presented as AI.

## Status

- **Working and tested with real Gemini** (2026-11-29): E2E test "AI assistant answers through the chat endpoint"
  passes; screenshots show tool use and correct answers in English and Amharic. The fallback was exercised for real:
  with the primary model's daily quota exhausted, the server logged `primary model failed (…quota…); using
  gemini-3.5-flash-lite` and the answer still arrived.
- Fixed on 2026-11-29: the chat UI previously posted to `/api/chat` (the SDK default) instead of `/api/ai/chat`, so
  every chat request returned 404; and the default model `gemini-2.5-flash` had been retired.
- Authorization and tool surface are tested without a model in [tests/integration/ai-access.test.ts](../../../tests/integration/ai-access.test.ts).

![Chat (English)](../../../docs/screenshots/ai-assistant/ai-chat-english.png)
![Chat (Amharic)](../../../docs/screenshots/ai-assistant/ai-chat-amharic.png)
![Summary card](../../../docs/screenshots/ai-assistant/equb-summary-card.png)

## Limitations

- No conversation persistence; last 20 messages are sent per request.
- Amharic answers were checked on one question (see screenshot); quality depends on the model.
- App rate limits are per server instance; Gemini free-tier quotas are per model per day. When both models are
  exhausted, chat shows a "quota may be used up" message and summaries use the labelled rule-based text.
- The summary cache is in-memory per server instance (cleared on restart/redeploy).
