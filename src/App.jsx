
import { useState, useCallback } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import Dashboard from "./components/Dashboard";
import Register from "./pages/Register";
import Login from "./pages/Login";
import VerifyEmail from "./pages/VerifyEmail";
import ProtectedRoute from "./components/ProtectedRoute";
import Settings from "./components/Settings";
import ProfilePage from "./components/ProfilePage";
import Toast from "./components/Toast";

function App() {
  const [toast, setToast] = useState({
    message: "",
    type: "success"
  });

  const showToast = useCallback((message, type = "success") => {
    setToast({ message, type });
  }, []);

  function closeToast() {
    setToast({ message: "", type: "success" });
  }

  return (
    <>
      <Toast
        message={toast.message}
        type={toast.type}
        onClose={closeToast}
      />

      <Routes>
        <Route path="/" element={<Navigate to="/login" />} />

        <Route
          path="/register"
          element={<Register showToast={showToast} />}
        />

        <Route
          path="/verify-email"
          element={<VerifyEmail showToast={showToast} />}
        />

        <Route
          path="/login"
          element={<Login showToast={showToast} />}
        />

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/settings"
          element={
            <ProtectedRoute>
              <Settings />
            </ProtectedRoute>
          }
        />

        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          }
        />
      </Routes>
    </>
  );
}

export default App;
