import { NavLink } from "react-router-dom";
import { usePreferences } from "../../i18n/preferences.js";

export default function AdminSidebar() {
  const { t } = usePreferences();
  const itemStyle = ({ isActive }) =>
    "subject-pill" + (isActive ? " subject-pill-active" : "");

  return (
    <aside className="student-sidebar">
      <h3 className="sidebar-section-title">{t("Admin Panel")}</h3>

      <nav className="student-subject-list">
        <NavLink to="/admin" className={itemStyle}>
          {t("Dashboard")}
        </NavLink>
        <NavLink to="/admin/academic-structure" className={itemStyle}>
          {t("Academic Structure")}
        </NavLink>
        <NavLink to="/admin/course-offerings" className={itemStyle}>
          {t("Course Offerings")}
        </NavLink>
        <NavLink to="/admin/teacher-coverage" className={itemStyle}>
          {t("Teacher Coverage")}
        </NavLink>
        <NavLink to="/admin/accounts" className={itemStyle}>
          {t("Accounts")}
        </NavLink>
      </nav>
    </aside>
  );
}
