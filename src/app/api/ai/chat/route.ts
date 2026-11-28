/**
 * POST /api/ai/chat — streaming Equb assistant (AI SDK 7 + Gemini).
 * Auth required. Read-only tools bound to the signed-in user. Rate limited.
 */
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from "ai";
import { requireApiUser } from "@/lib/auth/session";
import { AppError, errorResponse } from "@/lib/errors";
import { rateLimit } from "@/lib/rate-limit";
import { aiConfigured, getModel } from "@/lib/ai/model";
import { ASSISTANT_INSTRUCTIONS, buildAssistantTools } from "@/lib/ai/assistant";

export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const user = await requireApiUser();
    rateLimit(`ai:${user.id}`, 20, 60_000);
    if (!aiConfigured()) {
      throw new AppError("NOT_CONFIGURED", "The AI assistant is not configured (GOOGLE_GENERATIVE_AI_API_KEY).");
    }
    const { messages }: { messages: UIMessage[] } = await req.json();
    if (!Array.isArray(messages) || messages.length > 40) throw new AppError("VALIDATION", "Invalid conversation.");

    const result = streamText({
      model: getModel(),
      instructions: ASSISTANT_INSTRUCTIONS,
      messages: await convertToModelMessages(messages.slice(-20)),
      tools: buildAssistantTools(user),
      stopWhen: isStepCount(5),
      temperature: 0.3,
    });
    return createUIMessageStreamResponse({ stream: toUIMessageStream({ stream: result.stream }) });
  } catch (err) {
    return errorResponse(err);
  }
}
