const express = require("express");
const router = express.Router();
const fieldControllers = require("../controllers/fieldControllers");
const { verifyJWT, writeApiLimiter } = require("../middlewares/middlewares");

router.put("/:id", verifyJWT, writeApiLimiter, fieldControllers.updateField);
router.delete("/:id", verifyJWT, writeApiLimiter, fieldControllers.deleteField);
router.get("/", verifyJWT, fieldControllers.fields);
router.post("/", verifyJWT, writeApiLimiter, fieldControllers.createField);

module.exports = router;
