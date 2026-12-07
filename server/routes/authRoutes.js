const express = require("express");
const router = express.Router();
const authControllers = require("../controllers/authControllers");
const { createRateLimiter } = require("../middlewares/middlewares");

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: "Quá nhiều lần thử đăng nhập/đăng ký, vui lòng thử lại sau 15 phút",
});

const refreshLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 60,
  message: "Quá nhiều yêu cầu làm mới phiên đăng nhập",
});

router.get("/register-config", authControllers.registerConfig);
router.post("/login", authLimiter, authControllers.login);
router.post("/logout", authControllers.logout);
router.post("/register", authLimiter, authControllers.register);
router.get("/refreshToken", refreshLimiter, authControllers.refreshToken);

module.exports = router;
