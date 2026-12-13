
import React from "react";
import { useNavigate, useLocation } from "react-router-dom";

function Sidebar({ filter, setFilter }) {
    const navigate = useNavigate();
    const location = useLocation();

    const menuItems = [
        { name: "All", label: "All Tasks", icon: "📋" },
        { name: "Today", label: "Today", icon: "📅" },
        { name: "Pending", label: "Pending", icon: "⏳" },
        { name: "Completed", label: "Completed", icon: "✓" }
    ];

    return (
        <aside className="sidebar">
            <h2>Workspace</h2>

            <p className="sidebar-label">TASK MANAGEMENT</p>

            <ul>
                {menuItems.map((item) => (
                    <li
                        key={item.name}
                        className={filter === item.name ? "active" : ""}
                        onClick={() => {
                            setFilter(item.name);

                            if (location.pathname !== "/dashboard") {
                                navigate("/dashboard");
                            }
                        }}
                    >
                        <span className="sidebar-icon">
                            {item.icon}
                        </span>
                        <span>{item.label}</span>
                    </li>
                ))}

                <li
                    className={location.pathname === "/profile" ? "active" : ""}
                    onClick={() => navigate("/profile")}
                >
                    <span className="sidebar-icon">👤</span>
                    <span>Profile</span>
                </li>

                <li
                    className={location.pathname === "/settings" ? "active" : ""}
                    onClick={() => navigate("/settings")}
                >
                    <span className="sidebar-icon">⚙️</span>
                    <span>Settings</span>
                </li>
            </ul>
        </aside>
    );
}

export default Sidebar;
