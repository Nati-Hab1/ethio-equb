/** POST /api/ai/summary — { scope: "dashboard" } | { scope: "equb", equbId }, optional language "en" | "am". */
import { z } from "zod";
import { requireApiUser } from "@/lib/auth/session";
import { AppError, errorResponse } from "@/lib/errors";
import { rateLimit } from "@/lib/rate-limit";
import { summarize } from "@/lib/ai/summary";

const body = z.object({
  scope: z.enum(["dashboard", "equb"]),
  equbId: z.uuid().optional(),
  language: z.enum(["en", "am"]).default("en"),
});

export async function POST(req: Request) {
  try {
    const user = await requireApiUser();
    rateLimit(`ai-summary:${user.id}`, 15, 60_000);
    const parsed = body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new AppError("VALIDATION", "Invalid request.");
    const { scope, equbId, language } = parsed.data;
    if (scope === "equb" && !equbId) throw new AppError("VALIDATION", "equbId is required.");
    const result = await summarize(user, scope === "equb" ? { kind: "equb", equbId: equbId! } : { kind: "dashboard" }, language);
    return Response.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}
