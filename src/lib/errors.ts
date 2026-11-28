import { ZodError } from "zod";

/**
 * Typed application errors. Messages are safe to show to users: they never
 * include stack traces, SQL, provider responses or secrets.
 */
export type AppErrorCode =
  | "UNAUTHENTICATED"
  | "NOT_FOUND"
  | "FORBIDDEN"
  | "VALIDATION"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "PROVIDER_ERROR"
  | "NOT_CONFIGURED";

const STATUS: Record<AppErrorCode, number> = {
  UNAUTHENTICATED: 401,
  NOT_FOUND: 404,
  FORBIDDEN: 403,
  VALIDATION: 400,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  PROVIDER_ERROR: 502,
  NOT_CONFIGURED: 503,
};

export class AppError extends Error {
  constructor(
    public readonly code: AppErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
  get status() {
    return STATUS[this.code];
  }
}

/** Convert any thrown value into a safe JSON Response. Unknown errors are logged, not leaked. */
export function errorResponse(err: unknown): Response {
  if (err instanceof AppError) {
    return Response.json({ error: err.message, code: err.code }, { status: err.status });
  }
  if (err instanceof ZodError) {
    return Response.json({ error: err.issues[0]?.message ?? "Invalid input.", code: "VALIDATION" }, { status: 400 });
  }
  console.error("[equb] unexpected error", err);
  return Response.json({ error: "Something went wrong. Please try again.", code: "INTERNAL" }, { status: 500 });
}

/** For server actions: return a serialisable result instead of throwing across the boundary. */
export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

export function actionError(err: unknown): { ok: false; error: string } {
  if (err instanceof AppError) return { ok: false, error: err.message };
  if (err instanceof ZodError) return { ok: false, error: err.issues[0]?.message ?? "Invalid input." };
  console.error("[equb] unexpected action error", err);
  return { ok: false, error: "Something went wrong. Please try again." };
}
