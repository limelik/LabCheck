import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { usePreferences } from "../i18n/preferences.js";

export default function Header() {
  const { user, logout } = useAuth();
  const { language, setLanguage, theme, setTheme, t } = usePreferences();
  const [error, setError] = useState("");

  const handleLogout = async () => {
    setError("");
    try {
      await logout();
    } catch (err) {
      setError(err.message || "Could not log out.");
    }
  };

  return (
    <header className={user ? `top-bar top-bar-${user.role}` : "top-bar top-bar-public"}>
      {user && <Link className="logo" to={`/${user.role}`}>LabCheck</Link>}
      <div className="header-controls">
        <label className="preference-field">
          <span>{t("Language")}</span>
          <select value={language} onChange={(event) => setLanguage(event.target.value)}>
            <option value="en" lang="en">English</option>
            <option value="hy" lang="hy">Հայերեն</option>
          </select>
        </label>
        <label className="preference-field">
          <span>{t("Appearance")}</span>
          <select value={theme} onChange={(event) => setTheme(event.target.value)}>
            <option value="system">{t("System")}</option>
            <option value="light">{t("Light")}</option>
            <option value="dark">{t("Dark")}</option>
          </select>
        </label>
        {user && (
          <button type="button" className="logout-btn" onClick={handleLogout}>
            {t("Logout")}
          </button>
        )}
      </div>
      {user && error && <p className="auth-error header-error" role="alert">{t(error)}</p>}
    </header>
  );
}
