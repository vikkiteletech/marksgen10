"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const O = require("../opday.js");
const ist = s => Date.parse(s + "+05:30");

test("08:00 IST is the first instant of a planner day", () => {
  assert.equal(O.dayKey(ist("2026-12-01T07:59:59.999")), "2026-11-30");
  assert.equal(O.dayKey(ist("2026-12-01T08:00:00.000")), "2026-12-01");
});
test("midnight and the old 04:00 boundary no longer roll the day over", () => {
  assert.equal(O.dayKey(ist("2026-12-01T00:00:00")), "2026-11-30");
  assert.equal(O.dayKey(ist("2026-12-01T03:59:59")), "2026-11-30");
  assert.equal(O.dayKey(ist("2026-12-01T04:00:00")), "2026-11-30");
  assert.equal(O.dayKey(ist("2026-12-01T23:59:59")), "2026-12-01");
});
test("UTC instants are converted to IST first (browser timezone is irrelevant)", () => {
  assert.equal(O.dayKey(Date.parse("2026-11-30T22:30:00Z")), "2026-11-30"); // = 04:00 IST on 1 Dec
  assert.equal(O.dayKey(Date.parse("2026-12-01T02:30:00Z")), "2026-12-01"); // = 08:00 IST
  assert.equal(O.dayKey(Date.parse("2026-12-01T02:29:59Z")), "2026-11-30");
});
test("prep window is 04:00 to 07:59:59 IST", () => {
  assert.equal(O.prepOpen(ist("2026-12-01T03:59:59")), false);
  assert.equal(O.prepOpen(ist("2026-12-01T04:00:00")), true);
  assert.equal(O.prepOpen(ist("2026-12-01T07:59:59")), true);
  assert.equal(O.prepOpen(ist("2026-12-01T08:00:00")), false);
});
test("phase() reports the active day, the next day and the exact rollover instant", () => {
  const p = O.phase(ist("2026-12-01T05:15:00"));
  assert.equal(p.active, "2026-11-30"); assert.equal(p.next, "2026-12-01"); assert.equal(p.prepOpen, true);
  assert.equal(p.rolloverAt, ist("2026-12-01T08:00:00")); assert.equal(p.prepOpensAt, ist("2026-12-01T04:00:00"));
  assert.equal(p.msToRollover, 2 * 3600000 + 45 * 60000);
});
test("dayStartMs inverts dayKey", () => {
  for (const k of ["2026-12-01", "2027-02-17", "2028-02-29", "2026-12-31"]) {
    assert.equal(O.dayKey(O.dayStartMs(k)), k); assert.equal(O.dayKey(O.dayStartMs(k) - 1), O.addDays(k, -1));
  }
});
test("addDays crosses month/year/leap boundaries", () => {
  assert.equal(O.addDays("2026-12-31", 1), "2027-01-01"); assert.equal(O.addDays("2028-02-28", 1), "2028-02-29"); assert.equal(O.addDays("2027-03-01", -1), "2027-02-28");
});
test("open/closed/future classification used by the plan guard", () => {
  const now = ist("2026-12-01T10:00:00"); // active 2026-12-01, not in prep window
  assert.equal(O.isOpenDay("2026-12-01", now), true); assert.equal(O.isOpenDay("2026-12-02", now), false);
  assert.equal(O.isClosed("2026-11-30", now), true); assert.equal(O.isFuture("2026-12-02", now), true);
  const prep = ist("2026-12-02T06:00:00"); // active 2026-12-01, next may be prepared
  assert.equal(O.isOpenDay("2026-12-01", prep), true); assert.equal(O.isOpenDay("2026-12-02", prep), true); assert.equal(O.isOpenDay("2026-12-03", prep), false);
});
test("an all-nighter keeps the same planner day until 08:00", () => {
  const nights = ["2026-12-01T20:00", "2026-12-02T00:30", "2026-12-02T03:00", "2026-12-02T07:59:59"].map(s => O.dayKey(ist(s)));
  assert.deepEqual([...new Set(nights)], ["2026-12-01"]);
  assert.equal(O.dayKey(ist("2026-12-02T08:00:00")), "2026-12-02");
});
test("JavaScript and SQL agree: sample instants (expected values asserted identically in tests/sql/scenarios.sql)", () => {
  assert.equal(O.dayKey(ist("2026-12-01T07:59:59")), "2026-11-30");
  assert.equal(O.dayKey(ist("2026-12-01T08:00:00")), "2026-12-01");
  assert.equal(O.dayKey(ist("2026-12-01T00:00:00")), "2026-11-30");
  assert.equal(O.dayKey(Date.parse("2026-11-30T22:30:00Z")), "2026-11-30");
});
test("spanMinute maps clock minutes onto the 08:00-to-08:00 planner day", () => {
  assert.equal(O.spanMinute(8 * 60), 0); assert.equal(O.spanMinute(23 * 60), 15 * 60); assert.equal(O.spanMinute(2 * 60), 18 * 60); assert.equal(O.spanMinute(7 * 60 + 59), 23 * 60 + 59);
});
