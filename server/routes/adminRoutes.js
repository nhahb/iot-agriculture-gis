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

module.exports = router;
