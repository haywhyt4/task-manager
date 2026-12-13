
import React, { useState, useEffect } from "react";
import Toast from "./Toast";


function Profile({ settingsOnly = false }) {
    const user = JSON.parse(sessionStorage.getItem("user"));

    const [isEditing, setIsEditing] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    const [profileSuccess, setProfileSuccess] = useState("");
    const [profileError, setProfileError] = useState("");

    const [passwordSuccess, setPasswordSuccess] = useState("");
    const [passwordError, setPasswordError] = useState("");

    const [emailRequestSuccess, setEmailRequestSuccess] = useState("");
    const [emailRequestError, setEmailRequestError] = useState("");

    const [isChangingPassword, setIsChangingPassword] = useState(false);

    const [showCurrentPassword, setShowCurrentPassword] = useState(false);
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    const [name, setName] = useState(user.name);
    const [email, setEmail] = useState(user.email);

    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmNewPassword, setConfirmNewPassword] = useState("");

    const [newEmail, setNewEmail] = useState("");
    const [verificationCode, setVerificationCode] = useState("");

    const [isRequestingEmail, setIsRequestingEmail] = useState(false);
    const [isVerifyingEmail, setIsVerifyingEmail] = useState(false);
    const [isEmailChangeRequested, setIsEmailChangeRequested] = useState(false);

    // Automatically dismiss notifications after 4 seconds
    useEffect(() => {
        const timer = setTimeout(() => {
            setProfileSuccess("");
            setProfileError("");
            setPasswordSuccess("");
            setPasswordError("");
            setEmailRequestSuccess("");
            setEmailRequestError("");
        }, 4000);

        return () => clearTimeout(timer);
    }, [
        profileSuccess,
        profileError,
        passwordSuccess,
        passwordError,
        emailRequestSuccess,
        emailRequestError
    ]);


    function handleCancel() {
        setName(user.name);
        setEmail(user.email);
        setIsEditing(false);
    }

    // Change password
    async function handleChangePassword(e) {
        e.preventDefault();

        setPasswordError("");
        setPasswordSuccess("");

        if (!currentPassword) {
            setPasswordError("Please enter your current password.");
            return;
        }

        if (newPassword.length < 8) {
            setPasswordError("Password must be at least 8 characters long.");
            return;
        }

        if (!/^[A-Z]/.test(newPassword)) {
            setPasswordError("Password must start with a capital letter.");
            return;
        }

        if (newPassword !== confirmNewPassword) {
            setPasswordError("New passwords do not match.");
            return;
        }

        setIsChangingPassword(true);

        try {
            const token = sessionStorage.getItem("token");

            const response = await fetch(
                "https://task-manager-api-en4z.onrender.com/change-password",
                {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        currentPassword,
                        newPassword,
                    }),
                }
            );

            const data = await response.json();

            if (!response.ok) {
                setPasswordError(data.error || "Failed to change password.");
                return;
            }

            setPasswordSuccess("Your password has been changed successfully.");

            setCurrentPassword("");
            setNewPassword("");
            setConfirmNewPassword("");

        } catch (error) {
            console.error("Change password error:", error);
            setPasswordError("Unable to connect to the server. Please try again.");
        } finally {
            setIsChangingPassword(false);
        }
    }

    // Request email change
    async function handleRequestEmailChange(e) {
        e.preventDefault();

        setEmailRequestError("");
        setEmailRequestSuccess("");

        if (!newEmail.trim()) {
            setEmailRequestError("Please enter your new email address.");
            return;
        }

        const currentUser = JSON.parse(sessionStorage.getItem("user"));

        if (newEmail.trim().toLowerCase() === currentUser.email.toLowerCase()) {
            setEmailRequestError("This is already your current email address.");
            return;
        }

        setIsRequestingEmail(true);

        try {
            const token = sessionStorage.getItem("token");

            const response = await fetch(
                "https://task-manager-api-en4z.onrender.com/request-email-change",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        email: newEmail.trim(),
                    }),
                }
            );

            const data = await response.json();

            if (!response.ok) {
                setEmailRequestError(data.error || "Failed to request email change.");
                return;
            }

            setEmailRequestSuccess(
                "Verification code sent successfully. Please check your new email address."
            );

            setIsEmailChangeRequested(true);

        } catch (error) {
            console.error("Email change request error:", error);
            setEmailRequestError("Unable to connect to the server. Please try again.");
        } finally {
            setIsRequestingEmail(false);
        }
    }

    // Verify new email
    async function handleVerifyEmailChange(e) {
        e.preventDefault();

        setEmailRequestError("");
        setEmailRequestSuccess("");

        if (!/^\d{6}$/.test(verificationCode)) {
            setEmailRequestError("Please enter a valid 6-digit verification code.");
            return;
        }

        setIsVerifyingEmail(true);

        try {
            const token = sessionStorage.getItem("token");

            const response = await fetch(
                "https://task-manager-api-en4z.onrender.com/verify-email-change",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        code: verificationCode,
                    }),
                }
            );

            const data = await response.json();

            if (!response.ok) {
                setEmailRequestError(
                    data.error || "Failed to verify new email address."
                );
                return;
            }

            setEmailRequestSuccess(
                "Your email address has been updated successfully."
            );

            const currentUser = JSON.parse(sessionStorage.getItem("user"));

            const updatedUser = {
                ...currentUser,
                email: newEmail.trim(),
            };

            sessionStorage.setItem("user", JSON.stringify(updatedUser));

            setEmail(newEmail.trim());
            setNewEmail("");
            setVerificationCode("");
            setIsEmailChangeRequested(false);

        } catch (error) {
            console.error("Verify email change error:", error);
            setEmailRequestError("Unable to connect to the server. Please try again.");
        } finally {
            setIsVerifyingEmail(false);
        }
    }

    // Save profile
    async function handleSave() {
        setProfileError("");
        setProfileSuccess("");

        if (!name.trim()) {
            setProfileError("Please enter your full name.");
            return;
        }

        try {
            setIsSaving(true);

            const token = sessionStorage.getItem("token");

            const response = await fetch(
                "https://task-manager-api-en4z.onrender.com/profile",
                {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        name: name.trim(),
                        email: email.trim(),
                    }),
                }
            );

            const data = await response.json();

            if (!response.ok) {
                setProfileError(
                    "Unable to update your profile. Please try again."
                );
                return;
            }

            sessionStorage.setItem("user", JSON.stringify(data.user));

            setName(data.user.name);
            setEmail(data.user.email);
            setIsEditing(false);

            setProfileSuccess("Your profile has been updated successfully.");

        } catch (error) {
            console.error("Profile update error:", error);
            setProfileError("Unable to connect to the server. Please try again.");

        } finally {
            setIsSaving(false);
        }
    }

    return (
        <div className="profile-container">
            <Toast
                message={
                    profileError ||
                    passwordError ||
                    emailRequestError ||
                    profileSuccess ||
                    passwordSuccess ||
                    emailRequestSuccess
                }
                type={
                    profileError || passwordError || emailRequestError
                        ? "error"
                        : "success"
                }
                onClose={() => {
                    setProfileSuccess("");
                    setProfileError("");
                    setPasswordSuccess("");
                    setPasswordError("");
                    setEmailRequestSuccess("");
                    setEmailRequestError("");
                }}
            />

            {/* PERSONAL INFORMATION */}
            {!settingsOnly && (
                <section className="profile-overview">

                    <div className="profile-overview-heading">
                        <div>
                            <h2>Personal Details</h2>
                            <p>
                                Manage your personal information and account details.
                            </p>
                        </div>

                        {!isEditing && (
                            <button
                                className="profile-edit-button"
                                onClick={() => {
                                    setProfileError("");
                                    setIsEditing(true);
                                }}
                            >
                                Edit Profile
                            </button>
                        )}
                    </div>



                    <div className="profile-overview-card">

                        <div className="profile-banner"></div>

                        <div className="profile-main-info">

                            <div className="profile-avatar">
                                {name?.charAt(0).toUpperCase()}
                            </div>

                            <div className="profile-identity">
                                <h3>{name}</h3>
                                <p>{email}</p>

                                <span className="profile-status">
                                    Active Account
                                </span>
                            </div>

                        </div>

                        <div className="profile-information">

                            <h3>Personal Information</h3>

                            <div className="profile-information-grid">

                                <div className="profile-information-item">
                                    <span>Full Name</span>

                                    {isEditing ? (
                                        <input
                                            type="text"
                                            value={name}
                                            onChange={(e) => setName(e.target.value)}
                                        />
                                    ) : (
                                        <strong>{name}</strong>
                                    )}
                                </div>

                                <div className="profile-information-item">
                                    <span>Email Address</span>
                                    <strong>{email}</strong>
                                </div>

                            </div>

                            {isEditing && (
                                <div className="profile-edit-actions">

                                    <button
                                        className="profile-cancel-button"
                                        onClick={handleCancel}
                                    >
                                        Cancel
                                    </button>

                                    <button
                                        className="profile-save-button"
                                        onClick={handleSave}
                                        disabled={isSaving}
                                    >
                                        {isSaving ? "Saving..." : "Save Changes"}
                                    </button>

                                </div>
                            )}

                        </div>
                    </div>

                </section>
            )}

            {/* SETTINGS */}
            {settingsOnly && (
                <>

                    {/* CHANGE EMAIL */}
                    <div className="change-email-container profile-card">

                        <h2>📧 Change Email Address</h2>

                        <p>
                            Update your email address securely. We'll send a
                            verification code to your new email.
                        </p>

                        {!isEmailChangeRequested ? (

                            <form onSubmit={handleRequestEmailChange}>

                                <div className="form-group">
                                    <label>New Email Address</label>

                                    <input
                                        type="email"
                                        placeholder="Enter your new email address"
                                        value={newEmail}
                                        onChange={(e) => setNewEmail(e.target.value)}
                                        required
                                    />
                                </div>

                                <button
                                    type="submit"
                                    disabled={isRequestingEmail}
                                >
                                    {isRequestingEmail
                                        ? "Sending..."
                                        : "Send Verification Code"}
                                </button>

                            </form>

                        ) : (

                            <form onSubmit={handleVerifyEmailChange}>

                                <div className="email-verification-notice">

                                    <span className="verification-icon">✓</span>

                                    <div>
                                        <strong>Verification email sent!</strong>

                                        <p>
                                            A verification code has been sent to{" "}
                                            <strong>{newEmail}</strong>.
                                            Please check your inbox to continue.
                                        </p>
                                    </div>

                                </div>

                                <div className="form-group">
                                    <label>Verification Code</label>

                                    <input
                                        type="text"
                                        placeholder="Enter 6-digit code"
                                        value={verificationCode}
                                        onChange={(e) => setVerificationCode(e.target.value)}
                                        maxLength={6}
                                        inputMode="numeric"
                                        required
                                    />
                                </div>

                                <button
                                    type="submit"
                                    disabled={isVerifyingEmail}
                                >
                                    {isVerifyingEmail
                                        ? "Verifying..."
                                        : "Verify New Email"}
                                </button>

                                <button
                                    type="button"
                                    onClick={() => {
                                        setIsEmailChangeRequested(false);
                                        setNewEmail("");
                                        setVerificationCode("");
                                        setEmailRequestError("");
                                        setEmailRequestSuccess("");
                                    }}
                                >
                                    Cancel
                                </button>

                            </form>

                        )}

                    </div>

                    {/* CHANGE PASSWORD */}


                    <div className="change-password-container profile-card">

                        <h2>🔐 Change Password</h2>

                        <p>
                            Choose a strong password to help keep your account secure.
                        </p>

                        <form onSubmit={handleChangePassword}>

                            <div className="form-group">
                                <label>Current Password</label>

                                <input
                                    type={showCurrentPassword ? "text" : "password"}
                                    placeholder="Enter your current password"
                                    value={currentPassword}
                                    onChange={(e) => setCurrentPassword(e.target.value)}
                                />

                                <button
                                    type="button"
                                    onClick={() =>
                                        setShowCurrentPassword(!showCurrentPassword)
                                    }
                                >
                                    {showCurrentPassword ? "Hide" : "Show"}
                                </button>
                            </div>

                            <div className="form-group">
                                <label>New Password</label>

                                <input
                                    type={showNewPassword ? "text" : "password"}
                                    placeholder="Enter your new password"
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                />

                                <button
                                    type="button"
                                    onClick={() => setShowNewPassword(!showNewPassword)}
                                >
                                    {showNewPassword ? "Hide" : "Show"}
                                </button>
                            </div>

                            <div className="form-group">
                                <label>Confirm New Password</label>

                                <input
                                    type={showConfirmPassword ? "text" : "password"}
                                    placeholder="Confirm your new password"
                                    value={confirmNewPassword}
                                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                                />

                                <button
                                    type="button"
                                    onClick={() =>
                                        setShowConfirmPassword(!showConfirmPassword)
                                    }
                                >
                                    {showConfirmPassword ? "Hide" : "Show"}
                                </button>
                            </div>

                            <button
                                type="submit"
                                disabled={isChangingPassword}
                            >
                                {isChangingPassword
                                    ? "Updating..."
                                    : "Update Password"}
                            </button>

                        </form>

                    </div>

                </>
            )}

        </div>
    );
}

export default Profile;
