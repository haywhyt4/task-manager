
import React, { useState } from "react";
import Header from "./Header";
import Sidebar from "./Sidebar";
import Profile from "./Profile";

function ProfilePage() {
    const [filter, setFilter] = useState("All");

    return (
        <div className="app">
            <Header />

            <div className="main-layout">
                <Sidebar
                    filter={filter}
                    setFilter={setFilter}
                />

                <main className="content">
                    <div className="settings-welcome">
                        <div>
                            <h2>My Profile</h2>
                            <p>
                                View and manage your personal information.
                            </p>
                        </div>

                        <span className="settings-badge">
                            PROFILE
                        </span>
                    </div>

                    <div className="settings-container">
                        <Profile />
                    </div>
                </main>
            </div>
        </div>
    );
}

export default ProfilePage;
