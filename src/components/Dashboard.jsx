import React, { useState } from "react";
import Toast from "./Toast";
import Header from "./Header";
import Sidebar from "./Sidebar";
import TaskList from "./TaskList";
import { useNavigate } from "react-router-dom";

function Dashboard() {
    const [filter, setFilter] = useState("All");
    const [toast, setToast] = useState({
        message: "",
        type: "success"
    });
    const user = JSON.parse(sessionStorage.getItem("user"));
    const navigate = useNavigate();

    return (
        <div className="app">
            <Header />
            <Toast
                message={toast.message}
                type={toast.type}
                onClose={() => setToast({
                    message: "",
                    type: "success"
                })}
            />

            <div className="main-layout">
                <Sidebar
                    filter={filter}
                    setFilter={setFilter}
                />

                <main className="content">
                    <div className="dashboard-welcome">
                        <div>
                            <h2>Welcome back, {user.name}!</h2>
                            <p>Here's what's happening with your tasks today.</p>
                        </div>
                    </div>
                    <div className="dashboard-profile-summary">
                        <div className="summary-avatar">
                            {user?.name?.charAt(0).toUpperCase()}
                        </div>

                        <div className="summary-user-info">
                            <h3>{user?.name}</h3>
                            <p>{user?.email}</p>
                        </div>

                        <button
                            className="view-profile-button"
                            onClick={() => navigate("/profile")}
                        >
                            View Profile
                        </button>
                    </div>

                    <TaskList
                        filter={filter}
                        setFilter={setFilter}
                        setToast={setToast}
                    />
                </main>
            </div>
        </div>
    );
}

export default Dashboard;