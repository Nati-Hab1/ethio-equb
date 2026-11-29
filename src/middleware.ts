/**
 * Route protection (authentication gate). Authorization per Equb happens in
 * `src/lib/auth/authorization.ts` inside each server entry point.
 *
 * Public: landing page and Clerk sign-in/up. API routes are not redirected; they
 * return JSON 401s from their own `requireApiUser()` check.
 */
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isPublicRoute = createRouteMatcher([
  "/",
  "/sign-in(.*)",
  "/sign-up(.*)",
]);

export default clerkMiddleware(async (auth, req) => {
  if (isPublicRoute(req)) return;
  if (req.nextUrl.pathname.startsWith("/api/")) {
    // APIs return JSON 401 (handled in route handlers) instead of an HTML redirect.
    return;
  }
  await auth.protect();
});

export const config = {
  matcher: [
    // Skip Next.js internals and static files
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
