const express = require("express");
const notificationController = require("../controllers/notificationControllers");
const { verifyJWT } = require("../middlewares/middlewares");
const router = express.Router();

router.get("/", verifyJWT, notificationController.getNotifications);
router.patch("/read-all", verifyJWT, notificationController.markAllAsRead);
router.patch(
  "/:notificationId/read",
  verifyJWT,
  notificationController.markAsRead,
);
router.delete(
  "/read",
  verifyJWT,
  notificationController.deleteReadNotifications,
);
router.delete(
  "/:notificationId",
  verifyJWT,
  notificationController.deleteNotification,
);

module.exports = router;