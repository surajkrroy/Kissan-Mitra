
const express = require("express");
const {
  register,
  login,
  getMe,
  updateMe,
} = require("./auth.controller");
const { authenticate } = require("../../middleware/auth");

const router = express.Router();

router.post("/register", register);
router.post("/login", login);
router.get("/me", authenticate, getMe);

router.patch("/me", authenticate, updateMe);

module.exports = router;
