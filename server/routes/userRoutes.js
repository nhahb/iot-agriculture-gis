const express = require("express");
const router = express.Router();
const userControllers = require("../controllers/userControllers");
const {
  verifyJWT,
  createUserRateLimiter,
  writeApiLimiter,
} = require("../middlewares/middlewares");

const passwordLimiter = createUserRateLimiter({
  scope: "change-password",
  windowMs: 15 * 60 * 1000,
  max: 10,
  adminMultiplier: 1,
  message: "Quá nhiều lần thử đổi mật khẩu, vui lòng thử lại sau 15 phút",
});

router.get("/account", verifyJWT, userControllers.account);
router.get("/summary", verifyJWT, userControllers.summary);
router.get("/quota", verifyJWT, userControllers.quota);
router.post("/account", verifyJWT, writeApiLimiter, userControllers.updateAccount);
router.put("/account", verifyJWT, writeApiLimiter, userControllers.updateAccount);
router.patch(
  "/password",
  verifyJWT,
  passwordLimiter,
  userControllers.changePassword
);

module.exports = router;
