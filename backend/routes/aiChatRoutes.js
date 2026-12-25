const express = require("express");
const router = express.Router();

const {authenticate} = require("../middleware/authMiddleware");

const { allowAIChat } = require("../middleware/aiChatAccessMiddleware");

const {sendMessage} = require("../controllers/aiChatController");

console.log("authenticate:", typeof authenticate);
console.log("allowAIChat:", typeof allowAIChat);
console.log("sendMessage:", typeof sendMessage);

router.post(
    "/",
    authenticate,
    allowAIChat,
    sendMessage
);

module.exports = router
