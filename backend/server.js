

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

const resendLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 3,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        error: "Too many verification requests. Please try again after 15 minutes."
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

async function sendVerificationEmail(email, code) {
    const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
            "Authorization": `Bearer ${process.env.RESEND_API_KEY}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            from: "Task Manager <onboarding@resend.dev>",
            to: [email],
            subject: "Verify Your Task Manager Account",
            text: `Your verification code is ${code}. It expires in 10 minutes.`
        })
    });

    const result = await response.json();

    if (!response.ok) {
        console.error("Resend email error:", result);
        throw new Error("Unable to send verification email.");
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

app.use(express.json());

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
        const { name, email, password } = req.body;
        if (!name || !email || !password) {
            return res.status(400).json({
                error: "Please provide your name, email and password."
            });
        }
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (email && !emailRegex.test(email)) {
            return res.status(400).json({
                error: "Please provide a valid email address."
            });
        }
        if (password && password.length < 8) {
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

        if (password && passwordScore < 3) {
            return res.status(400).json({
                error: "Password is too weak. Use a combination of uppercase letters, lowercase letters, numbers and special characters."
            });
        }

        const existingUser = await db.query(
            "SELECT * FROM users WHERE email = $1",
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
        res.status(500).json({
            error: "Registration failed"
        });
    }
});

// Email verification
app.post("/verify-email", async (req, res) => {
    try {
        const { email, code } = req.body;
        if (!email || !code) {
            return res.status(400).json({
                error: "Email and verification code are required."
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
        await db.query(
            `UPDATE users
     SET is_verified = TRUE,
         verification_code = NULL,
         verification_expires_at = NULL
     WHERE id = $1`,
            [user.id]
        );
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
        const { email } = req.body;

        if (!email) {
            return res.status(400).json({
                error: "Email address is required."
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

        await sendVerificationEmail(email, verificationCode);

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
        const { email, password } = req.body;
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

// Update user profile
app.put("/profile", authenticateToken, async (req, res) => {
    try {
        const { name, email } = req.body;

        if (
            typeof name !== "string" ||
            typeof email !== "string" ||
            !name.trim() ||
            !email.trim()
        ) {
            return res.status(400).json({
                error: "Name and email are required."
            });
        }

        const cleanName = name.trim();
        const cleanEmail = email.trim().toLowerCase();

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!emailRegex.test(cleanEmail)) {
            return res.status(400).json({
                error: "Please provide a valid email address."
            });
        }

        if (cleanName.length > 100) {
            return res.status(400).json({
                error: "Name cannot exceed 100 characters."
            });
        }

        const existingUser = await db.query(
            "SELECT id FROM users WHERE email = $1 AND id != $2",
            [cleanEmail, req.user.id]
        );
        if (existingUser.rows.length > 0) {
            return res.status(409).json({
                error: "Email address is already in use."
            });
        }
        const result = await db.query(
            "UPDATE users SET name = $1, email = $2 WHERE id = $3 RETURNING id, name, email",
            [cleanName, cleanEmail, req.user.id]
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
        await db.query(
            `UPDATE users
             SET pending_email = $1,
                 pending_email_code_hash = $2,
                 pending_email_code_expires_at = $3
             WHERE id = $4`,
            [newEmail, hashedCode, expiresAt, req.user.id]
        );

        // Send verification email
        try {
            const response = await fetch("https://api.resend.com/emails", {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${process.env.RESEND_API_KEY}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    from: "Task Manager <onboarding@resend.dev>",
                    to: [newEmail],
                    subject: "Verify Your New Email Address",
                    html: `
            <h2>Email Change Verification</h2>
            <p>Your verification code is:</p>
            <h1>${verificationCode}</h1>
            <p>This code expires in 10 minutes.</p>
            <p>If you did not request this change, please ignore this email.</p>
        `
                })
            });

            const result = await response.json();

            if (!response.ok) {
                console.error("Resend email error:", result);
                throw new Error("Unable to send email change verification.");
            }

        } catch (emailError) {
            console.error("Email sending failed:", emailError);

            // Clear pending email details if sending fails
            await db.query(
                `UPDATE users
     SET pending_email = NULL,
         pending_email_code_hash = NULL,
         pending_email_code_expires_at = NULL,
         pending_email_code_sent_at = NULL
     WHERE id = $1`,
                [req.user.id]
            );

            return res.status(500).json({
                error: "Failed to send verification email. Please try again."
            });
        }
        // Record when the verification email was sent
        await db.query(
            `UPDATE users
     SET pending_email_code_sent_at = CURRENT_TIMESTAMP
     WHERE id = $1`,
            [req.user.id]
        );

        // Send success response
        res.json({
            message: "Verification code sent to your new email address."
        });

    } catch (error) {
        console.error("Email change request error:", error);

        res.status(500).json({
            error: "Failed to request email change."
        });
    }
});

// Verify new email address
app.post("/verify-email-change", authenticateToken, async (req, res) => {
    try {
        const { code } = req.body;

        // Validate verification code
        if (typeof code !== "string" || !/^\d{6}$/.test(code)) {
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
        if (new Date() > new Date(user.pending_email_code_expires_at)) {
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

        // Update the user's email address
        await db.query(
            `UPDATE users
     SET email = $1,
         is_verified = TRUE,
         pending_email = NULL,
         pending_email_code_hash = NULL,
         pending_email_code_expires_at = NULL,
         pending_email_code_sent_at = NULL
     WHERE id = $2`,
            [user.pending_email, req.user.id]
        );

        res.json({
            message: "Email address updated successfully."
        });

    } catch (error) {
        console.error("Email change verification error:", error);

        res.status(500).json({
            error: "Failed to verify new email address."
        });
    }
});

// Change user password
app.put("/change-password", authenticateToken, async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;
        if (!currentPassword || !newPassword) {
            return res.status(400).json({
                error: "Both current and new passwords are required."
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

        if (due_date && isNaN(Date.parse(due_date))) {
            return res.status(400).json({
                error: "Invalid due date."
            });
        }

        const validPriorities = ["High", "Medium", "Low"];
        const taskPriority = priority || "Medium";

        if (!validPriorities.includes(taskPriority)) {
            return res.status(400).json({
                error: "Invalid task priority."
            });
        }

        const validStatuses = ["To Do", "In Progress", "Completed"];
        const taskStatus = status || "To Do";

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

        if (due_date && isNaN(Date.parse(due_date))) {
            return res.status(400).json({
                error: "Invalid due date."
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
        const taskPriority = priority || "Medium";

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
                status || null,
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
