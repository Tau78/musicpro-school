import assert from "node:assert/strict";
import test from "node:test";

import {
  isLastMinuteDailyCronDue,
  romeHour,
} from "./daily-cron-schedule";

test("romeHour inverno: 11:00 UTC = 12:00 Roma", () => {
  assert.equal(romeHour(new Date("2026-12-22T11:00:00.000Z")), 12);
});

test("romeHour estate: 10:00 UTC = 12:00 Roma", () => {
  assert.equal(romeHour(new Date("2026-07-22T10:00:00.000Z")), 12);
});

test("cron giornaliero prima delle 12 Roma resta in attesa", () => {
  const beforeLunch = new Date("2026-12-22T10:59:00.000Z"); // 11:59 CET
  assert.equal(isLastMinuteDailyCronDue(beforeLunch, false), false);
});

test("cron giornaliero dalle 12 Roma è dovuto", () => {
  const lunch = new Date("2026-12-22T11:00:00.000Z"); // 12:00 CET
  assert.equal(isLastMinuteDailyCronDue(lunch, false), true);
});

test("force esegue anche prima delle 12 Roma", () => {
  const morning = new Date("2026-12-22T09:30:00.000Z");
  assert.equal(isLastMinuteDailyCronDue(morning, true), true);
});
