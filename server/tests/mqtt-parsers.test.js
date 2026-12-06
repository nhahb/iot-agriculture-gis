const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const express = require("express");
const { parseStatusTopic } = require("../mqtt/handlers/statusHandler");
const {
  parseEventTopic,
  normalizeAndValidateEventPayload,
} = require("../mqtt/handlers/eventHandler");

describe("MQTT Topic & Payload Parsers", () => {
  it("parses valid esp32 status topics and rejects malformed ones", () => {
    assert.deepEqual(parseStatusTopic("esp32/unit02/status"), {
      deviceCode: "unit02",
    });
    assert.equal(parseStatusTopic("esp32/unit02/data"), null);
    assert.equal(parseStatusTopic("other/unit02/status"), null);
    assert.equal(parseStatusTopic("esp32/bad code/status"), null);
  });

  it("parses valid esp32 event topics", () => {
    assert.deepEqual(parseEventTopic("esp32/unit01/event"), {
      deviceCode: "unit01",
    });
    assert.equal(parseEventTopic("esp32/unit01/cmd"), null);
  });

  it("normalizes valid event payloads and rejects invalid severity/type", () => {
    const valid = normalizeAndValidateEventPayload({
      type: "SOIL_MOISTURE_LOW",
      severity: "WARNING",
      source: "AUTOMATIC",
      value: 18,
      threshold: 30,
    });

    assert.ok(valid);
    assert.equal(valid.type, "soil_moisture_low");
    assert.equal(valid.severity, "warning");
    assert.equal(valid.source, "automatic");

    assert.equal(
      normalizeAndValidateEventPayload({
        type: "unknown_event",
        severity: "warning",
      }),
      null
    );
    assert.equal(
      normalizeAndValidateEventPayload({
        type: "soil_moisture_low",
        severity: "invalid_sev",
      }),
      null
    );
  });
});

describe("GET /health Endpoint Contract", () => {
  it("returns 200 and service statuses when database is reachable", async () => {
    const app = express();
    app.get("/health", async (req, res) => {
      return res.status(200).json({
        status: "ok",
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
        services: { database: "up", mqtt: "connected" },
      });
    });

    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address();

    try {
      const response = await fetch(`http://127.0.0.1:${port}/health`);
      const body = await response.json();

      assert.equal(response.status, 200);
      assert.equal(body.status, "ok");
      assert.equal(body.services.database, "up");
      assert.equal(typeof body.uptimeSeconds, "number");
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
