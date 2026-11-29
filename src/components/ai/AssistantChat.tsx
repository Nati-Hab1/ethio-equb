"use client";

import { useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { Bot, SendHorizonal, User, Wrench } from "lucide-react";
import { Badge } from "@/components/ui";
import MessageText from "./MessageText";

const SUGGESTIONS = [
  "When is my next contribution due?",
  "How many members have paid this round?",
  "Why hasn't the current round been paid out yet?",
  "Summarize my Equb activity.",
  "Who still has to pay this round?",
  "My budget is 200 EQUSD a month. Can I afford 25 EQUSD weekly?",
  "ዕቁብ እንዴት ይሰራል?",
  "የሚቀጥለው ክፍያዬ መቼ ነው?",
];

const TOOL_LABEL: Record<string, string> = {
  list_my_equbs: "Read your Equb list",
  get_equb_status: "Read Equb status",
  get_my_transactions: "Read your transactions",
  explain_transaction: "Look up transaction",
  budget_fit: "Calculated budget fit",
};

/** Streaming chat UI (AI SDK useChat). Tool calls are shown so users see what data was read. */
export default function AssistantChat({ model, fallbackModel }: { model: string; fallbackModel: string }) {
  // The route lives at /api/ai/chat (useChat's default would be /api/chat, which doesn't exist).
  const { messages, sendMessage, status, error } = useChat({ transport: new DefaultChatTransport({ api: "/api/ai/chat" }) });
  const [input, setInput] = useState("");
  const busy = status === "submitted" || status === "streaming";

  const send = (text: string) => {
    if (!text.trim() || busy) return;
    sendMessage({ text });
    setInput("");
  };

  return (
    <div className="card flex h-[calc(100vh-220px)] min-h-[30rem] flex-col">
      <div className="card-header">
        <h2 className="card-title inline-flex items-center gap-2"><Bot size={16} /> Equb assistant</h2>
        <span title={`Primary model ${model}; automatically falls back to ${fallbackModel} when the free-tier quota is used up.`}>
          <Badge tone="gold">AI · Gemini · read-only</Badge>
        </span>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto p-5" aria-live="polite" data-testid="chat-log">
        {messages.length === 0 && (
          <div>
            <p className="mt-0 text-[0.8125rem] text-[var(--eq-muted)]">Try one of these:</p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" className="btn btn-outline btn-sm" onClick={() => send(s)}>{s}</button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`flex gap-3 ${m.role === "user" ? "flex-row-reverse" : ""}`}>
            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${m.role === "user" ? "bg-[var(--eq-navy)] text-white" : "bg-[var(--eq-primary-soft)] text-[var(--eq-primary)]"}`} aria-hidden>
              {m.role === "user" ? <User size={14} /> : <Bot size={14} />}
            </span>
            <div className={`max-w-[80%] space-y-2 ${m.role === "user" ? "text-right" : ""}`}>
              {m.parts.map((part, i) => {
                if (part.type === "text") {
                  return (
                    <div key={i} className={`inline-block rounded-xl px-3.5 py-2.5 text-left text-[0.8125rem] leading-relaxed whitespace-pre-wrap ${m.role === "user" ? "bg-[var(--eq-navy)] text-white" : "bg-[#f4f2ec] text-[var(--eq-heading)]"}`}>
                      {m.role === "user" ? part.text : <MessageText text={part.text} />}
                    </div>
                  );
                }
                if (part.type.startsWith("tool-")) {
                  const name = part.type.slice(5);
                  return (
                    <div key={i} className="flex items-center gap-1.5 text-[0.6875rem] text-[var(--eq-muted)]">
                      <Wrench size={11} aria-hidden /> {TOOL_LABEL[name] ?? name}
                    </div>
                  );
                }
                return null;
              })}
            </div>
          </div>
        ))}
        {status === "submitted" && <p className="m-0 text-[0.75rem] text-[var(--eq-muted)]">Thinking…</p>}
        {error && <p role="alert" className="field-error">The assistant could not answer right now (the free AI quota may be used up for today). Please try again later.</p>}
      </div>
      <form
        className="flex gap-2 border-t border-[var(--eq-border)] p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <label htmlFor="chat-input" className="sr-only">Message</label>
        <input id="chat-input" className="input" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask about your Equbs… / ስለ ዕቁብዎ ይጠይቁ…" maxLength={1000} autoComplete="off" />
        <button type="submit" className="btn btn-primary" disabled={busy || !input.trim()} aria-label="Send"><SendHorizonal size={15} /></button>
      </form>
      <p className="m-0 px-4 pb-3 text-[0.6875rem] text-[var(--eq-muted)]">The assistant reads only your own Equb records and cannot make payments or change data. Not financial advice.</p>
    </div>
  );
}
