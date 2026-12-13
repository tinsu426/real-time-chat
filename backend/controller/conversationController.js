const pool = require("../config/db");

const CONVERSATION_QUERY = `
    SELECT
        c.id,
        c.created_at,
        COALESCE(c.is_group, FALSE) AS is_group,
        CASE
            WHEN COALESCE(c.is_group, FALSE) = TRUE AND NULLIF(TRIM(c.name), '') IS NOT NULL
                THEN TRIM(c.name)
            ELSE COALESCE(
                STRING_AGG(u.username, ', ' ORDER BY u.username),
                'Conversation'
            )
        END AS name,
        COALESCE(
            ARRAY_AGG(DISTINCT other_member.user_id)
            FILTER (WHERE other_member.user_id IS NOT NULL),
            '{}'::int[]
        ) AS user_ids,
        COALESCE(
            JSON_AGG(
                JSON_BUILD_OBJECT(
                    'id', u.id,
                    'username', u.username,
                    'profile_image', u.profile_image
                )
                ORDER BY u.username
            ) FILTER (WHERE u.id IS NOT NULL),
            '[]'::json
        ) AS members,
        last_msg.message AS last_message,
        last_msg.created_at AS last_message_at,
        last_msg.sender_id AS last_message_sender_id,
        last_msg.sender_username AS last_message_sender_username
    FROM conversations c
    JOIN conversation_members my_member
        ON c.id = my_member.conversation_id
        AND my_member.user_id = $1
    LEFT JOIN conversation_members other_member
        ON c.id = other_member.conversation_id
        AND other_member.user_id != $1
    LEFT JOIN users u
        ON other_member.user_id = u.id
    LEFT JOIN LATERAL (
        SELECT
            m.message,
            m.created_at,
            m.sender_id,
            su.username AS sender_username
        FROM messages m
        JOIN users su ON su.id = m.sender_id
        WHERE m.conversation_id = c.id
        ORDER BY m.created_at DESC, m.id DESC
        LIMIT 1
    ) last_msg ON TRUE
`;

const fetchConversationForUser = async (conversationId, userId) => {
    const result = await pool.query(
        `${CONVERSATION_QUERY}
         WHERE c.id = $2
         GROUP BY c.id, last_msg.message, last_msg.created_at, last_msg.sender_id, last_msg.sender_username`,
        [userId, conversationId]
    );
    return result.rows[0] || null;
};

// CREATE CONVERSATION
const createConversation = async (req, res) => {
    const { userIds, name } = req.body || {};
    const currentUserId = req.user.id;

    // Validate the user IDs
    if (
        !Array.isArray(userIds) ||
        userIds.length === 0 ||
        !userIds.every((id) => Number.isInteger(id) && id > 0) ||
        userIds.includes(currentUserId) ||
        new Set(userIds).size !== userIds.length
    ) {
        return res.status(400).json({
            message: "Provide valid IDs for other users",
        });
    }

    const isGroup = userIds.length > 1;
    const trimmedName = typeof name === "string" ? name.trim().slice(0, 100) : "";

    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        const allUserIds = [currentUserId, ...userIds];

        // Check whether all users exist
        const usersResult = await client.query(
            "SELECT id FROM users WHERE id = ANY($1::int[])",
            [allUserIds]
        );

        if (usersResult.rows.length !== allUserIds.length) {
            await client.query("ROLLBACK");
            return res.status(404).json({
                message: "One or more users were not found",
            });
        }

        // Reuse existing one-to-one conversation if present
        if (!isGroup) {
            const existingConversation = await client.query(
                `SELECT c.id
                 FROM conversations c
                 JOIN conversation_members cm
                   ON c.id = cm.conversation_id
                 WHERE COALESCE(c.is_group, FALSE) = FALSE
                 GROUP BY c.id
                 HAVING COUNT(*) = 2
                    AND COUNT(*) FILTER (
                        WHERE cm.user_id = ANY($1::int[])
                    ) = 2`,
                [allUserIds]
            );

            if (existingConversation.rows.length > 0) {
                await client.query("COMMIT");
                const fullConversation = await fetchConversationForUser(
                    existingConversation.rows[0].id,
                    currentUserId
                );
                return res.status(200).json({
                    message: "Conversation already exists",
                    conversation: fullConversation,
                });
            }
        }

        // Create a new conversation
        const conversationResult = await client.query(
            `INSERT INTO conversations (name, is_group)
             VALUES ($1, $2)
             RETURNING *`,
            [isGroup && trimmedName ? trimmedName : null, isGroup]
        );

        const conversationId = conversationResult.rows[0].id;

        // Add users to the conversation
        for (const memberId of allUserIds) {
            await client.query(
                `INSERT INTO conversation_members (conversation_id, user_id)
                 VALUES ($1, $2)`,
                [conversationId, memberId]
            );
        }

        await client.query("COMMIT");

        const fullConversation = await fetchConversationForUser(
            conversationId,
            currentUserId
        );

        // Notify other members in real time
        const io = req.app.get("io");
        if (io) {
            for (const memberId of allUserIds) {
                const memberConv =
                    memberId === currentUserId
                        ? fullConversation
                        : await fetchConversationForUser(conversationId, memberId);
                if (memberConv) {
                    io.to(`user_${memberId}`).emit("conversation_created", memberConv);
                }
            }
        }

        return res.status(201).json({
            message: "Conversation created successfully",
            conversation: fullConversation,
            userIds: allUserIds,
        });
    } catch (error) {
        await client.query("ROLLBACK");
        console.error(error.message);
        return res.status(500).json({
            message: "Failed to create conversation",
        });
    } finally {
        client.release();
    }
};

// GET CONVERSATIONS
const getConversations = async (req, res) => {
    try {
        const userId = req.user.id;

        const result = await pool.query(
            `${CONVERSATION_QUERY}
             GROUP BY c.id, last_msg.message, last_msg.created_at, last_msg.sender_id, last_msg.sender_username
             ORDER BY COALESCE(last_msg.created_at, c.created_at) DESC, c.id DESC`,
            [userId]
        );

        res.status(200).json({
            conversations: result.rows,
        });
    } catch (error) {
        console.error("Get conversations error:", error.message);
        res.status(500).json({
            message: "Failed to get conversations",
        });
    }
};

module.exports = {
    createConversation,
    getConversations,
    fetchConversationForUser,
};
