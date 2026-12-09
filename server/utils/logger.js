const crypto = require("crypto");

const isProd = () => process.env.NODE_ENV === "production";

const writeLog = (level, message, meta = {}) => {
  const timestamp = new Date().toISOString();

  if (isProd()) {
    const entry = {
      timestamp,
      level,
      message,
      ...meta,
    };
    const serialized = JSON.stringify(entry);
    if (level === "error") console.error(serialized);
    else if (level === "warn") console.warn(serialized);
    else console.log(serialized);
    return;
  }

  const metaStr =
    meta && Object.keys(meta).length > 0 ? ` ${JSON.stringify(meta)}` : "";
  const line = `[${timestamp}] ${level.toUpperCase()} ${message}${metaStr}`;
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
};

const logger = {
  info: (message, meta) => writeLog("info", message, meta),
  warn: (message, meta) => writeLog("warn", message, meta),
  error: (message, meta) => writeLog("error", message, meta),
};

const requestLoggerMiddleware = (req, res, next) => {
  const requestId =
    req.headers["x-request-id"] || crypto.randomBytes(6).toString("hex");
  req.requestId = String(requestId);
  res.setHeader("X-Request-Id", req.requestId);

  const startedAt = Date.now();
  res.on("finish", () => {
    const durationMs = Date.now() - startedAt;
    if (res.statusCode >= 500) {
      logger.error("HTTP request failed", {
        requestId: req.requestId,
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        durationMs,
        userId: req.id || null,
      });
    } else if (durationMs >= 1500) {
      logger.warn("Slow HTTP request", {
        requestId: req.requestId,
        method: req.method,
        path: req.originalUrl,
        status: res.statusCode,
        durationMs,
      });
    }
  });

  next();
};

const notFoundHandler = (req, res) => {
  return res.status(404).json({
    message: "Endpoint không tồn tại",
    requestId: req.requestId,
  });
};

// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  const statusCode =
    Number.isInteger(err?.statusCode) && err.statusCode >= 400
      ? err.statusCode
      : 500;

  logger.error("Unhandled server error", {
    requestId: req.requestId,
    method: req.method,
    path: req.originalUrl,
    statusCode,
    error: err?.message || "Unknown error",
    stack: isProd() ? undefined : err?.stack,
  });

  return res.status(statusCode).json({
    message:
      statusCode >= 500
        ? "Lỗi hệ thống, vui lòng thử lại sau"
        : err.message || "Yêu cầu không hợp lệ",
    requestId: req.requestId,
  });
};

module.exports = {
  logger,
  requestLoggerMiddleware,
  notFoundHandler,
  errorHandler,
};
