const express = require("express");
const router = express.Router();
const adminControllers = require("../controllers/adminControllers");
const { verifyJWT, verifyRole } = require("../middlewares/middlewares");

router.get(
  "/userList",
  verifyJWT,
  verifyRole("admin"),
  adminControllers.userList
);
router.patch(
  "/users/:userId/role",
  verifyJWT,
  verifyRole("admin"),
  adminControllers.updateUserRole
);
router.patch(
  "/users/:userId/status",
  verifyJWT,
  verifyRole("admin"),
  adminControllers.updateUserStatus
);
router.delete(
  "/users/:userId",
  verifyJWT,
  verifyRole("admin"),
  adminControllers.deleteUser
);
router.get(
  "/devices",
  verifyJWT,
  verifyRole("admin"),
  adminControllers.getAllDevicesAdmin
);
router.get(
  "/invite-codes",
  verifyJWT,
  verifyRole("admin"),
  adminControllers.listInviteCodes
);
router.post(
  "/invite-codes",
  verifyJWT,
  verifyRole("admin"),
  adminControllers.createInviteCode
);
router.delete(
  "/invite-codes/:id",
  verifyJWT,
  verifyRole("admin"),
  adminControllers.deleteInviteCode
);
router.get(
  "/audit-logs",
  verifyJWT,
  verifyRole("admin"),
  adminControllers.getAuditLogs
);

module.exports = router;
