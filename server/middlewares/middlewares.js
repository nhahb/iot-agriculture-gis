const jwt = require("jsonwebtoken");

const verifyJWT = (req, res, next) => {
  const authHeader = req.headers.authorization || req.headers.Authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    return res.sendStatus(401);
  }

  const token = authHeader.split(" ")[1];
  jwt.verify(token, process.env.ACCESS_TOKEN_SECRET, (err, decoded) => {
    if (err) {
      return res.sendStatus(403);
    }
    req.id = decoded.id;
    req.role = decoded.role;
    req.user = { id: decoded.id, role: decoded.role };
    next();
  });
};

const verifyRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req?.role || !allowedRoles.includes(req.role)) {
      return res.status(403).json({
        message: "Bạn không có quyền truy cập tài nguyên này",
      });
    }
    next();
  };
};

const securityHeaders = (req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-XSS-Protection", "0");
  next();
};

const createRateLimiter = ({
  windowMs = 15 * 60 * 1000,
  max = 20,
  message = "Quá nhiều yêu cầu, vui lòng thử lại sau ít phút",
  keyGenerator = null,
  adminMultiplier = 1,
} = {}) => {
  const hits = new Map();

  return (req, res, next) => {
    const now = Date.now();
    const key =
      typeof keyGenerator === "function"
        ? keyGenerator(req)
        : req.ip || req.socket?.remoteAddress || "unknown";

    const isAdmin = (req.role || req.user?.role) === "admin";
    const effectiveMax = isAdmin
      ? Math.max(max, Math.round(max * adminMultiplier))
      : max;

    const entry = hits.get(key);

    if (!entry || now > entry.resetAt) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      if (hits.size > 5000) {
        for (const [k, v] of hits.entries()) {
          if (now > v.resetAt) hits.delete(k);
        }
      }
      res.setHeader("X-RateLimit-Limit", String(effectiveMax));
      res.setHeader("X-RateLimit-Remaining", String(Math.max(0, effectiveMax - 1)));
      return next();
    }

    entry.count += 1;
    const remaining = Math.max(0, effectiveMax - entry.count);
    res.setHeader("X-RateLimit-Limit", String(effectiveMax));
    res.setHeader("X-RateLimit-Remaining", String(remaining));

    if (entry.count > effectiveMax) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((entry.resetAt - now) / 1000)
      );
      res.setHeader("Retry-After", String(retryAfterSeconds));
      return res.status(429).json({
        message,
        retryAfterSeconds,
      });
    }

    return next();
  };
};

const createUserRateLimiter = ({
  scope = "api",
  windowMs = 60 * 1000,
  max = 40,
  adminMultiplier = 2,
  message = "Bạn thao tác quá nhanh, vui lòng chờ một chút rồi thử lại",
} = {}) => {
  return createRateLimiter({
    windowMs,
    max,
    adminMultiplier,
    message,
    keyGenerator: (req) => {
      const userId = req.id ?? req.user?.id;
      if (userId !== undefined && userId !== null) {
        return `${scope}:user:${userId}`;
      }
      return `${scope}:ip:${req.ip || req.socket?.remoteAddress || "unknown"}`;
    },
  });
};

// Nhóm 1: Điều khiển phần cứng / MQTT (bơm, chế độ, ngưỡng) — 15 lệnh / phút / user
const mqttControlLimiter = createUserRateLimiter({
  scope: "mqtt-control",
  windowMs: 60 * 1000,
  max: 15,
  adminMultiplier: 2,
  message:
    "Bạn gửi quá nhiều lệnh điều khiển thiết bị (tối đa 15 lệnh/phút). Vui lòng chờ giây lát.",
});

// Nhóm 2: Thao tác ghi dữ liệu DB (tạo/sửa/xóa vườn, thiết bị, lịch tưới, thông báo, hồ sơ) — 40 lần / phút / user
const writeApiLimiter = createUserRateLimiter({
  scope: "write-api",
  windowMs: 60 * 1000,
  max: 40,
  adminMultiplier: 2,
  message:
    "Quá nhiều thao tác cập nhật dữ liệu (tối đa 40 lần/phút). Vui lòng thử lại sau ít phút.",
});

// Nhóm 3: Truy vấn lịch sử nặng (biểu đồ lịch sử, nhật ký bơm) — 60 lần / phút / user
const readApiLimiter = createUserRateLimiter({
  scope: "read-api",
  windowMs: 60 * 1000,
  max: 60,
  adminMultiplier: 2,
  message:
    "Quá nhiều yêu cầu tải dữ liệu lịch sử (tối đa 60 lần/phút). Vui lòng thử lại sau.",
});

module.exports = {
  verifyJWT,
  verifyRole,
  securityHeaders,
  createRateLimiter,
  createUserRateLimiter,
  mqttControlLimiter,
  writeApiLimiter,
  readApiLimiter,
};
