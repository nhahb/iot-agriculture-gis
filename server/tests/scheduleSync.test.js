const test = require("node:test");
const assert = require("node:assert/strict");
const {
  getCurrentTimeAndDay,
  encodeDaysBitmask,
  buildCompactSchedulesPayload,
} = require("../services/irrigationControl.service");

test("Irrigation Schedule Timezone & LCU Sync Helpers", async (t) => {
  await t.test("converts UTC timestamp to Asia/Ho_Chi_Minh (UTC+7) across midnight", () => {
    // 2026-12-07T18:30:00Z (Monday UTC) -> 2026-12-08 01:30 (Tuesday UTC+7, isoDay=2)
    const utcDate = new Date("2026-12-07T18:30:00.000Z");
    const result = getCurrentTimeAndDay(utcDate, "Asia/Ho_Chi_Minh");

    assert.equal(result.hhmm, "01:30");
    assert.equal(result.isoDay, 2);
  });

  await t.test("encodes ISO daysOfWeek into 7-bit mask (Mon=bit0..Sun=bit6)", () => {
    assert.equal(encodeDaysBitmask([1, 2, 3, 4, 5, 6, 7]), 127);
    assert.equal(encodeDaysBitmask([1, 7]), 1 | 64);
    assert.equal(encodeDaysBitmask("2,4,6"), 2 | 8 | 32);
  });

  await t.test("builds compact LCU schedule payload with only enabled items", () => {
    const payload = buildCompactSchedulesPayload([
      {
        id: 10,
        startTime: "06:15",
        durationMinutes: 15,
        daysOfWeek: [1, 3, 5],
        isEnabled: true,
      },
      {
        id: 11,
        startTime: "18:00",
        durationMinutes: 20,
        daysOfWeek: [1, 2, 3, 4, 5, 6, 7],
        isEnabled: false,
      },
    ]);

    assert.equal(payload.length, 1);
    assert.deepEqual(payload[0], {
      id: 10,
      h: 6,
      m: 15,
      d: 15,
      days: 1 | 4 | 16,
    });
  });
});
