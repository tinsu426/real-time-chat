const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const {
  createConversation,
  getConversations,
} = require("../controller/conversationController");

const router = express.Router();

router.post("/", authMiddleware, createConversation);
router.get("/", authMiddleware, getConversations);

module.exports = router;