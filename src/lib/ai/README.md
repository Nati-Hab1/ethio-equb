# AI assistant

**Purpose.** Help members understand their own Equbs ("when is my next payment?", "who hasn't paid?", "ዕቁብ እንዴት ይሰራል?")
and explain Equb/blockchain concepts in plain English or Amharic — **without** giving the model any power to act.

Stack: Vercel AI SDK 7 (`streamText`, `generateText`, `tool`, `useChat`) + `@ai-sdk/google` (Gemini free tier, default
model `gemini-2.5-flash`, override with `AI_MODEL`).

| File | Responsibility |
|---|---|
| [model.ts](model.ts) | provider/model config, `aiConfigured()` |
| [assistant.ts](assistant.ts) | system instructions + the 5 **read-only** tools, created per request and bound to the signed-in user |
| [context.ts](context.ts) | the only data the AI can see: minimised, formatted, user-scoped snapshots |
| [summary.ts](summary.ts) | deterministic facts → optional AI phrasing (EN/AM) → labelled rule-based fallback |
| [../../app/api/ai/chat/route.ts](../../app/api/ai/chat/route.ts) | `POST /api/ai/chat` streaming (auth, 20 req/min) |
| [../../app/api/ai/summary/route.ts](../../app/api/ai/summary/route.ts) | `POST /api/ai/summary` |
| [../../components/ai/AssistantChat.tsx](../../components/ai/AssistantChat.tsx) | chat UI; shows which tool read data |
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
- **Minimised data**: other members by first name only; no emails, Clerk ids, Chapa refs or checkout URLs are sent.
  Solana signatures (public data) are included.
- **No invented numbers**: amounts/dates/statuses come from deterministic code (`insights.ts`, `budgetFit`); the model is told to quote, not compute.
- **No scoring**: instructions forbid trust/credit judgements of members.
- Summaries say whether they were written by **AI · model** or are **Rule-based**; the fallback is never presented as AI.

## Status

- Implemented and type-checked; authorization and tool surface **tested without a model** ([tests/integration/ai-access.test.ts](../../../tests/integration/ai-access.test.ts)).
- **Gemini responses not yet tested**: `GOOGLE_GENERATIVE_AI_API_KEY` was not provided. The chat page shows a
  "not configured" notice and summaries use the labelled rule-based fallback (see screenshots).

![Summary card](../../../docs/screenshots/ai-assistant/equb-summary-card.png)

## Limitations

- No conversation persistence; last 20 messages are sent per request.
- Amharic quality depends on the model; untested without a key.
- Rate limits are per server instance.
