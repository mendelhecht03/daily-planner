// Checks that the server's copy of the planner rules behaves like the app.
import test from "node:test";
import assert from "node:assert/strict";
import * as P from "../src/planner.js";

const routine = () => ({ base: [
  { id: "r0", s: 420, e: 480, a: "Workout", c: "x", n: "" },
  { id: "r1", s: 540, e: 720, a: "Deep work", c: "x", n: "Focus" },
  { id: "r2", s: 720, e: 780, a: "Lunch", c: "x", n: "" }
] });

test("adding a block inside another splits it for that day only", () => {
  const st = routine(), d = P.blankDay(), o = P.makeOps(st, d, true);
  o.carve(600, 660, null); const id = o.add({ s: 600, e: 660, a: "Dentist", c: "x" });
  const bs = P.eff(st.base, d, true).map(b => [b.a, b.s, b.e]);
  assert.deepEqual(bs, [["Workout", 420, 480], ["Deep work", 540, 600], ["Dentist", 600, 660], ["Deep work", 660, 720], ["Lunch", 720, 780]]);
  assert.equal(st.base.length, 3, "routine untouched");
  assert.ok(d.add.find(b => b.id === id));
  assert.equal(d.ov.r1.e, 600);
});

test("a block that covers others removes them", () => {
  const st = routine(), d = P.blankDay(), o = P.makeOps(st, d, true);
  o.carve(530, 790, null); o.add({ s: 530, e: 790, a: "Trip", c: "x" });
  assert.deepEqual(P.eff(st.base, d, true).map(b => b.a), ["Workout", "Trip"]);
  assert.deepEqual(d.ov.r1, { hide: true });
});

test("routine edits change the base, not the day", () => {
  const st = routine(), d = P.blankDay(), o = P.makeOps(st, d, false);
  o.carve(450, 560, "r0"); o.update("r0", { s: 450, e: 560 });
  assert.deepEqual(st.base.map(b => [b.id, b.s, b.e]), [["r0", 450, 560], ["r1", 560, 720], ["r2", 720, 780]]);
  assert.ok(P.isEmptyDay(d));
});

test("a day update equal to the routine leaves no override", () => {
  const st = routine(), d = P.blankDay(), o = P.makeOps(st, d, true);
  o.update("r2", { a: "Late lunch" }); assert.deepEqual(d.ov.r2, { a: "Late lunch" });
  o.update("r2", { a: "Lunch" }); assert.equal(d.ov.r2, undefined);
});

test("skip, pins and views", () => {
  const st = routine(), d = P.blankDay();
  d.pri[0] = { t: "Ship it", d: false, at: "r1" };
  P.makeOps(st, d, true).update("r1", { skip: true }); P.tidyPins(st.base, d);
  assert.equal(d.pri[0].at, "");
  const v = P.dayView("2026-12-04", st.base, d, new Date(2026, 11, 4, 12, 30));
  assert.equal(v.blocks.find(b => b.id === "r1").skipped, true);
  assert.equal(v.now.current_block, "r2");
  assert.equal(v.weekday, "Friday");
});

test("times and dates", () => {
  assert.equal(P.parseTime("07:15"), 435);
  assert.equal(P.parseTime("7:15 pm"), 1155);
  assert.equal(P.parseTime("12am"), 0);
  assert.equal(P.parseTime("24:00", { isEnd: true }), 1440);
  assert.equal(P.parseTime("00:00", { isEnd: true }), 1440);
  assert.throws(() => P.parseTime("25:00"));
  assert.throws(() => P.parseTime("soon"));
  const now = new Date(2026, 11, 31, 9);
  assert.equal(P.resolveDate("tomorrow", now), "2027-01-01");
  assert.equal(P.resolveDate(undefined, now), "2026-12-31");
  assert.throws(() => P.resolveDate("2026-02-30"));
});
