const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const {
  verifyJWT,
  verifyRole,
  securityHeaders,
  createRateLimiter,
  createUserRateLimiter,
} = require("../middlewares/middlewares");

const createMockRes = () => {
  const headers = {};
  const res = {
    statusCode: 200,
    body: null,
    headers,
    setHeader(key, value) {
      headers[key] = value;
    },
    sendStatus(code) {
      this.statusCode = code;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
};

describe("Auth, RBAC, Security & Rate-Limit Middlewares", () => {
  it("verifyJWT rejects missing token with 401", () => {
    const req = { headers: {} };
    const res = createMockRes();
    let nextCalled = false;

    verifyJWT(req, res, () => {
      nextCalled = true;
    });

    assert.equal(res.statusCode, 401);
    assert.equal(nextCalled, false);
  });

  it("verifyJWT accepts valid Bearer token and populates req.user", () => {
    process.env.ACCESS_TOKEN_SECRET = "unit_test_secret_key";
    const token = jwt.sign(
      { id: 42, role: "admin" },
      process.env.ACCESS_TOKEN_SECRET,
      { expiresIn: "5m" }
    );

    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = createMockRes();
    let nextCalled = false;

    verifyJWT(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(req.id, 42);
    assert.equal(req.role, "admin");
    assert.deepEqual(req.user, { id: 42, role: "admin" });
  });

  it("verifyRole blocks unauthorized role with 403 and allows matching role", () => {
    const adminOnly = verifyRole("admin");

    const userReq = { role: "user" };
    const userRes = createMockRes();
    let userNext = false;
    adminOnly(userReq, userRes, () => {
      userNext = true;
    });
    assert.equal(userRes.statusCode, 403);
    assert.equal(userNext, false);

    const adminReq = { role: "admin" };
    const adminRes = createMockRes();
    let adminNext = false;
    adminOnly(adminReq, adminRes, () => {
      adminNext = true;
    });
    assert.equal(adminNext, true);
  });

  it("securityHeaders sets standard hardening headers", () => {
    const res = createMockRes();
    let nextCalled = false;
    securityHeaders({}, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(res.headers["X-Content-Type-Options"], "nosniff");
    assert.equal(res.headers["X-Frame-Options"], "DENY");
  });

  it("createRateLimiter returns 429 when max requests exceeded", () => {
    const limiter = createRateLimiter({ windowMs: 60_000, max: 2 });
    const req = { ip: "203.0.113.10" };

    let allowed = 0;
    for (let i = 0; i < 2; i++) {
      const res = createMockRes();
      limiter(req, res, () => {
        allowed += 1;
      });
    }
    assert.equal(allowed, 2);

    const blockedRes = createMockRes();
    let thirdAllowed = false;
    limiter(req, blockedRes, () => {
      thirdAllowed = true;
    });
    assert.equal(thirdAllowed, false);
    assert.equal(blockedRes.statusCode, 429);
    assert.ok(blockedRes.headers["Retry-After"]);
  });

  it("createUserRateLimiter isolates limits per userId and grants admin multiplier", () => {
    const limiter = createUserRateLimiter({
      scope: "test-pump",
      windowMs: 60_000,
      max: 2,
      adminMultiplier: 2,
    });

    const user1Req = { id: 101, role: "user", ip: "1.1.1.1" };
    const user2Req = { id: 202, role: "user", ip: "1.1.1.1" }; // cùng IP nhưng khác userId
    const adminReq = { id: 999, role: "admin", ip: "1.1.1.1" };

    // User 1 dùng hết 2 lượt
    for (let i = 0; i < 2; i++) {
      let ok = false;
      limiter(user1Req, createMockRes(), () => {
        ok = true;
      });
      assert.equal(ok, true);
    }

    // Lượt thứ 3 của User 1 bị chặn 429
    const u1Blocked = createMockRes();
    let u1Third = false;
    limiter(user1Req, u1Blocked, () => {
      u1Third = true;
    });
    assert.equal(u1Third, false);
    assert.equal(u1Blocked.statusCode, 429);

    // User 2 (dù cùng IP) vẫn đi qua bình thường
    let u2Allowed = false;
    limiter(user2Req, createMockRes(), () => {
      u2Allowed = true;
    });
    assert.equal(u2Allowed, true);

    // Admin được gấp đôi (4 lượt)
    let adminAllowedCount = 0;
    for (let i = 0; i < 4; i++) {
      limiter(adminReq, createMockRes(), () => {
        adminAllowedCount += 1;
      });
    }
    assert.equal(adminAllowedCount, 4);
  });
});
