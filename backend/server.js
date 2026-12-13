require("dotenv").config();
const http = require("http");
const cors = require("cors");
const express = require("express");
const pool = require("./config/db");
const initDb = require("./config/initDb");
const initializeSocket = require("./socket/socket");

const userRoutes = require("./routes/userRoutes");
const messageRoutes = require("./routes/messageRoutes");
const conversationRoutes = require("./routes/conversationRoutes");

const app = express();
const CLIENT_URL = process.env.CLIENT_URL || "http://localhost:5173";

app.use(cors({
    origin: CLIENT_URL,
}));
app.use(express.json({ limit: "2mb" }));
app.use((req, res, next) => {
    console.log("Incoming request:", req.method, req.url);
    next();
});

app.use("/api/users", userRoutes);
app.use("/api/conversations", conversationRoutes);
app.use("/api/conversations", messageRoutes);

app.get("/", (req, res) => {
    res.send("Chat API is running!");
});

app.get("/test-db", async (req, res) => {
    try {
        const result = await pool.query("SELECT NOW()");
        res.json({
            message: "Database connected successfully",
            time: result.rows[0].now,
        });
    } catch (error) {
        res.status(500).json({
            message: "Database connection failed",
        });
    }
});

const server = http.createServer(app);
const io = initializeSocket(server);
app.set("io", io);

const PORT = process.env.PORT || 5000;

initDb()
    .then(() => {
        server.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });
    })
    .catch((error) => {
        console.error("Failed to initialize database:", error);
        process.exit(1);
    });
