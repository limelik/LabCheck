import { useState } from "react";
import AdminSidebar from "./AdminSidebar";
import { usePreferences } from "../../i18n/preferences.js";

export default function ManageGroups() {
  const { t } = usePreferences();

  const [groups, setGroups] = useState([
    { id: 1, name: "TT319", subgroups: [1] },
    { id: 2, name: "TT320", subgroups: [1] },
  ]);

  const [newName, setNewName] = useState("");

  const addGroup = () => {
    if (!newName.trim()) return;

    setGroups([
      ...groups,
      {
        id: Date.now(),
        name: newName.toUpperCase(),
        subgroups: [1], // default first subgroup
      },
    ]);

    setNewName("");
  };

  const addSubgroup = (groupId) => {
    setGroups(
      groups.map((g) =>
        g.id === groupId
          ? { ...g, subgroups: [...g.subgroups, g.subgroups.length + 1] }
          : g
      )
    );
  };

  const removeSubgroup = (groupId, subId) => {
    setGroups(
      groups.map((g) =>
        g.id === groupId
          ? {
              ...g,
              subgroups:
                g.subgroups.length > 1
                  ? g.subgroups.filter((s) => s !== subId)
                  : g.subgroups,
            }
          : g
      )
    );
  };

  return (
    <div className="teacher-layout">
      <AdminSidebar />

      <main className="teacher-main">
        <h1 className="page-title">{t("Manage Groups")}</h1>

        {/* ADD GROUP FORM */}
        <div className="card" style={{ marginBottom: "1.5rem" }}>
          <h3>{t("Add New Group")}</h3>

          <div style={{ display: "flex", gap: "1rem", marginTop: "0.75rem" }}>
            <input
              type="text"
              placeholder={t("Group Name (e.g., TT319)")}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="form-input"
            />

            <button className="primary-button" onClick={addGroup}>
              {t("Add")}
            </button>
          </div>
        </div>

        {/* GROUP TABLE */}
        <div className="card">
          <table className="admin-table">
            <thead>
              <tr>
                <th>{t("Group")}</th>
                <th>{t("Labs")}</th>
                <th style={{ width: "150px" }}>{t("Actions")}</th>
              </tr>
            </thead>

            <tbody>
              {groups.map((g) => (
                <tr key={g.id}>
                  <td>{g.name}</td>

                  <td>
                    <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                      {g.subgroups.map((sub) => (
                        <div
                          key={sub}
                          className="subgroup-pill"
                          style={{
                            background: "var(--button-neutral)",
                            borderRadius: "8px",
                            padding: "4px 8px",
                            fontSize: "0.85rem",
                            display: "flex",
                            alignItems: "center",
                          }}
                        >
                          {t("Lab Group {0}", sub)}
                          {g.subgroups.length > 1 && (
                            <button
                              onClick={() => removeSubgroup(g.id, sub)}
                              style={{
                                marginLeft: "6px",
                                border: "none",
                                background: "transparent",
                                cursor: "pointer",
                              }}
                            >
                              ✖
                            </button>
                          )}
                        </div>
                      ))}

                      <button
                        className="small-button"
                        onClick={() => addSubgroup(g.id)}
                      >
                        {t("➕ Add")}
                      </button>
                    </div>
                  </td>

                  <td>
                    <div style={{ display: "flex", gap: "0.5rem" }}>
                      <button className="table-btn edit">{t("Edit")}</button>
                      <button className="table-btn delete">{t("Delete")}</button>
                    </div>
                  </td>
                </tr>
              ))}

              {groups.length === 0 && (
                <tr>
                  <td colSpan="3" style={{ textAlign: "center" }}>
                    {t("No groups found")}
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
