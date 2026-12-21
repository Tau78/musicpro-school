import assert from "node:assert/strict";
import test from "node:test";

import { lastMinuteDigestPublishAtUtc } from "./last-minute-digest-schedule.ts";

test("lastMinuteDigestPublishAtUtc prima del pranzo → 12:00 Roma", () => {
  const dayRome = "2026-12-21";
  const now = new Date("2026-12-21T09:00:00.000Z"); // 10:00 CET
  const at = lastMinuteDigestPublishAtUtc(dayRome, now);
  assert.equal(at, "2026-12-21T11:00:00.000Z");
});

test("lastMinuteDigestPublishAtUtc revisione dopo pranzo → tra ~2 min", () => {
  const dayRome = "2026-12-21";
  const now = new Date("2026-12-21T14:00:00.000Z"); // 15:00 CET
  const at = lastMinuteDigestPublishAtUtc(dayRome, now, { revision: true });
  assert.equal(at, "2026-12-21T14:02:00.000Z");
});

test("lastMinuteDigestPublishAtUtc prima accodatura dopo pranzo → mezzogiorno Roma (passato)", () => {
  const dayRome = "2026-12-21";
  const now = new Date("2026-12-21T14:00:00.000Z");
  const at = lastMinuteDigestPublishAtUtc(dayRome, now);
  assert.equal(at, "2026-12-21T11:00:00.000Z");
});