import React, { useState } from "react";
import Header from "./Header";
import Sidebar from "./Sidebar";
import Profile from "./Profile";

function Settings() {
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
                            <h2>Account Settings</h2>
                            <p>
                                Manage your account security and personal credentials.
                            </p>
                        </div>
                        <span className="settings-badge">SECURITY</span>
                    </div>

                    <div className="settings-container">
                        <Profile settingsOnly />
                    </div>
                </main>
            </div>
        </div>
    );
}

export default Settings;