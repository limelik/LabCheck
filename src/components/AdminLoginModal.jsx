// src/components/AdminLoginModal.jsx
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { usePreferences } from "../i18n/preferences.js";

export default function AdminLoginModal({ onClose }) {
  const { t } = usePreferences();
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setError("");

    try {
      await login({ email, password, role: "admin" });
      navigate("/admin");
      onClose();
    } catch (err) {
      setError(err.message || "Invalid administrator credentials.");
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card">
        <div className="modal-header">
          <h2>{t("Administrator Login")}</h2>
          <button className="modal-close" aria-label={t("Close")} onClick={onClose}>
            ×
          </button>
        </div>

        <form className="auth-form" onSubmit={handleAdminLogin}>
          <label className="auth-label">
            {t("Email")}
            <input
              type="email"
              className="auth-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>

          <label className="auth-label">
            {t("Password")}
            <input
              type="password"
              className="auth-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </label>

          {error && <div className="auth-error">{t(error)}</div>}

          <button type="submit" className="auth-primary-btn">
            {t("Log in as Admin")}
          </button>
        </form>
      </div>
    </div>
  );
}
