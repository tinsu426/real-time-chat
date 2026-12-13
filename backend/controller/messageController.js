const pool = require("../config/db");

const sendMessage = async (req, res) => {
    try {
        const conversationId = Number(req.params.id);
        const senderId = req.user.id;
        const { message } = req.body || {};

        if (!Number.isSafeInteger(conversationId) || conversationId <= 0) {
            return res.status(400).json({
                message: "Invalid conversation ID",
            });
        }

        if (
            typeof message !== "string" ||
            !message.trim() ||
            message.trim().length > 5000
        ) {
            return res.status(400).json({
                message: "Message must be between 1 and 5000 characters",
            });
        }

        const membership = await pool.query(
            `SELECT 1 FROM conversation_members
             WHERE conversation_id = $1 AND user_id = $2`,
            [conversationId, senderId]
        );

        if (membership.rows.length === 0) {
            return res.status(403).json({
                message: "You are not a member of this conversation",
            });
        }

        const result = await pool.query(
            `INSERT INTO messages (conversation_id, sender_id, message)
             VALUES ($1, $2, $3)
             RETURNING id, conversation_id, sender_id, message, created_at`,
            [conversationId, senderId, message.trim()]
        );

        const savedMessage = {
            ...result.rows[0],
            sender_username: req.user.username,
            sender_profile_image: req.user.profile_image || null,
        };

        // Emit to all members' personal rooms so sidebars and active chats update instantly
        const io = req.app.get("io");
        if (io) {
            const members = await pool.query(
                `SELECT user_id FROM conversation_members WHERE conversation_id = $1`,
                [conversationId]
            );
            for (const row of members.rows) {
                io.to(`user_${row.user_id}`).emit("new_message", savedMessage);
            }
        }

        res.status(201).json({
            message: "Message sent successfully",
            data: savedMessage,
        });
    } catch (error) {
        console.error(error.message);
        res.status(500).json({
            message: "Failed to send message",
        });
    }
};

const getMessages = async (req, res) => {
    try {
        const conversationId = Number(req.params.id);
        const userId = req.user.id;

        if (!Number.isSafeInteger(conversationId) || conversationId <= 0) {
            return res.status(400).json({
                message: "Invalid conversation ID",
            });
        }

        // Only conversation members can read messages
        const membership = await pool.query(
            `SELECT 1 FROM conversation_members
             WHERE conversation_id = $1 AND user_id = $2`,
            [conversationId, userId]
        );

        if (membership.rows.length === 0) {
            return res.status(403).json({
                message: "You are not a member of this conversation",
            });
        }

        const result = await pool.query(
            `SELECT m.id, m.conversation_id, m.sender_id,
                    u.username AS sender_username,
                    u.profile_image AS sender_profile_image,
                    m.message, m.created_at
             FROM messages m
             JOIN users u ON u.id = m.sender_id
             WHERE m.conversation_id = $1
             ORDER BY m.created_at ASC, m.id ASC`,
            [conversationId]
        );

        res.json(result.rows);
    } catch (error) {
        console.error(error.message);
        res.status(500).json({
            message: "Failed to retrieve messages",
        });
    }
};

module.exports = { sendMessage, getMessages };
