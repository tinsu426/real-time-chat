const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const pool = require("../config/db");

function initializeSocket(server) {
    const CLIENT_URL = process.env.CLIENT_URL || "http://localhost:5173";

    const io = new Server(server, {
        cors: {
            origin: CLIENT_URL,
        },
    });

    // Authenticate each socket connection and verify user exists
    io.use(async (socket, next) => {
        try {
            const token = socket.handshake.auth?.token;

            if (!token) {
                return next(new Error("Authentication required"));
            }

            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            const result = await pool.query(
                "SELECT id, username, profile_image FROM users WHERE id = $1",
                [decoded.id]
            );

            if (result.rows.length === 0) {
                return next(new Error("Invalid or expired token"));
            }

            socket.user = result.rows[0];
            next();
        } catch (error) {
            next(new Error("Invalid or expired token"));
        }
    });

    // Store online users: Map<userId, Set<socketId>>
    const onlineUsers = new Map();

    // Prune any socket IDs that are no longer live in Socket.IO
    const pruneStaleSockets = (uid) => {
        const sockets = onlineUsers.get(uid);
        if (!sockets) return 0;
        for (const sid of sockets) {
            if (!io.sockets.sockets.has(sid)) {
                sockets.delete(sid);
            }
        }
        if (sockets.size === 0) {
            onlineUsers.delete(uid);
            return 0;
        }
        return sockets.size;
    };

    io.on("connection", (socket) => {
        const userId = Number(socket.user.id);

        // Join personal room for reliable cross-conversation notifications
        socket.join(`user_${userId}`);

        if (!onlineUsers.has(userId)) {
            onlineUsers.set(userId, new Set());
        }

        pruneStaleSockets(userId);
        if (!onlineUsers.has(userId)) {
            onlineUsers.set(userId, new Set());
        }

        const userSockets = onlineUsers.get(userId);
        const wasOffline = userSockets.size === 0;
        userSockets.add(socket.id);

        // Prune all users before sending initial online_users snapshot
        for (const uid of Array.from(onlineUsers.keys())) {
            pruneStaleSockets(uid);
        }

        // Send full list of currently online users to this newly connected tab
        socket.emit("online_users", Array.from(onlineUsers.keys()));

        // Broadcast online status only when the user's first tab connects
        if (wasOffline) {
            io.emit("user_status", {
                userId,
                status: "online",
            });
            console.log("User online:", userId);
        }

        // Join a conversation room
        socket.on("join_conversation", async (rawConversationId) => {
            try {
                const conversationId = Number(rawConversationId);
                if (!Number.isSafeInteger(conversationId) || conversationId <= 0) {
                    return socket.emit("chat_error", {
                        message: "Invalid conversation ID",
                    });
                }

                const membership = await pool.query(
                    `SELECT 1 FROM conversation_members
                     WHERE conversation_id = $1 AND user_id = $2`,
                    [conversationId, userId]
                );

                if (membership.rows.length === 0) {
                    return socket.emit("chat_error", {
                        message: "You are not a member of this conversation",
                    });
                }

                socket.join(`conversation_${conversationId}`);
                socket.emit("joined_conversation", { conversationId });
            } catch (error) {
                console.error(error.message);
                socket.emit("chat_error", {
                    message: "Could not join conversation",
                });
            }
        });

        // Typing indicators
        socket.on("typing", ({ conversationId }) => {
            const convId = Number(conversationId);
            if (!Number.isSafeInteger(convId) || convId <= 0) return;
            socket.to(`conversation_${convId}`).emit("user_typing", {
                conversationId: convId,
                userId,
                username: socket.user.username,
            });
        });

        socket.on("stop_typing", ({ conversationId }) => {
            const convId = Number(conversationId);
            if (!Number.isSafeInteger(convId) || convId <= 0) return;
            socket.to(`conversation_${convId}`).emit("user_stop_typing", {
                conversationId: convId,
                userId,
            });
        });

        // Send and save a message (supports optional acknowledgement callback)
        socket.on("send_message", async (data, callback) => {
            const reply = (payload) => {
                if (typeof callback === "function") {
                    callback(payload);
                }
            };

            try {
                const conversationId = Number(data?.conversationId);
                const message = data?.message;

                if (
                    !Number.isSafeInteger(conversationId) ||
                    conversationId <= 0 ||
                    typeof message !== "string" ||
                    !message.trim() ||
                    message.trim().length > 5000
                ) {
                    const errorMsg = "Message must be between 1 and 5000 characters";
                    socket.emit("chat_error", { message: errorMsg });
                    return reply({ ok: false, error: errorMsg });
                }

                const membership = await pool.query(
                    `SELECT 1 FROM conversation_members
                     WHERE conversation_id = $1 AND user_id = $2`,
                    [conversationId, userId]
                );

                if (membership.rows.length === 0) {
                    const errorMsg = "You are not a member of this conversation";
                    socket.emit("chat_error", { message: errorMsg });
                    return reply({ ok: false, error: errorMsg });
                }

                const result = await pool.query(
                    `INSERT INTO messages (conversation_id, sender_id, message)
                     VALUES ($1, $2, $3)
                     RETURNING id, conversation_id, sender_id, message, created_at`,
                    [conversationId, userId, message.trim()]
                );

                const senderResult = await pool.query(
                    "SELECT username, profile_image FROM users WHERE id = $1",
                    [userId]
                );

                const savedMessage = {
                    ...result.rows[0],
                    sender_username: senderResult.rows[0]?.username || socket.user.username,
                    sender_profile_image: senderResult.rows[0]?.profile_image || null,
                };

                // Emit once to each member's personal room (covers all tabs and sidebars)
                const membersResult = await pool.query(
                    `SELECT user_id FROM conversation_members WHERE conversation_id = $1`,
                    [conversationId]
                );

                for (const row of membersResult.rows) {
                    io.to(`user_${row.user_id}`).emit("new_message", savedMessage);
                }

                reply({ ok: true, data: savedMessage });
            } catch (error) {
                console.error(error.message);
                const errorMsg = "Failed to send message";
                socket.emit("chat_error", { message: errorMsg });
                reply({ ok: false, error: errorMsg });
            }
        });

        // Handle socket disconnection
        socket.on("disconnect", () => {
            const sockets = onlineUsers.get(userId);

            if (sockets) {
                sockets.delete(socket.id);
                const remaining = pruneStaleSockets(userId);

                // Mark offline only when all tabs are disconnected
                if (remaining === 0) {
                    io.emit("user_status", {
                        userId,
                        status: "offline",
                    });
                    console.log("User offline:", userId);
                }
            }

            console.log("User disconnected:", userId);
        });
    });

    return io;
}

module.exports = initializeSocket;
