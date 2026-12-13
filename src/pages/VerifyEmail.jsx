
import React, { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";

function VerifyEmail({ showToast }) {
    const location = useLocation();
    const navigate = useNavigate();

    const [email, setEmail] = useState(location.state?.email || "");
    const [code, setCode] = useState("");

    useEffect(() => {
        if (location.state?.notification) {
            showToast(location.state.notification, "success");
        }
    }, [location.state, showToast]);

    async function handleResendCode() {
        try {
            const response = await fetch("https://task-manager-api-en4z.onrender.com/resend-verification", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ email })
            });

            const data = await response.json();

            if (!response.ok) {
                showToast(data.error || "Unable to resend verification code.", "error");
                return;
            }

            showToast(data.message || "Verification code sent successfully!", "success");

        } catch (error) {
            console.error("Resend verification error:", error);
            showToast("Something went wrong. Please try again.", "error");
        }
    }

    async function handleVerify(event) {
        event.preventDefault();

        try {
            const response = await fetch("https://task-manager-api-en4z.onrender.com/verify-email", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    email,
                    code
                })
            });

            const data = await response.json();

            if (!response.ok) {
                showToast(data.error || "Email verification failed.", "error");
                return;
            }

            showToast(data.message || "Email verified successfully!", "success");
            navigate("/login");

        } catch (error) {
            console.error("Email verification error:", error);
            showToast("Something went wrong. Please try again.", "error");
        }
    }

    return (
        <div className="auth-page">
            <div className="auth-card">
                <h2>Verify Your Email</h2>
                <p>Enter your email address and the 6-digit verification code we sent you.</p>

                <form onSubmit={handleVerify}>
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
                        <label>Verification Code</label>
                        <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            placeholder="Enter your 6-digit code"
                            value={code}
                            onChange={(event) => setCode(event.target.value)}
                            maxLength="6"
                        />
                    </div>

                    <button type="submit">
                        Verify Email
                    </button>

                    <button
                        type="button"
                        className="resend-button"
                        onClick={handleResendCode}
                    >
                        Resend Verification Code
                    </button>
                </form>
            </div>
        </div>
    );
}

export default VerifyEmail;
