
import React from "react";
import { useNavigate } from "react-router-dom";

function Header() {
    const navigate = useNavigate();
    const user = JSON.parse(sessionStorage.getItem("user"));

    function handleLogout() {
        sessionStorage.removeItem("token");
        sessionStorage.removeItem("user");

        navigate("/login");
    }

    return (
        <header className="app-header">
            <div className="header-brand">
                <h1>TaskFlow</h1>
                <span>Manage your productivity</span>
            </div>

            <div className="header-actions">
                <div className="header-user">
                    <div className="user-avatar">
                        {user?.name?.charAt(0).toUpperCase()}
                    </div>

                    <span>{user?.name}</span>
                </div>

                <button
                    className="logout-button"
                    onClick={handleLogout}
                >
                    Logout
                </button>
            </div>
        </header>
    );
}

export default Header;
