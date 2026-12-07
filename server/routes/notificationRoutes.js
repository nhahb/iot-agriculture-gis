const express = require("express");
const notificationController = require("../controllers/notificationControllers");
const { verifyJWT, writeApiLimiter } = require("../middlewares/middlewares");
const router = express.Router();

router.get("/", verifyJWT, notificationController.getNotifications);
router.patch(
  "/read-all",
  verifyJWT,
  writeApiLimiter,
  notificationController.markAllAsRead
);
router.patch(
  "/:notificationId/read",
  verifyJWT,
  writeApiLimiter,
  notificationController.markAsRead
);
router.delete(
  "/read",
  verifyJWT,
  writeApiLimiter,
  notificationController.deleteReadNotifications
);
router.delete(
  "/:notificationId",
  verifyJWT,
  writeApiLimiter,
  notificationController.deleteNotification
);

module.exports = router;
