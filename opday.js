/* ConceptHub operational planner day (single source of truth for JavaScript).
   Formula (identical to SQL public.planner_op_day):
       planner_day(t) = date( t  in Asia/Kolkata  minus 8 hours )
   08:00:00 IST is the first instant of a planner day. 04:00-07:59:59 IST is the "prep window": the NEXT day's plan may be created.
   India has no daylight-saving time, so IST is a fixed UTC+05:30 offset and no Intl/timezone database is needed. */
(function (root) {
"use strict";
const IST_MS = 330 * 60000, H = 3600000, DAY = 86400000, ROLLOVER_H = 8, PREP_H = 4;
const pad = n => String(n).padStart(2, "0");
const fmt = d => d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
const O = {
  ROLLOVER_HOUR: ROLLOVER_H, PREP_HOUR: PREP_H,
  /* ms (UTC epoch) -> "YYYY-MM-DD" planner day key */
  dayKey(ms) { return fmt(new Date(Number(ms) + IST_MS - ROLLOVER_H * H)); },
  /* "YYYY-MM-DD" -> epoch ms of that planner day's first instant (08:00 IST) */
  dayStartMs(key) { const [y, m, d] = String(key).split("-").map(Number); return Date.UTC(y, m - 1, d, ROLLOVER_H, 0, 0) - IST_MS; },
  addDays(key, n) { const [y, m, d] = String(key).split("-").map(Number); return fmt(new Date(Date.UTC(y, m - 1, d + n))); },
  /* calendar date (IST) of an instant, used only for display such as "Tue 2 Dec" */
  istDate(ms) { return fmt(new Date(Number(ms) + IST_MS)); },
  istMinutes(ms) { const d = new Date(Number(ms) + IST_MS); return d.getUTCHours() * 60 + d.getUTCMinutes(); },
  prepOpen(ms) { const m = O.istMinutes(ms); return m >= PREP_H * 60 && m < ROLLOVER_H * 60; },
  phase(ms) {
    const active = O.dayKey(ms), next = O.addDays(active, 1), rollover = O.dayStartMs(next);
    return { active, next, prepOpen: O.prepOpen(ms), rolloverAt: rollover, prepOpensAt: rollover - (ROLLOVER_H - PREP_H) * H, msToRollover: rollover - Number(ms) };
  },
  /* may a plan for `day` be created / edited right now? */
  isOpenDay(day, ms) { const p = O.phase(ms); return day === p.active || (day === p.next && p.prepOpen); },
  /* a day is finished once the active day has moved past it */
  isClosed(day, ms) { return day < O.dayKey(ms); },
  /* a later day is a read-only preview */
  isFuture(day, ms) { return day > O.dayKey(ms); },
  /* minute-of-day inside the planner day's 24h span, 0 = 08:00 IST. Calendar uses this so a task at 02:00 IST belongs to the previous planner day. */
  spanMinute(istMin) { return (istMin - ROLLOVER_H * 60 + 1440) % 1440; }
};
if (typeof module !== "undefined" && module.exports) module.exports = O; else root.OPDAY = O;
})(typeof window !== "undefined" ? window : globalThis);
