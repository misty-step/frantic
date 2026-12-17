import { check } from "./public/round.js";

// The client supplies a time zone, never the clock. Preserve UTC for older clients.
export function calendar(zone = "UTC") {
  check(
    typeof zone === "string" && zone.length <= 64 && /^[A-Za-z][A-Za-z0-9_+./-]*$/.test(zone),
    "Check your device’s time zone.",
  );
  let format;
  try {
    format = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
  } catch {
    check(false, "Check your device’s time zone.");
  }
  const date = (ms) => {
    const parts = Object.fromEntries(format.formatToParts(ms).map((p) => [p.type, p.value]));
    return parts.year + "-" + parts.month + "-" + parts.day;
  };
  // Locate the next actual calendar boundary, including skipped or repeated hours.
  function midnight(now) {
    const day = date(now);
    let lo = Math.floor(now / 60000),
      hi = lo + 36 * 60;
    while (hi - lo > 1) {
      const mid = Math.floor((hi + lo) / 2);
      if (date(mid * 60000) === day) lo = mid;
      else hi = mid;
    }
    return hi * 60000;
  }
  return { date, midnight };
}
