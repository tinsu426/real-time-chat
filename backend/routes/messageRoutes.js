const express=require("express");
const authMiddleware=require("../middleware/authMiddleware");
const { sendMessage, getMessages }=require("../controller/messageController");
const router=express.Router();
router.post("/:id/messages", authMiddleware, sendMessage);
router.get("/:id/messages", authMiddleware, getMessages);

module.exports = router;