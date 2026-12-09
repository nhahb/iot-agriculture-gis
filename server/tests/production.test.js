const test = require("node:test");
const assert = require("node:assert/strict");
const {
  validateEnv,
  getQuotaLimits,
  getDeviceOfflineTimeoutMinutes,
} = require("../config/env");
const {
  isTelegramConfigured,
  formatTelegramMessage,
} = require("../services/telegram.service");

test("Production Config, Quota & Telegram Helpers", async (t) => {
  await t.test("validateEnv detects missing required variables", () => {
    const res = validateEnv({ DB_HOST: "localhost" });
    assert.equal(res.ok, false);
    assert.ok(res.missing.includes("ACCESS_TOKEN_SECRET"));
    assert.ok(res.missing.includes("MQTT_URL"));
  });

  await t.test("validateEnv passes when all required vars exist and warns on prod localhost", () => {
    const res = validateEnv({
      NODE_ENV: "production",
      ACCESS_TOKEN_SECRET: "a",
      REFRESH_TOKEN_SECRET: "b",
      DB_HOST: "db.aiven.io",
      DB_USER: "avnadmin",
      DB_NAME: "defaultdb",
      MQTT_URL: "mqtts://broker",
      CLIENT_ORIGIN: "http://localhost:5173",
    });
    assert.equal(res.ok, true);
    assert.ok(res.warnings.length >= 1);
  });

  await t.test("getQuotaLimits returns user defaults and 5x multiplier for admin", () => {
    const userQuota = getQuotaLimits("user");
    const adminQuota = getQuotaLimits("admin");

    assert.equal(userQuota.maxFields, 10);
    assert.equal(userQuota.maxDevices, 20);
    assert.equal(userQuota.maxSchedulesPerDevice, 12);
    assert.equal(adminQuota.maxFields, 50);
    assert.equal(adminQuota.maxDevices, 100);
    assert.ok(getDeviceOfflineTimeoutMinutes() >= 1);
  });

  await t.test("Telegram helper formats HTML safely and checks config", () => {
    assert.equal(isTelegramConfigured({}), false);
    assert.equal(
      isTelegramConfigured({ TELEGRAM_BOT_TOKEN: "t", TELEGRAM_CHAT_ID: "1" }),
      true
    );

    const formatted = formatTelegramMessage({
      severity: "critical",
      title: "Lỗi <DHT11>",
      deviceName: "ESP32_02",
      message: "Mất tín hiệu > 5 phút",
    });
    assert.ok(formatted.includes("&lt;DHT11&gt;"));
    assert.ok(formatted.includes("ESP32_02"));
  });
});
