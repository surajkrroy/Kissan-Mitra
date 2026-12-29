
const express = require("express");
const {
  register,
  login,
  getMe,
  updateMe,
} = require("./auth.controller");
const review = require("../users/verification");
const { authenticate, allowRoles } = require("../../middleware/auth");

const router = express.Router();

router.use("/addresses", authenticate, allowRoles("buyer"), require("./addresses"));
router.use("/partner", authenticate, require("./partner"));
router.post("/register", register);
router.post("/login", login);
router.get("/me", authenticate, getMe);

router.patch("/me", authenticate, updateMe);

router.post("/farmer-verification", authenticate, allowRoles("farmer"),
  review.available, review.submit);

module.exports = router;
