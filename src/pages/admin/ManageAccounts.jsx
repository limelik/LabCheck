import { useCallback, useEffect, useState } from "react";
import AdminSidebar from "./AdminSidebar.jsx";
import { apiRequest } from "../../lib/api.js";
import { useLabChange } from "../../context/LabChangeContext.jsx";
import "./ManageAccounts.css";
import { usePreferences } from "../../i18n/preferences.js";

const roleLabels = { STUDENT: "Student", TEACHER: "Teacher", ADMIN: "Admin" };

function AccountCard({ account, onSaved }) {
  const { language, locale, t } = usePreferences();
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState(account);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const isAdmin = account.role === "ADMIN";
  const change = (key, value) => setDraft((current) => ({ ...current, [key]: value }));

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await apiRequest(`/api/admin/accounts/${account.id}`, {
        method: "PATCH",
        body: JSON.stringify({ firstName: draft.firstName, lastName: draft.lastName,
          isActive: draft.isActive, approvalStatus: draft.approvalStatus }),
      });
      await onSaved();
      setMessage("Account updated.");
    } catch (err) {
      setError(err.message || "Could not update this account.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <article className="card account-card">
      <div className="account-summary">
        <div className="account-identity">
          <h3>{account.firstName} {account.lastName}</h3>
          <div className="placement-meta">{account.email}</div>
          <div className="placement-meta">{t(roleLabels[account.role] ?? account.role)}{account.groupCode ? ` · ${account.groupCode}` : ""}</div>
        </div>
        <div className="chip-row">
          <span className="placement-chip">{account.isActive ? t("Active") : t("Inactive")}</span>
          {!account.emailVerifiedAt && <span className="placement-chip">{t("Email unverified")}</span>}
        </div>
        <button className="table-btn edit" aria-expanded={expanded} aria-controls={`account-${account.id}`}
          disabled={saving} onClick={() => {
            if (!expanded) { setDraft(account); setError(""); setMessage(""); }
            setExpanded(!expanded);
          }}>{expanded ? t("Hide details") : t("Details")}</button>
      </div>
      {expanded && (
        <form id={`account-${account.id}`} className="account-details" onSubmit={save}>
          <div className="admin-form-grid">
            <label>{t("First name")}<input className="form-input" required maxLength={100} value={draft.firstName ?? ""}
              disabled={saving} onChange={(event) => change("firstName", event.target.value)} /></label>
            <label>{t("Last name")}<input className="form-input" required maxLength={100} value={draft.lastName ?? ""}
              disabled={saving} onChange={(event) => change("lastName", event.target.value)} /></label>
            <label>{t("Account status")}<select className="form-input" value={draft.isActive ? "active" : "inactive"}
              disabled={saving || isAdmin} onChange={(event) => change("isActive", event.target.value === "active")}>
              <option value="active">{t("Active")}</option><option value="inactive">{t("Inactive")}</option>
            </select></label>
            <label>{t("Approval")}<select className="form-input" value={draft.approvalStatus} disabled={saving || isAdmin}
              onChange={(event) => change("approvalStatus", event.target.value)}>
              <option value="PENDING">{t("Pending")}</option>
              <option value="APPROVED" disabled={!account.emailVerifiedAt}>{t("Approved")}</option>
              <option value="REJECTED">{t("Rejected")}</option>
            </select></label>
          </div>
          <dl className="account-facts">
            <div><dt>{t("Email verification")}</dt><dd>{account.emailVerifiedAt ? t("Verified") : t("Awaiting verification")}</dd></div>
            <div><dt>{t("Last login")}</dt><dd>{account.lastLoginAt ? new Date(account.lastLoginAt).toLocaleString(language === "hy" ? locale : undefined) : t("Never")}</dd></div>
            {account.groupCode && <div><dt>{t("Academic group")}</dt><dd>{account.groupCode}</dd></div>}
          </dl>
          {error && <p className="auth-error" role="alert">{t(error)}</p>}
          {message && <p role="status">{t(message)}</p>}
          <div className="chip-row">
            <button className="primary-button" disabled={saving}>{saving ? t("Saving...") : t("Save changes")}</button>
            <button type="button" className="table-btn" disabled={saving} onClick={() => {
              setDraft(account); setExpanded(false); setError(""); setMessage("");
            }}>{t("Cancel")}</button>
          </div>
        </form>
      )}
    </article>
  );
}

export default function ManageAccounts() {
  const { t } = usePreferences();
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [group, setGroup] = useState("");
  const { refresh: refreshData } = useLabChange();
  const load = useCallback(async () => {
    const { users } = await apiRequest("/api/admin/accounts");
    setAccounts(users);
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest("/api/admin/accounts")
      .then(({ users }) => { if (active) setAccounts(users); })
      .catch((err) => { if (active) setError(err.message || "Could not load accounts."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const onSaved = async () => {
    await load();
    await refreshData({ background: true });
  };
  const query = search.trim().toLowerCase();
  const groups = [...new Set(accounts.map((account) => account.groupCode).filter(Boolean))].sort();
  const filtered = accounts.filter((account) =>
    (!role || account.role === role) &&
    (!group || account.groupCode === group) &&
    (!status || (status === "active" ? account.isActive : !account.isActive)) &&
    (!query || `${account.firstName} ${account.lastName} ${account.email} ${account.groupCode ?? ""}`.toLowerCase().includes(query))
  );

  return (
    <div className="teacher-layout">
      <AdminSidebar />
      <main className="teacher-main">
        <h1 className="page-title">{t("Accounts")}</h1>
        <div className="card account-filters">
          <div className="admin-form-grid">
            <label>{t("Search")}<input type="search" className="form-input" placeholder={t("Name or email")} value={search} onChange={(event) => setSearch(event.target.value)} /></label>
            <label>{t("Role")}<select className="form-input" value={role} onChange={(event) => setRole(event.target.value)}>
              <option value="">{t("All roles")}</option>{["STUDENT", "TEACHER", "ADMIN"].map((value) => <option key={value} value={value}>{t(roleLabels[value])}</option>)}
            </select></label>
            <label>{t("Status")}<select className="form-input" value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="">{t("All statuses")}</option><option value="active">{t("Active")}</option><option value="inactive">{t("Inactive")}</option>
            </select></label>
            <label>{t("Academic group")}<select className="form-input" value={group} onChange={(event) => setGroup(event.target.value)}>
              <option value="">{t("All groups")}</option>{groups.map((value) => <option key={value} value={value}>{value}</option>)}
            </select></label>
          </div>
          <div className="account-filter-footer">
            <span className="placement-meta">{t("{0} of {1} accounts", filtered.length, accounts.length)}</span>
            <button className="table-btn" onClick={() => { setSearch(""); setRole(""); setStatus(""); setGroup(""); }}>{t("Clear filters")}</button>
          </div>
        </div>
        {error && <div className="auth-error" role="alert">{t(error)}<button className="table-btn" onClick={() => {
          setError(""); setLoading(true);
          load().catch((err) => setError(err.message)).finally(() => setLoading(false));
        }}>{t("Retry")}</button></div>}
        {loading ? <p role="status">{t("Loading accounts...")}</p> : !error && (
          <div className="structure-stack">
            {filtered.map((account) => <AccountCard key={account.id} account={account} onSaved={onSaved} />)}
            {!filtered.length && <div className="card">{t("No accounts match these filters.")}</div>}
          </div>
        )}
      </main>
    </div>
  );
}
