import { useState } from "react";
import AdminSidebar from "./AdminSidebar";
import { usePreferences } from "../../i18n/preferences.js";

const initialDepartments = [
  { id: 1, name: "Computer Science", short: "CS" },
  { id: 2, name: "Information Technology", short: "IT" },
  { id: 3, name: "Cybersecurity", short: "CYB" },
];

export default function ManageSubjects() {
  const { t } = usePreferences();
  const [departments] = useState(initialDepartments);

  const [subjects, setSubjects] = useState([
    { id: 1, name: "Cybersecurity", departmentId: 3 },
    { id: 2, name: "Data Structures", departmentId: 1 },
  ]);

  const [newName, setNewName] = useState("");
  const [newDept, setNewDept] = useState("");

  const addSubject = () => {
    if (!newName.trim() || !newDept) return;

    setSubjects([
      ...subjects,
      {
        id: Date.now(),
        name: newName.trim(),
        departmentId: Number(newDept),
      },
    ]);

    setNewName("");
    setNewDept("");
  };

  const deleteSubject = (id) => {
    setSubjects(subjects.filter((s) => s.id !== id));
  };

  return (
    <div className="teacher-layout">
      <AdminSidebar />

      <main className="teacher-main">
        <h1 className="page-title">{t("Manage Subjects")}</h1>

        {/* ADD SUBJECT */}
        <div className="card" style={{ marginBottom: "1.5rem" }}>
          <h3>{t("Add New Subject")}</h3>

          <div style={{ display: "flex", gap: "1rem", marginTop: "0.75rem" }}>
            <input
              type="text"
              placeholder={t("Subject Name")}
              className="form-input"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />

            <select
              className="form-input"
              value={newDept}
              onChange={(e) => setNewDept(e.target.value)}
            >
              <option value="">{t("Department")}</option>

              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>

            <button className="primary-button" onClick={addSubject}>
              {t("Add")}
            </button>
          </div>
        </div>

        {/* SUBJECT TABLE */}
        <div className="card">
          <table className="admin-table">
            <thead>
              <tr>
                <th>{t("Subject Name")}</th>
                <th>{t("Department")}</th>
                <th style={{ width: "150px" }}>{t("Actions")}</th>
              </tr>
            </thead>

            <tbody>
              {subjects.map((s) => (
                <tr key={s.id}>
                  <td>{s.name}</td>

                  <td>
                    {departments.find((d) => d.id === s.departmentId)?.name ||
                      t("Unknown")}
                  </td>

                  <td>
                    <div style={{ display: "flex", gap: "0.5rem" }}>
                      <button className="table-btn edit">{t("Edit")}</button>
                      <button
                        className="table-btn delete"
                        onClick={() => deleteSubject(s.id)}
                      >
                        {t("Delete")}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}

              {subjects.length === 0 && (
                <tr>
                  <td colSpan="3" style={{ textAlign: "center" }}>
                    {t("No subjects found")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}
