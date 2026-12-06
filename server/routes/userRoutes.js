const express = require("express");
const router = express.Router();
const userControllers = require("../controllers/userControllers");
const {
  verifyJWT,
  createRateLimiter,
} = require("../middlewares/middlewares");

const passwordLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Quá nhiều lần thử đổi mật khẩu, vui lòng thử lại sau 15 phút",
});

router.get("/account", verifyJWT, userControllers.account);
router.get("/summary", verifyJWT, userControllers.summary);
router.post("/account", verifyJWT, userControllers.updateAccount);
router.put("/account", verifyJWT, userControllers.updateAccount);
router.patch(
  "/password",
  verifyJWT,
  passwordLimiter,
  userControllers.changePassword
);

module.exports = router;
