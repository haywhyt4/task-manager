import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import db from "./db.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import authenticateToken from "./authMiddleware.js";
import rateLimit from "express-rate-limit";
import { randomInt, createHmac } from "crypto";

dotenv.config();

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        error: "Too many login attempts. Please try again after 15 minutes."
    }
});

const registerLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        error: "Too many registration attempts. Please try again after 15 minutes."
    }
});

const emailChangeLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        error: "Too many email-change requests. Please try again after 15 minutes."
    }
});

const passwordChangeLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        error: "Too many password-change attempts. Please try again after 15 minutes."
    }
});

const resendLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 3,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        error: "Too many verification requests. Please try again after 15 minutes."
    }
});

const verifyEmailLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        error: "Too many verification attempts. Please try again after 15 minutes."
    }
});

const verifyEmailChangeLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        error: "Too many email-change verification attempts. Please try again after 15 minutes."
    }
});

function generateVerificationCode() {
    return randomInt(100000, 1000000).toString();
}

function hashVerificationCode(code) {
    return createHmac("sha256", process.env.VERIFICATION_SECRET)
        .update(code)
        .digest("hex");
}

function getVerificationExpiry() {
    return new Date(Date.now() + 10 * 60 * 1000);
}

function isValidDueDate(value) {
    if (value === undefined || value === null || value === "") {
        return true;
    }

    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

    const parsed = new Date(`${value}T00:00:00.000Z`);

    return !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === value;
}

async function sendVerificationEmail(
    email,
    code,
    subject = "Verify Your Task Manager Account"
) {
    if (!process.env.EMAIL_SERVICE_URL || !process.env.EMAIL_API_SECRET) {
        throw new Error("Email service is not configured.");
    }

    const response = await fetch(process.env.EMAIL_SERVICE_URL, {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            token: process.env.EMAIL_API_SECRET,
            email,
            code,
            subject
        }),
        signal: AbortSignal.timeout(15000)
    });

    let result;

    try {
        result = await response.json();
    } catch {
        throw new Error("Email service returned an invalid response.");
    }

    if (!response.ok || !result?.success) {
        console.error("Google Apps Script email service returned an error.");
        throw new Error(
            result?.message || "Unable to send verification email."
        );
    }

    console.log("Verification email sent successfully.");
}

const app = express();

app.set("trust proxy", 1);
const PORT = process.env.PORT || 5001;

const allowedOrigins = [
    "http://localhost:5173",
    process.env.FRONTEND_URL
].filter(Boolean);

app.use(cors({
    origin: allowedOrigins
}));

app.use(express.json({ limit: "10kb" }));

app.use((req, res, next) => {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
        req.body = {};
    }
    next();
});

// Test route
app.get("/", (req, res) => {
    res.send("Task Manager API is running!");
});

// Test PostgreSQL connection
app.get("/test-db", async (req, res) => {
    try {
        const result = await db.query("SELECT NOW()");
        res.json({
            message: "Database connected successfully!",
            time: result.rows[0].now
        });
    } catch (error) {
        console.error("Database connection error:", error);
        res.status(500).json({
            error: "Database connection failed"
        });
    }
});

// User registration
app.post("/register", registerLimiter, async (req, res) => {
    try {
        const name = typeof req.body.name === "string"
            ? req.body.name.trim()
            : "";

        const email = typeof req.body.email === "string"
            ? req.body.email.trim().toLowerCase()
            : "";

        const password = typeof req.body.password === "string"
            ? req.body.password
            : "";

        if (!name || !email || !password) {
            return res.status(400).json({
                error: "Please provide your name, email and password."
            });
        }

        if (name.length > 100) {
            return res.status(400).json({
                error: "Name cannot exceed 100 characters."
            });
        }

        if (Buffer.byteLength(password, "utf8") > 72) {
            return res.status(400).json({
                error: "Password must not exceed 72 bytes."
            });
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailRegex.test(email)) {
            return res.status(400).json({
                error: "Please provide a valid email address."
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                error: "Password must be at least 8 characters long."
            });
        }

        const passwordChecks = [
            /[A-Z]/.test(password),
            /[a-z]/.test(password),
            /[0-9]/.test(password),
            /[^A-Za-z0-9]/.test(password),
            password.length >= 8
        ];

        const passwordScore = passwordChecks.filter(Boolean).length;

        if (passwordScore < 3) {
            return res.status(400).json({
                error: "Password is too weak. Use a combination of uppercase letters, lowercase letters, numbers and special characters."
            });
        }

        const existingUser = await db.query(
            "SELECT id FROM users WHERE email = $1",
            [email]
        );

        if (existingUser.rows.length > 0) {
            return res.status(409).json({
                error: "Email already registered."
            });
        }

        const verificationCode = generateVerificationCode();
        const verificationExpiry = getVerificationExpiry();
        const hashedVerificationCode = hashVerificationCode(verificationCode);

        const hashedPassword = await bcrypt.hash(password, 10);

        const result = await db.query(
            `INSERT INTO users
             (name, email, password_hash, verification_code, verification_expires_at)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING id, name, email`,
            [name, email, hashedPassword, hashedVerificationCode, verificationExpiry]
        );

        await sendVerificationEmail(email, verificationCode);

        res.status(201).json({
            message: "Registration successful! Please check your email for your verification code.",
            user: result.rows[0]
        });

    } catch (error) {
        console.error("Registration error:", error);

        if (error.code === "23505") {
            return res.status(409).json({
                error: "Email already registered."
            });
        }

        res.status(500).json({
            error: "Registration failed"
        });
    }
});

// Email verification
app.post("/verify-email", verifyEmailLimiter, async (req, res) => {
    try {
        const email = typeof req.body.email === "string"
            ? req.body.email.trim().toLowerCase()
            : "";

        const code = typeof req.body.code === "string"
            ? req.body.code.trim()
            : "";

        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(code)) {
            return res.status(400).json({
                error: "Please provide a valid email address and six-digit verification code."
            });
        }

        const result = await db.query(
            "SELECT * FROM users WHERE email = $1",
            [email]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: "No account found with this email address."
            });
        }

        const user = result.rows[0];

        if (user.is_verified) {
            return res.status(400).json({
                error: "This account has already been verified."
            });
        }

        if (user.verification_code !== hashVerificationCode(code)) {
            return res.status(400).json({
                error: "Invalid verification code."
            });
        }

        if (new Date(user.verification_expires_at) < new Date()) {
            return res.status(400).json({
                error: "Verification code has expired. Please request a new one."
            });
        }

        const verificationResult = await db.query(
            `UPDATE users
             SET is_verified = TRUE,
                 verification_code = NULL,
                 verification_expires_at = NULL
             WHERE id = $1
               AND is_verified = FALSE
               AND verification_code = $2
               AND verification_expires_at > CURRENT_TIMESTAMP
             RETURNING id`,
            [user.id, hashVerificationCode(code)]
        );

        if (verificationResult.rows.length === 0) {
            return res.status(400).json({
                error: "Verification code is invalid, expired, or has already been used."
            });
        }

        res.status(200).json({
            message: "Email verified successfully! You can now log in."
        });

    } catch (error) {
        console.error("Email verification error:", error);
        res.status(500).json({
            error: "Email verification failed."
        });
    }
});

// Resend verification code
app.post("/resend-verification", resendLimiter, async (req, res) => {
    try {
        const email = typeof req.body.email === "string"
            ? req.body.email.trim().toLowerCase()
            : "";

        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({
                error: "Please provide a valid email address."
            });
        }

        const result = await db.query(
            "SELECT * FROM users WHERE email = $1",
            [email]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: "No account found with this email address."
            });
        }

        const user = result.rows[0];

        if (user.is_verified) {
            return res.status(400).json({
                error: "This account has already been verified."
            });
        }

        const verificationCode = generateVerificationCode();
        const verificationExpiry = getVerificationExpiry();
        const hashedVerificationCode = hashVerificationCode(verificationCode);

        await db.query(
            `UPDATE users
             SET verification_code = $1,
                 verification_expires_at = $2
             WHERE id = $3`,
            [hashedVerificationCode, verificationExpiry, user.id]
        );

        try {
            await sendVerificationEmail(email, verificationCode);
        } catch (emailError) {
            await db.query(
                `UPDATE users
                 SET verification_code = NULL,
                     verification_expires_at = NULL
                 WHERE id = $1 AND verification_code = $2`,
                [user.id, hashedVerificationCode]
            );

            throw emailError;
        }

        res.status(200).json({
            message: "A new verification code has been sent to your email."
        });

    } catch (error) {
        console.error("Resend verification error:", error);
        res.status(500).json({
            error: "Failed to resend verification code."
        });
    }
});

// User login
app.post("/login", loginLimiter, async (req, res) => {
    try {
        const email = typeof req.body.email === "string"
            ? req.body.email.trim().toLowerCase()
            : "";

        const password = typeof req.body.password === "string"
            ? req.body.password
            : "";

        if (!email || !password) {
            return res.status(400).json({
                error: "Please provide your email and password."
            });
        }

        const result = await db.query(
            "SELECT * FROM users WHERE email = $1",
            [email]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({
                error: "Invalid email or password."
            });
        }

        const user = result.rows[0];

        const isPasswordValid = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!isPasswordValid) {
            return res.status(401).json({
                error: "Invalid email or password."
            });
        }

        if (!user.is_verified) {
            return res.status(403).json({
                error: "Please verify your email before logging in."
            });
        }

        if (!process.env.JWT_SECRET) {
            console.error("JWT_SECRET is missing from environment variables.");

            return res.status(500).json({
                error: "Server authentication configuration error."
            });
        }

        const token = jwt.sign(
            { id: user.id },
            process.env.JWT_SECRET,
            { expiresIn: "1h" }
        );

        res.json({
            message: "Login successful!",
            token: token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email
            }
        });

    } catch (error) {
        console.error("Login error:", error);

        res.status(500).json({
            error: "Login failed. Please try again."
        });
    }
});

// Get all tasks
app.get("/tasks", authenticateToken, async (req, res) => {
    try {
        const result = await db.query(
            `SELECT id, text, completed, due_date, created_at, priority, status
             FROM tasks
             WHERE user_id = $1
             ORDER BY id ASC`,
            [req.user.id]
        );

        res.json(result.rows);

    } catch (error) {
        console.error("Error fetching tasks:", error);

        res.status(500).json({
            error: "Failed to fetch tasks"
        });
    }
});

// Get user profile
app.get("/profile", authenticateToken, async (req, res) => {
    try {
        const result = await db.query(
            "SELECT id, name, email FROM users WHERE id = $1",
            [req.user.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: "User not found."
            });
        }

        res.json(result.rows[0]);

    } catch (error) {
        console.error("Profile fetch error:", error);

        res.status(500).json({
            error: "Failed to fetch profile."
        });
    }
});

// Update user profile. Email changes must use the verified email-change flow.
app.put("/profile", authenticateToken, async (req, res) => {
    try {
        const name = typeof req.body.name === "string"
            ? req.body.name.trim()
            : "";

        if (!name) {
            return res.status(400).json({
                error: "A valid name is required."
            });
        }

        if (name.length > 100) {
            return res.status(400).json({
                error: "Name cannot exceed 100 characters."
            });
        }

        // Keep compatibility with the current frontend, which may submit
        // the existing email along with the name, but never allow an
        // unverified email change through this endpoint.
        if (req.body.email !== undefined) {
            if (typeof req.body.email !== "string") {
                return res.status(400).json({
                    error: "Invalid email address."
                });
            }

            const submittedEmail = req.body.email.trim().toLowerCase();

            const currentUser = await db.query(
                "SELECT email FROM users WHERE id = $1",
                [req.user.id]
            );

            if (currentUser.rows.length === 0) {
                return res.status(404).json({
                    error: "User not found."
                });
            }

            if (submittedEmail !== currentUser.rows[0].email.toLowerCase()) {
                return res.status(400).json({
                    error: "Please use the email-change verification process to change your email address."
                });
            }
        }

        const result = await db.query(
            "UPDATE users SET name = $1 WHERE id = $2 RETURNING id, name, email",
            [name, req.user.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: "User not found."
            });
        }

        res.json({
            message: "Profile updated successfully!",
            user: result.rows[0]
        });

    } catch (error) {
        console.error("Profile update error:", error);

        res.status(500).json({
            error: "Failed to update profile."
        });
    }
});

// Request email change
app.post("/request-email-change", authenticateToken, emailChangeLimiter, async (req, res) => {
    try {
        const { email } = req.body;

        // Check that a new email was provided
        if (typeof email !== "string" || !email.trim()) {
            return res.status(400).json({
                error: "New email address is required."
            });
        }

        const newEmail = email.trim().toLowerCase();

        // Validate email format
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailRegex.test(newEmail)) {
            return res.status(400).json({
                error: "Please provide a valid email address."
            });
        }

        // Check whether another user is already using this email
        const existingUser = await db.query(
            "SELECT id FROM users WHERE email = $1 AND id != $2",
            [newEmail, req.user.id]
        );

        if (existingUser.rows.length > 0) {
            return res.status(409).json({
                error: "Email address is already in use."
            });
        }

        // Get the current user's email
        const currentUser = await db.query(
            "SELECT email, pending_email_code_sent_at FROM users WHERE id = $1",
            [req.user.id]
        );

        if (currentUser.rows.length === 0) {
            return res.status(404).json({
                error: "User not found."
            });
        }

        if (currentUser.rows[0].email.toLowerCase() === newEmail) {
            return res.status(400).json({
                error: "This is already your current email address."
            });
        }

        // Check verification email cooldown
        const lastSentAt = currentUser.rows[0].pending_email_code_sent_at;

        if (lastSentAt) {
            const secondsSinceLastSent =
                (Date.now() - new Date(lastSentAt).getTime()) / 1000;

            if (secondsSinceLastSent < 60) {
                return res.status(429).json({
                    error: "Please wait 60 seconds before requesting another verification code."
                });
            }
        }

        // Generate verification code
        const verificationCode = generateVerificationCode();

        // Hash the verification code
        const hashedCode = hashVerificationCode(verificationCode);

        // Set code expiration time
        const expiresAt = getVerificationExpiry();

        // Save the pending email and verification details
        const pendingUpdate = await db.query(
            `UPDATE users
             SET pending_email = $1,
                 pending_email_code_hash = $2,
                 pending_email_code_expires_at = $3,
                 pending_email_code_sent_at = CURRENT_TIMESTAMP
             WHERE id = $4
               AND (
                   pending_email_code_sent_at IS NULL
                   OR pending_email_code_sent_at <= CURRENT_TIMESTAMP - INTERVAL '60 seconds'
               )
             RETURNING id`,
            [newEmail, hashedCode, expiresAt, req.user.id]
        );

        if (pendingUpdate.rows.length === 0) {
            return res.status(429).json({
                error: "Please wait 60 seconds before requesting another verification code."
            });
        }

        // Send verification email
        try {
            await sendVerificationEmail(
                newEmail,
                verificationCode,
                "Verify Your New Email Address"
            );

        } catch (emailError) {
            console.error("Email sending failed:", emailError);

            // Clear pending email details if sending fails
            await db.query(
                `UPDATE users
                 SET pending_email = NULL,
                     pending_email_code_hash = NULL,
                     pending_email_code_expires_at = NULL,
                     pending_email_code_sent_at = NULL
                 WHERE id = $1
                   AND pending_email = $2
                   AND pending_email_code_hash = $3`,
                [req.user.id, newEmail, hashedCode]
            );

            return res.status(500).json({
                error: "Failed to send verification email. Please try again."
            });
        }

        // Send success response
        res.json({
            message: "Verification code sent to your new email address."
        });

    } catch (error) {
        console.error("Email change request error:", error);

        return res.status(500).json({
            error: "Failed to request email change."
        });
    }
});

// Verify new email address
app.post("/verify-email-change", authenticateToken, verifyEmailChangeLimiter, async (req, res) => {
    try {
        const code = typeof req.body.code === "string"
            ? req.body.code.trim()
            : "";

        // Validate verification code
        if (!/^\d{6}$/.test(code)) {
            return res.status(400).json({
                error: "A valid 6-digit verification code is required."
            });
        }

        // Get pending email verification details
        const result = await db.query(
            `SELECT pending_email,
                    pending_email_code_hash,
                    pending_email_code_expires_at
             FROM users
             WHERE id = $1`,
            [req.user.id]
        );

        // Check whether a pending email change exists
        if (!result.rows[0] || !result.rows[0].pending_email) {
            return res.status(400).json({
                error: "No pending email change request found."
            });
        }

        const user = result.rows[0];

        // Check whether the verification code has expired
        if (
            !user.pending_email_code_expires_at ||
            new Date() > new Date(user.pending_email_code_expires_at)
        ) {
            return res.status(400).json({
                error: "Verification code has expired. Please request a new one."
            });
        }

        // Hash the submitted verification code
        const hashedCode = hashVerificationCode(code);

        // Compare the submitted code with the stored hash
        if (hashedCode !== user.pending_email_code_hash) {
            return res.status(400).json({
                error: "Invalid verification code."
            });
        }

        // Check whether another user has claimed the pending email
        const existingUser = await db.query(
            "SELECT id FROM users WHERE email = $1 AND id != $2",
            [user.pending_email, req.user.id]
        );

        if (existingUser.rows.length > 0) {
            return res.status(409).json({
                error: "This email address is already in use."
            });
        }

        // Atomically apply the email change only if this exact code is still valid.
        const updateResult = await db.query(
            `UPDATE users
             SET email = $1,
                 is_verified = TRUE,
                 pending_email = NULL,
                 pending_email_code_hash = NULL,
                 pending_email_code_expires_at = NULL,
                 pending_email_code_sent_at = NULL
             WHERE id = $2
               AND pending_email = $1
               AND pending_email_code_hash = $3
               AND pending_email_code_expires_at > CURRENT_TIMESTAMP
             RETURNING id`,
            [user.pending_email, req.user.id, hashedCode]
        );

        if (updateResult.rows.length === 0) {
            return res.status(400).json({
                error: "Verification code is invalid, expired, or has already been used."
            });
        }

        res.json({
            message: "Email address updated successfully."
        });

    } catch (error) {
        console.error("Email change verification error:", error);

        if (error.code === "23505") {
            return res.status(409).json({
                error: "This email address is already in use."
            });
        }

        res.status(500).json({
            error: "Failed to verify new email address."
        });
    }
});

// Change user password
app.put("/change-password", authenticateToken, passwordChangeLimiter, async (req, res) => {
    try {
        const currentPassword = typeof req.body.currentPassword === "string"
            ? req.body.currentPassword
            : "";

        const newPassword = typeof req.body.newPassword === "string"
            ? req.body.newPassword
            : "";

        if (!currentPassword || !newPassword) {
            return res.status(400).json({
                error: "Both current and new passwords are required."
            });
        }

        if (Buffer.byteLength(newPassword, "utf8") > 72) {
            return res.status(400).json({
                error: "New password must not exceed 72 bytes."
            });
        }

        if (newPassword.length < 8) {
            return res.status(400).json({
                error: "Password must be at least 8 characters long."
            });
        }

        if (!/^[A-Z]/.test(newPassword)) {
            return res.status(400).json({
                error: "Password must start with a capital letter."
            });
        }

        const result = await db.query(
            "SELECT password_hash FROM users WHERE id = $1",
            [req.user.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: "User not found."
            });
        }

        const isPasswordValid = await bcrypt.compare(
            currentPassword,
            result.rows[0].password_hash
        );

        if (!isPasswordValid) {
            return res.status(401).json({
                error: "Current password is incorrect."
            });
        }

        const isSamePassword = await bcrypt.compare(
            newPassword,
            result.rows[0].password_hash
        );

        if (isSamePassword) {
            return res.status(400).json({
                error: "Your new password must be different from your current password."
            });
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);

        await db.query(
            "UPDATE users SET password_hash = $1 WHERE id = $2",
            [hashedPassword, req.user.id]
        );

        res.json({
            message: "Password changed successfully!"
        });

    } catch (error) {
        console.error("Password change error:", error);

        res.status(500).json({
            error: "Failed to change password."
        });
    }
});

// POST: Create a new task
app.post("/tasks", authenticateToken, async (req, res) => {
    try {
        const { text, due_date, priority, status } = req.body;

        if (typeof text !== "string" || !text.trim()) {
            return res.status(400).json({
                error: "Task description is required."
            });
        }

        if (text.trim().length > 200) {
            return res.status(400).json({
                error: "Task description cannot exceed 200 characters."
            });
        }

        if (!isValidDueDate(due_date)) {
            return res.status(400).json({
                error: "Due date must be a valid date in YYYY-MM-DD format."
            });
        }

        const validPriorities = ["High", "Medium", "Low"];
        const taskPriority = priority ?? "Medium";

        if (!validPriorities.includes(taskPriority)) {
            return res.status(400).json({
                error: "Invalid task priority."
            });
        }

        const validStatuses = ["To Do", "In Progress", "Completed"];
        const taskStatus = status ?? "To Do";

        if (!validStatuses.includes(taskStatus)) {
            return res.status(400).json({
                error: "Invalid task status."
            });
        }

        const result = await db.query(
            `INSERT INTO tasks
             (text, due_date, priority, status, completed, user_id)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING *`,
            [
                text.trim(),
                due_date || null,
                taskPriority,
                taskStatus,
                taskStatus === "Completed",
                req.user.id
            ]
        );

        res.status(201).json(result.rows[0]);

    } catch (error) {
        console.error("Error creating task:", error);

        res.status(500).json({
            error: "Failed to create task"
        });
    }
});

// PUT: Update an existing task
app.put("/tasks/:id", authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { text, completed, due_date, priority, status } = req.body;

        if (!/^\d+$/.test(id) || Number(id) <= 0) {
            return res.status(400).json({
                error: "Invalid task ID."
            });
        }

        if (!isValidDueDate(due_date)) {
            return res.status(400).json({
                error: "Due date must be a valid date in YYYY-MM-DD format."
            });
        }

        if (typeof completed !== "boolean") {
            return res.status(400).json({
                error: "Completed must be true or false."
            });
        }

        if (typeof text !== "string" || !text.trim()) {
            return res.status(400).json({
                error: "Task description is required."
            });
        }

        if (text.trim().length > 200) {
            return res.status(400).json({
                error: "Task description cannot exceed 200 characters."
            });
        }

        const validPriorities = ["High", "Medium", "Low"];
        const taskPriority = priority ?? "Medium";

        if (!validPriorities.includes(taskPriority)) {
            return res.status(400).json({
                error: "Invalid task priority."
            });
        }

        const validStatuses = ["To Do", "In Progress", "Completed"];

        if (status !== undefined && !validStatuses.includes(status)) {
            return res.status(400).json({
                error: "Invalid task status."
            });
        }

        const result = await db.query(
            `UPDATE tasks
             SET text = $1,
                 completed = CASE
                     WHEN $5::text IS NOT NULL THEN ($5 = 'Completed')
                     ELSE $2
                 END,
                 due_date = $3,
                 priority = $4,
                 status = CASE
                     WHEN $5::text IS NOT NULL THEN $5
                     WHEN $2 = TRUE THEN 'Completed'
                     WHEN status = 'Completed' THEN 'To Do'
                     ELSE status
                 END
             WHERE id = $6 AND user_id = $7
             RETURNING *`,
            [
                text.trim(),
                completed,
                due_date || null,
                taskPriority,
                status ?? null,
                id,
                req.user.id
            ]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: "Task not found"
            });
        }

        res.json(result.rows[0]);

    } catch (error) {
        console.error("Error updating task:", error);

        res.status(500).json({
            error: "Failed to update task"
        });
    }
});

// DELETE: Remove a task
app.delete("/tasks/:id", authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;

        if (!/^\d+$/.test(id) || Number(id) <= 0) {
            return res.status(400).json({
                error: "Invalid task ID."
            });
        }

        const result = await db.query(
            "DELETE FROM tasks WHERE id = $1 AND user_id = $2 RETURNING *",
            [id, req.user.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: "Task not found"
            });
        }

        res.json({
            message: "Task deleted successfully",
            deletedTask: result.rows[0]
        });

    } catch (error) {
        console.error("Error deleting task:", error);

        res.status(500).json({
            error: "Failed to delete task"
        });
    }
});

// Start server
app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});