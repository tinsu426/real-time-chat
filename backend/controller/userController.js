const pool = require("../config/db");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATA_IMAGE_REGEX = /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const HTTP_URL_REGEX = /^https?:\/\/.+/i;

const isValidProfileImage = (value) => {
    if (value === null || value === "") return true;
    if (typeof value !== "string") return false;
    if (value.length > 700000) return false;
    return DATA_IMAGE_REGEX.test(value) || HTTP_URL_REGEX.test(value);
};

// Search / list users (protected, excludes current user and omits emails)
const getuser = async (req, res) => {
    try {
        const search = typeof req.query.search === "string"
            ? req.query.search.trim()
            : "";

        let result;
        if (search) {
            result = await pool.query(
                `SELECT id, username, profile_image, created_at
                 FROM users
                 WHERE id != $1 AND username ILIKE $2
                 ORDER BY username ASC, id ASC
                 LIMIT 50`,
                [req.user.id, `%${search}%`]
            );
        } else {
            result = await pool.query(
                `SELECT id, username, profile_image, created_at
                 FROM users
                 WHERE id != $1
                 ORDER BY username ASC, id ASC
                 LIMIT 100`,
                [req.user.id]
            );
        }

        res.json(result.rows);
    } catch (error) {
        console.error(error.message);
        res.status(500).json({ message: "Failed to get users" });
    }
};

const creatuser = async (req, res) => {
    try {
        const rawUsername = req.body?.username;
        const rawEmail = req.body?.email;
        const rawPassword = req.body?.password;

        if (
            typeof rawUsername !== "string" ||
            typeof rawEmail !== "string" ||
            typeof rawPassword !== "string"
        ) {
            return res.status(400).json({
                message: "Username, email, and password are required",
            });
        }

        const username = rawUsername.trim();
        const email = rawEmail.trim().toLowerCase();
        const password = rawPassword;

        if (username.length < 2 || username.length > 30) {
            return res.status(400).json({
                message: "Username must be between 2 and 30 characters",
            });
        }

        if (!EMAIL_REGEX.test(email)) {
            return res.status(400).json({
                message: "Please provide a valid email address",
            });
        }

        if (password.length < 6 || password.length > 128) {
            return res.status(400).json({
                message: "Password must be at least 6 characters long",
            });
        }

        const existing = await pool.query(
            "SELECT id FROM users WHERE LOWER(email) = LOWER($1)",
            [email]
        );
        if (existing.rows.length > 0) {
            return res.status(409).json({
                message: "Email already exists",
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const result = await pool.query(
            `INSERT INTO users (username, email, password)
             VALUES ($1, $2, $3)
             RETURNING id, username, email, profile_image, created_at`,
            [username, email, hashedPassword]
        );

        res.status(201).json({
            message: "User created successfully",
            user: result.rows[0],
        });
    } catch (error) {
        if (error.code === "23505") {
            return res.status(409).json({
                message: "Email already exists",
            });
        }

        console.error(error.message);
        res.status(500).json({ message: "Failed to create user" });
    }
};

const loginUser = async (req, res) => {
    try {
        const rawEmail = req.body?.email;
        const password = req.body?.password;

        if (
            typeof rawEmail !== "string" ||
            typeof password !== "string" ||
            !rawEmail.trim() ||
            !password
        ) {
            return res.status(400).json({
                message: "Email and password are required",
            });
        }

        const email = rawEmail.trim().toLowerCase();

        const result = await pool.query(
            "SELECT * FROM users WHERE LOWER(email) = LOWER($1)",
            [email]
        );

        const user = result.rows[0];
        if (!user) {
            return res.status(401).json({
                message: "Invalid email or password",
            });
        }

        const passwordMatch = await bcrypt.compare(password, user.password);
        if (!passwordMatch) {
            return res.status(401).json({
                message: "Invalid email or password",
            });
        }

        const token = jwt.sign(
            { id: user.id },
            process.env.JWT_SECRET,
            { expiresIn: "1d" }
        );

        res.json({
            message: "Login successful",
            token,
            user: {
                id: user.id,
                username: user.username,
                email: user.email,
                profile_image: user.profile_image,
                created_at: user.created_at,
            },
        });
    } catch (error) {
        console.error("LOGIN ERROR:", error);
        res.status(500).json({
            message: "Login failed",
        });
    }
};

const getProfile = async (req, res) => {
    try {
        const result = await pool.query(
            "SELECT id, username, email, profile_image, created_at FROM users WHERE id = $1",
            [req.user.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "User not found",
            });
        }

        res.json(result.rows[0]);
    } catch (error) {
        console.error(error.message);
        res.status(500).json({
            message: "Failed to get profile",
        });
    }
};

const updateProfile = async (req, res) => {
    try {
        const rawUsername = req.body?.username;
        const rawProfileImage = req.body?.profile_image;

        if (typeof rawUsername !== "string") {
            return res.status(400).json({
                message: "Username is required",
            });
        }

        const username = rawUsername.trim();
        if (username.length < 2 || username.length > 30) {
            return res.status(400).json({
                message: "Username must be between 2 and 30 characters",
            });
        }

        if (
            rawProfileImage !== undefined &&
            !isValidProfileImage(rawProfileImage)
        ) {
            return res.status(400).json({
                message: "Profile image must be a valid image URL or uploaded image under 500KB",
            });
        }

        const profileImage =
            rawProfileImage === undefined
                ? req.user.profile_image
                : rawProfileImage === ""
                    ? null
                    : rawProfileImage;

        const result = await pool.query(
            `UPDATE users
             SET username = $1, profile_image = $2
             WHERE id = $3
             RETURNING id, username, email, profile_image, created_at`,
            [username, profileImage, req.user.id]
        );

        res.json({
            message: "Profile updated successfully",
            user: result.rows[0],
        });
    } catch (error) {
        console.error("Update profile error:", error.message);
        res.status(500).json({
            message: "Failed to update profile",
        });
    }
};

module.exports = {
    getuser,
    creatuser,
    loginUser,
    getProfile,
    updateProfile,
};
