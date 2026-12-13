const express = require("express");
const {
    getuser,
    creatuser,
    loginUser,
    getProfile,
    updateProfile,
} = require("../controller/userController");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/profile", authMiddleware, getProfile);
router.put("/profile", authMiddleware, updateProfile);
router.get("/", authMiddleware, getuser);
router.post("/", creatuser);
router.post("/login", loginUser);

module.exports = router;
