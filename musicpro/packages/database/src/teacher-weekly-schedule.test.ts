import assert from "node:assert/strict";
import test from "node:test";

import { incomingWeekBoundsIfDue, isoWeekdayInRome } from "./teacher-weekly-schedule";

test("incomingWeekBoundsIfDue: domenica 17 Roma", () => {
  const bounds = incomingWeekBoundsIfDue(
    new Date("2026-11-29T16:00:00.000Z"),
  );
  assert.ok(bounds);
  assert.equal(bounds.weekStart, "2026-11-30");
  assert.equal(bounds.weekEndInclusive, "2026-12-06");
  assert.equal(bounds.issueDate, "2026-11-29");
});

test("incomingWeekBoundsIfDue: domenica ma non alle 17", () => {
  assert.equal(
    incomingWeekBoundsIfDue(new Date("2026-11-29T10:00:00.000Z")),
    null,
  );
});

test("incomingWeekBoundsIfDue: non domenica", () => {
  assert.equal(
    incomingWeekBoundsIfDue(new Date("2026-11-30T16:00:00.000Z")),
    null,
  );
});

test("isoWeekdayInRome: domenica = 7", () => {
  assert.equal(isoWeekdayInRome(new Date("2026-11-29T12:00:00.000Z")), 7);
});