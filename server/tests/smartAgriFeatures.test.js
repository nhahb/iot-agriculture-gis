const test = require("node:test");
const assert = require("node:assert/strict");
const { computePolygonCentroid } = require("../services/weather.service");
const { computeDryDownForecast } = require("../services/deviceHistory.service");
const { generateRandomCode } = require("../model/inviteCode.model");

test("Smart Agri Features: Weather Centroid, Dry-down Forecast & Invite Codes", async (t) => {
  await t.test("computes centroid of a GeoJSON Polygon accurately", () => {
    const poly = {
      type: "Polygon",
      coordinates: [
        [
          [105.8, 21.0],
          [105.9, 21.0],
          [105.9, 21.1],
          [105.8, 21.1],
        ],
      ],
    };
    const c = computePolygonCentroid(poly);
    assert.deepEqual(c, { lng: 105.85, lat: 21.05 });
  });

  await t.test("forecasts hours until threshold when soil moisture is drying", () => {
    // 3200 = 0%, 1300 = 100% -> 1% = 19 ADC units
    // 50% -> 2250, 45% -> 2345, 40% -> 2440 (-5% / giờ, threshold 30% => còn 2 giờ)
    const base = new Date("2026-12-10T06:00:00Z").getTime();
    const rows = [
      { time: new Date(base).toISOString(), avg_soil_adc: 2250 },
      { time: new Date(base + 3600_000).toISOString(), avg_soil_adc: 2345 },
      { time: new Date(base + 7200_000).toISOString(), avg_soil_adc: 2440 },
    ];
    const forecast = computeDryDownForecast(rows, 30);
    assert.equal(forecast.status, "drying");
    assert.equal(forecast.currentMoisture, 40);
    assert.equal(forecast.hoursUntilThreshold, 2);
  });

  await t.test("reports below_threshold immediately when latest moisture is already low", () => {
    const base = new Date("2026-12-10T06:00:00Z").getTime();
    const rows = [
      { time: new Date(base).toISOString(), avg_soil_adc: 2630 }, // 30%
      { time: new Date(base + 3600_000).toISOString(), avg_soil_adc: 2725 }, // 25%
      { time: new Date(base + 7200_000).toISOString(), avg_soil_adc: 2820 }, // 20%
    ];
    const forecast = computeDryDownForecast(rows, 30);
    assert.equal(forecast.status, "below_threshold");
    assert.equal(forecast.hoursUntilThreshold, 0);
  });

  await t.test("generates formatted AGRI-XXXXXXXX invite codes", () => {
    const code = generateRandomCode();
    assert.match(code, /^AGRI-[0-9A-F]{8}$/);
  });
});
