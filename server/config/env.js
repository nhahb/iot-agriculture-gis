const REQUIRED_ENV_VARS = [
  "ACCESS_TOKEN_SECRET",
  "REFRESH_TOKEN_SECRET",
  "DB_HOST",
  "DB_USER",
  "DB_NAME",
  "MQTT_URL",
];

const parsePositiveInt = (raw, fallback) => {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : fallback;
};

const getQuotaLimits = (role = "user") => {
  const baseFields = parsePositiveInt(process.env.MAX_FIELDS_PER_USER, 10);
  const baseDevices = parsePositiveInt(process.env.MAX_DEVICES_PER_USER, 20);
  const baseSchedulesPerDevice = parsePositiveInt(
    process.env.MAX_SCHEDULES_PER_DEVICE,
    12
  );

  const multiplier = role === "admin" ? 5 : 1;

  return {
    maxFields: baseFields * multiplier,
    maxDevices: baseDevices * multiplier,
    maxSchedulesPerDevice: baseSchedulesPerDevice,
  };
};

const getDeviceOfflineTimeoutMinutes = () =>
  parsePositiveInt(process.env.DEVICE_OFFLINE_TIMEOUT_MIN, 5);

const validateEnv = (env = process.env) => {
  const missing = REQUIRED_ENV_VARS.filter(
    (key) => !env[key] || String(env[key]).trim() === ""
  );

  const warnings = [];
  if (env.NODE_ENV === "production") {
    if (!env.CLIENT_ORIGIN || env.CLIENT_ORIGIN.includes("localhost")) {
      warnings.push(
        "CLIENT_ORIGIN is missing or still points to localhost in production"
      );
    }
    if (!env.REGISTER_INVITE_CODE) {
      warnings.push(
        "REGISTER_INVITE_CODE is not set — public registration is open"
      );
    }
  }

  return {
    ok: missing.length === 0,
    missing,
    warnings,
  };
};

module.exports = {
  REQUIRED_ENV_VARS,
  validateEnv,
  getQuotaLimits,
  getDeviceOfflineTimeoutMinutes,
};
