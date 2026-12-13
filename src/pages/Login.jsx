
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";

function Login({ showToast }) {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [isResending, setIsResending] = useState(false);

    const navigate = useNavigate();

    async function handleSubmit(event) {
        event.preventDefault();

        try {
            const response = await fetch("https://task-manager-api-en4z.onrender.com/login", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    email,
                    password
                })
            });

            const data = await response.json();

            if (!response.ok) {
                showToast(data.error || "Login failed.", "error");
                return;
            }

            sessionStorage.setItem("token", data.token);
            sessionStorage.setItem("user", JSON.stringify(data.user));

            showToast("Login successful!", "success");
            navigate("/dashboard");

        } catch (error) {
            console.error("Login error:", error);
            showToast("Something went wrong. Please try again.", "error");
        }
    }

    async function handleResendVerification() {
        if (!email.trim()) {
            showToast("Please enter your email address first.", "error");
            return;
        }

        setIsResending(true);

        try {
            const response = await fetch(
                "https://task-manager-api-en4z.onrender.com/resend-verification",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({ email })
                }
            );

            const data = await response.json();

            if (!response.ok) {
                showToast(data.error || "Unable to resend verification code.", "error");
                return;
            }

            showToast(data.message || "Verification code sent. Check your email.", "success");

            navigate("/verify-email", {
                state: { email }
            });

        } catch (error) {
            console.error("Resend verification error:", error);
            showToast("Something went wrong. Please try again.", "error");
        } finally {
            setIsResending(false);
        }
    }

    return (
        <div className="auth-page">
            <div className="auth-card">
                <h2>Welcome Back</h2>
                <p>Login to manage your tasks.</p>

                <form onSubmit={handleSubmit}>
                    <div className="form-group">
                        <label>Email Address</label>
                        <input
                            type="email"
                            placeholder="Enter your email"
                            value={email}
                            onChange={(event) => setEmail(event.target.value)}
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label>Password</label>

                        <div className="password-input-wrapper">
                            <input
                                type={showPassword ? "text" : "password"}
                                placeholder="Enter your password"
                                value={password}
                                onChange={(event) => setPassword(event.target.value)}
                                required
                            />

                            <button
                                type="button"
                                className="password-toggle"
                                onClick={() => setShowPassword(!showPassword)}
                            >
                                {showPassword ? "Hide" : "Show"}
                            </button>
                        </div>
                    </div>

                    <button type="submit">
                        Login
                    </button>
                </form>

                <p>
                    Didn't receive your verification code?
                </p>

                <button
                    type="button"
                    onClick={handleResendVerification}
                    disabled={isResending}
                >
                    {isResending ? "Sending..." : "Resend Verification Code"}
                </button>

                <p>
                    Don't have an account?{" "}
                    <a href="/register">Register</a>
                </p>
            </div>
        </div>
    );
}

export default Login;
