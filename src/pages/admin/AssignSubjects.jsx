import { useMemo, useState } from "react";
import AdminSidebar from "./AdminSidebar.jsx";
import { useLabChange } from "../../context/LabChangeContext.jsx";
import { usePreferences } from "../../i18n/preferences.js";

export default function AssignSubjects() {
  const { t } = usePreferences();
  const {
    academicGroups,
    createOffering,
    getOfferingCoverage,
    getOfferingEnrollments,
    labChangeRequests,
    offerings,
    subjectCatalog,
    subjectsById,
    toggleOfferingActive,
  } = useLabChange();

  const [selectedGroup, setSelectedGroup] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("");
  const [academicYear, setAcademicYear] = useState("2026-2027");
  const [semester, setSemester] = useState("Fall");
  const [formMessage, setFormMessage] = useState("");

  const offeringRows = useMemo(
    () =>
      offerings.map((offering) => {
        const enrollments = getOfferingEnrollments(offering.id);
        const coverage = getOfferingCoverage(offering.id);
        const pendingRequests = labChangeRequests.filter((request) => {
          const enrollment = enrollments.find(
            (item) => item.enrollment.id === request.studentSubjectEnrollmentId
          );
          return enrollment && request.status === "PENDING";
        }).length;

        return {
          offering,
          subject: subjectsById[offering.subjectId],
          academicGroup: academicGroups.find((group) => group.id === offering.academicGroupId),
          enrollments,
          coverage,
          pendingRequests,
          exceptionCount: enrollments.filter((item) => item.isException).length,
        };
      }),
    [academicGroups, getOfferingCoverage, getOfferingEnrollments, labChangeRequests, offerings, subjectsById]
  );

  const addOffering = async () => {
    const result = await createOffering({
      academicGroupId: selectedGroup,
      academicYear,
      semester,
      subjectId: selectedSubject,
    });

    if (!result.ok) {
      setFormMessage(result.message);
      return;
    }

    setFormMessage("Offering created. Students auto-enrolled and auto-placed into labs.");
    setSelectedGroup("");
    setSelectedSubject("");
    setAcademicYear("2026-2027");
    setSemester("Fall");
  };

  return (
    <div className="teacher-layout">
      <AdminSidebar />

      <main className="teacher-main">
        <h1 className="page-title">{t("Course Offerings")}</h1>

        <div className="card" style={{ marginBottom: "1.5rem" }}>
          <div className="placement-card-header">
            <div>
              <h3 style={{ marginBottom: "0.35rem" }}>{t("Create offering")}</h3>
            </div>
          </div>

          <div className="admin-form-grid">
            <select
              className="form-input"
              value={selectedSubject}
              onChange={(event) => setSelectedSubject(event.target.value)}
            >
              <option value="">{t("Select subject")}</option>
              {subjectCatalog.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.code} - {subject.name}
                </option>
              ))}
            </select>

            <select
              className="form-input"
              value={selectedGroup}
              onChange={(event) => setSelectedGroup(event.target.value)}
            >
              <option value="">{t("Select academic group")}</option>
              {academicGroups.map((group) => (
                <option key={group.id} value={group.id}>
                  {group.code}
                </option>
              ))}
            </select>

            <input
              className="form-input"
              value={academicYear}
              onChange={(event) => setAcademicYear(event.target.value)}
              placeholder={t("Academic year")}
            />

            <select
              className="form-input"
              value={semester}
              onChange={(event) => setSemester(event.target.value)}
            >
              <option value="Fall">{t("Fall")}</option>
              <option value="Spring">{t("Spring")}</option>
            </select>

            <button
              className="primary-button"
              disabled={!selectedGroup || !selectedSubject || !academicYear || !semester}
              onClick={addOffering}
            >
              {t("Create Offering")}
            </button>
          </div>

          {formMessage && (
            <p className="student-helper-text" style={{ marginBottom: 0 }}>
              {t(formMessage)}
            </p>
          )}
        </div>

        <div className="card">
          <table className="admin-table">
            <thead>
              <tr>
                <th>{t("Offering")}</th>
                <th>{t("Group")}</th>
                <th>{t("Auto Labs")}</th>
                <th>{t("Students")}</th>
                <th>{t("Teacher Coverage")}</th>
                <th>{t("Exceptions")}</th>
                <th>{t("Pending Requests")}</th>
                <th>{t("Status")}</th>
              </tr>
            </thead>

            <tbody>
              {offeringRows.map((row) => (
                <tr key={row.offering.id}>
                  <td>
                    {row.subject.name}
                    <div className="placement-meta">
                      {row.offering.academicYear} • {t(row.offering.semester)}
                    </div>
                  </td>
                  <td>{row.academicGroup.code}</td>
                  <td>{row.academicGroup.recommendedLabCount}</td>
                  <td>{row.enrollments.length}</td>
                  <td>
                    {row.coverage.coveredCount}/{row.coverage.totalCount}
                  </td>
                  <td>{row.exceptionCount}</td>
                  <td>{row.pendingRequests}</td>
                  <td>
                    <button
                      className={
                        row.offering.isActive ? "table-btn edit" : "table-btn delete"
                      }
                      onClick={() => toggleOfferingActive(row.offering.id)}
                    >
                      {row.offering.isActive ? t("Active") : t("Inactive")}
                    </button>
                  </td>
                </tr>
              ))}

              {offeringRows.length === 0 && (
                <tr>
                  <td colSpan="8" style={{ textAlign: "center" }}>
                    {t("No offerings found.")}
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
