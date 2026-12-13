
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";

function Register({ showToast }) {
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const passwordsMatch = password === confirmPassword;
    const [confirmPasswordError, setConfirmPasswordError] = useState("");
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [passwordStrength, setPasswordStrength] = useState("");
    const [showPassword, setShowPassword] = useState(false);

    const navigate = useNavigate();

    function checkPasswordStrength(value) {
        let score = 0;

        if (!value) {
            setPasswordStrength("");
            return;
        }

        if (value.length >= 8) score++;
        if (/[A-Z]/.test(value)) score++;
        if (/[a-z]/.test(value)) score++;
        if (/[0-9]/.test(value)) score++;
        if (/[^A-Za-z0-9]/.test(value)) score++;

        if (score <= 2) {
            setPasswordStrength("Weak");
        } else if (score <= 4) {
            setPasswordStrength("Medium");
        } else {
            setPasswordStrength("Strong");
        }
    }

    async function handleSubmit(event) {
        event.preventDefault();

        if (password !== confirmPassword) {
            setConfirmPasswordError("Passwords do not match.");
            return;
        }

        setConfirmPasswordError("");

        try {
            const response = await fetch("https://task-manager-api-en4z.onrender.com/register", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    name,
                    email,
                    password
                })
            });

            const data = await response.json();

            if (!response.ok) {
                showToast(data.error || "Registration failed.", "error");
                return;
            }

            navigate("/verify-email", {
                state: {
                    email,
                    notification: data.message || "Registration successful! Please check your email for your verification code."
                }
            });

        } catch (error) {
            console.error("Registration error:", error);
            showToast("Something went wrong. Please try again.", "error");
        }
    }

    return (
        <div className="auth-page">
            <div className="auth-card">
                <h2>Create an Account</h2>
                <p>Sign up to manage your tasks.</p>

                <form onSubmit={handleSubmit}>
                    <div className="form-group">
                        <label>Full Name</label>
                        <input
                            type="text"
                            placeholder="Enter your full name"
                            value={name}
                            onChange={(event) => setName(event.target.value)}
                        />
                    </div>

                    <div className="form-group">
                        <label>Email Address</label>
                        <input
                            type="email"
                            placeholder="Enter your email"
                            value={email}
                            onChange={(event) => setEmail(event.target.value)}
                        />
                    </div>

                    <div className="form-group">
                        <label>Password</label>

                        <div className="password-input-wrapper">
                            <input
                                type={showPassword ? "text" : "password"}
                                placeholder="Create a password"
                                value={password}
                                onChange={(event) => {
                                    setPassword(event.target.value);
                                    checkPasswordStrength(event.target.value);
                                }}
                            />

                            <button
                                type="button"
                                className="password-toggle"
                                onClick={() => setShowPassword(!showPassword)}
                            >
                                {showPassword ? "Hide" : "Show"}
                            </button>
                        </div>

                        {passwordStrength && (
                            <p className={`password-strength ${passwordStrength.toLowerCase()}`}>
                                Password strength: {passwordStrength}
                            </p>
                        )}
                    </div>

                    <div className="form-group">
                        <label>Confirm Password</label>

                        <div className="password-input-wrapper">
                            <input
                                type={showConfirmPassword ? "text" : "password"}
                                placeholder="Confirm your password"
                                value={confirmPassword}
                                onChange={(event) => {
                                    setConfirmPassword(event.target.value);
                                    setConfirmPasswordError("");
                                }}
                            />

                            <button
                                type="button"
                                className="password-toggle"
                                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                            >
                                {showConfirmPassword ? "Hide" : "Show"}
                            </button>
                        </div>

                        {confirmPassword && (
                            <p className={`password-match ${passwordsMatch ? "match" : "no-match"}`}>
                                {passwordsMatch ? "Passwords match!" : "Passwords do not match."}
                            </p>
                        )}

                        {confirmPasswordError && (
                            <p className="validation-error">
                                {confirmPasswordError}
                            </p>
                        )}
                    </div>

                    <button
                        type="submit"
                        disabled={!passwordsMatch || !confirmPassword || password.length < 8 || passwordStrength === "Weak"}
                    >
                        Register
                    </button>
                </form>

                <p>
                    Already have an account?{" "}
                    <a href="/login">Login</a>
                </p>
            </div>
        </div>
    );
}

export default Register;
