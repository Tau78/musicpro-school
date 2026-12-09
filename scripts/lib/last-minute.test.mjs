import assert from "node:assert/strict";
import test from "node:test";

import {
  LAST_MINUTE_PHASE1_HOURS,
  LAST_MINUTE_PHASE2_HOURS,
  computeLastMinuteTotalPriceEur,
  defaultOperationalWeekSchedule,
  enrichAvailabilitySlots,
  isLastMinuteAnchorStart,
  isLastMinuteAnchorSlot,
  isLastMinuteDynamicSlot,
  isLastMinuteTailSlot,
  operationalBandEndMinutes,
  parseOperationalWeekScheduleJson,
} from "./last-minute.mjs";

test("parseOperationalWeekScheduleJson merges partial JSON with defaults", () => {
  const raw = JSON.stringify({
    fri: {
      enabled: true,
      bandStart: "19:00",
      bandEnd: "23:30",
      approvalMinHoursOperational: 0,
      autoConfirmMinHoursOperational: 0,
    },
    bad: { enabled: true },
  });

  const schedule = parseOperationalWeekScheduleJson(raw);
  assert.equal(schedule.mon.enabled, false);
  assert.equal(schedule.mon.bandStart, "18:00");
  assert.equal(schedule.fri.enabled, true);
  assert.equal(schedule.fri.bandStart, "19:00");
  assert.equal(schedule.fri.bandEnd, "23:30");
  assert.equal(schedule.bad, undefined);
});

test("parseOperationalWeekScheduleJson invalid JSON returns defaults", () => {
  const schedule = parseOperationalWeekScheduleJson("{not-json");
  const baseline = defaultOperationalWeekSchedule();
  assert.deepEqual(schedule, baseline);
});

test("enrichAvailabilitySlots phase1 badge when eligible", () => {
  const now = new Date("2026-10-25T12:00:00.000Z");
  const slots = [
    {
      startAt: "2026-10-26T18:00:00.000Z",
      endAt: "2026-10-26T20:00:00.000Z",
      label: "20:00",
      available: true,
      priceEur: 40,
    },
  ];
  const campaigns = [
    {
      id: "camp-1",
      room_id: "room-a",
      start_at: slots[0].startAt,
      end_at: slots[0].endAt,
      phase: "phase1",
    },
  ];

  const enriched = enrichAvailabilitySlots(slots, campaigns, true, now);
  assert.equal(enriched[0].lastMinute?.phase, 1);
  assert.equal(enriched[0].lastMinute?.campaignId, "camp-1");
  assert.equal(enriched[0].lastMinute?.finalPriceEur, 28);
});

test("enrichAvailabilitySlots matches campaign when Postgres uses +00:00 offset", () => {
  const now = new Date("2026-12-09T11:00:00.000Z");
  const slots = [
    {
      startAt: "2026-12-09T19:30:00.000Z",
      endAt: "2026-12-09T21:30:00.000Z",
      label: "20:30",
      available: true,
      priceEur: 26,
    },
  ];
  const campaigns = [
    {
      id: "camp-offset",
      room_id: "room-a",
      start_at: "2026-12-09T19:30:00+00:00",
      end_at: "2026-12-09T21:30:00+00:00",
      phase: "phase2",
    },
  ];

  const enriched = enrichAvailabilitySlots(slots, campaigns, true, now);
  assert.equal(enriched[0].lastMinute?.campaignId, "camp-offset");
  assert.equal(enriched[0].lastMinute?.phase, 2);
});

test("enrichAvailabilitySlots phase2 adds finalPriceEur when eligible", () => {
  const now = new Date("2026-10-26T04:00:00.000Z");
  const slots = [
    {
      startAt: "2026-10-26T18:00:00.000Z",
      endAt: "2026-10-26T20:00:00.000Z",
      label: "20:00",
      available: true,
      priceEur: 50,
    },
  ];
  const campaigns = [
    {
      id: "camp-2",
      start_at: slots[0].startAt,
      end_at: slots[0].endAt,
      phase: "phase2",
    },
  ];

  const enriched = enrichAvailabilitySlots(slots, campaigns, true, now);
  assert.equal(enriched[0].lastMinute?.phase, 2);
  assert.equal(enriched[0].lastMinute?.finalPriceEur, 35);
});

test("enrichAvailabilitySlots blacklisted member stays silent", () => {
  const now = new Date("2026-10-26T04:00:00.000Z");
  const slots = [
    {
      startAt: "2026-10-26T18:00:00.000Z",
      endAt: "2026-10-26T20:00:00.000Z",
      label: "20:00",
      available: true,
      priceEur: 50,
      lastMinute: { phase: 1 },
    },
  ];
  const campaigns = [
    {
      id: "camp-3",
      start_at: slots[0].startAt,
      end_at: slots[0].endAt,
      phase: "phase2",
    },
  ];

  const enriched = enrichAvailabilitySlots(slots, campaigns, false, now);
  assert.equal(enriched[0].lastMinute, undefined);
  assert.equal(enriched[0].priceEur, 50);
});

test("product constants phase1 48h and phase2 12h", () => {
  assert.equal(LAST_MINUTE_PHASE1_HOURS, 48);
  assert.equal(LAST_MINUTE_PHASE2_HOURS, 12);
});

test("isLastMinuteAnchorStart 20:00 and 22:00 yes, 21:00 no (band 20-24)", () => {
  const schedule = defaultOperationalWeekSchedule();
  schedule.mon = {
    enabled: true,
    bandStart: "20:00",
    bandEnd: "24:00",
    approvalMinHoursOperational: 0,
    autoConfirmMinHoursOperational: 0,
  };
  const at20 = "2026-10-26T19:00:00.000Z";
  const at21 = "2026-10-26T20:00:00.000Z";
  const at22 = "2026-10-26T21:00:00.000Z";
  assert.equal(isLastMinuteAnchorStart(at20, schedule, 120), true);
  assert.equal(isLastMinuteAnchorStart(at21, schedule, 120), false);
  assert.equal(isLastMinuteAnchorStart(at22, schedule, 120), true);
});

test("computeLastMinuteTotalPriceEur 3h = 2h scontate + 1h listino", () => {
  const total3h = 90;
  const priced = computeLastMinuteTotalPriceEur(total3h, 180, 120);
  const twoH = 60;
  const oneH = 30;
  const expected =
    Math.round((twoH * 0.7 + oneH) * 100) / 100;
  assert.equal(priced, expected);
});

test("enrich matches dynamic 21-23 when campaign aligns", () => {
  const now = new Date("2026-10-26T04:00:00.000Z");
  const schedule = defaultOperationalWeekSchedule();
  schedule.mon = {
    enabled: true,
    bandStart: "20:00",
    bandEnd: "24:00",
    approvalMinHoursOperational: 0,
    autoConfirmMinHoursOperational: 0,
  };
  const slot = {
    startAt: "2026-10-26T19:00:00.000Z",
    endAt: "2026-10-26T21:00:00.000Z",
    label: "21-23",
    available: true,
    priceEur: 50,
  };
  const campaigns = [
    {
      id: "camp-stagger",
      start_at: slot.startAt,
      end_at: slot.endAt,
      phase: "phase2",
    },
  ];
  const enriched = enrichAvailabilitySlots(
    [slot],
    campaigns,
    true,
    now,
    { operationalSchedule: schedule, anchorDurationMinutes: 120 },
  );
  assert.equal(enriched[0].lastMinute?.phase, 2);
  assert.equal(enriched[0].lastMinute?.campaignId, "camp-stagger");
});

test("operationalBandEndMinutes — 00:30 dopo bandStart serata", () => {
  assert.equal(operationalBandEndMinutes("00:30", "20:00"), 1470);
  assert.equal(operationalBandEndMinutes("24:00", "20:00"), 1440);
  assert.equal(operationalBandEndMinutes("23:30", "20:00"), 1410);
});

test("isLastMinuteTailSlot — 90 min fino a 00:30 in fascia 20–00:30", () => {
  const schedule = defaultOperationalWeekSchedule();
  schedule.wed = {
    enabled: true,
    bandStart: "20:00",
    bandEnd: "00:30",
    approvalMinHoursOperational: 0,
    autoConfirmMinHoursOperational: 0,
  };
  const start = "2026-12-09T22:00:00.000Z";
  const end = "2026-12-09T23:30:00.000Z";
  assert.equal(isLastMinuteTailSlot(start, end, schedule, 120), true);
  assert.equal(isLastMinuteDynamicSlot(start, end, schedule, 120), false);
});

test("enrich tail slot with proportional price on full gap", () => {
  const now = new Date("2026-12-09T11:00:00+01:00");
  const slot = {
    startAt: "2026-12-09T21:30:00.000Z",
    endAt: "2026-12-09T23:00:00.000Z",
    label: "22:30 – 00:00",
    available: true,
    priceEur: 45,
  };
  const campaigns = [
    {
      id: "camp-tail",
      room_id: "room-a",
      start_at: slot.startAt,
      end_at: slot.endAt,
      phase: "phase1",
    },
  ];
  const enriched = enrichAvailabilitySlots([slot], campaigns, true, now);
  assert.equal(enriched[0].lastMinute?.campaignId, "camp-tail");
  const expected = Math.round(45 * 0.7 * 100) / 100;
  assert.equal(enriched[0].lastMinute?.finalPriceEur, expected);
});

test("isLastMinuteDynamicSlot — buco 20:30 Roma fuori griglia 2h", () => {
  const schedule = defaultOperationalWeekSchedule();
  schedule.wed = {
    enabled: true,
    bandStart: "18:00",
    bandEnd: "24:00",
    approvalMinHoursOperational: 0,
    autoConfirmMinHoursOperational: 0,
  };
  const start = "2026-12-09T19:30:00+01:00";
  const end = "2026-12-09T21:30:00+01:00";
  assert.equal(isLastMinuteAnchorSlot(start, end, schedule, 120), false);
  assert.equal(isLastMinuteDynamicSlot(start, end, schedule, 120), true);
});
