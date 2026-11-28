/** Dates are stored UTC and displayed in Ethiopia's timezone by default. */
export const DISPLAY_TIMEZONE = "Africa/Addis_Ababa";

export function formatDate(d: Date | null | undefined, withTime = false) {
  if (!d) return "—";
  return d.toLocaleString("en-GB", {
    timeZone: DISPLAY_TIMEZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}
