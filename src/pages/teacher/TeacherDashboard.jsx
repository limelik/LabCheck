import { useMemo, useState } from "react";
import DashboardLayout from "../../layout/DashboardLayout.jsx";
import TeacherHome from "./TeacherHome.jsx";
import TeacherSidebar from "./TeacherSidebar.jsx";
import TeacherLabManager from "./TeacherLabManager.jsx";
import TeacherProgressTable from "./TeacherProgressTable.jsx";
import TeacherFinalExam from "./TeacherFinalExam.jsx";
import { useLabChange } from "../../context/LabChangeContext.jsx";
import { usePreferences } from "../../i18n/preferences.js";

function formatTimestamp(value, locale) {
  return new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function getStatusBadgeClass(status) {
  if (status === "APPROVED") return "status-badge status-badge-approved";
  if (status === "REJECTED") return "status-badge status-badge-rejected";
  return "status-badge status-badge-pending";
}

export default function TeacherDashboard() {
  const { t } = usePreferences();
  const {
    approveLabChangeRequest,
    currentTeacher,
    getEnrichedEnrollmentById,
    isLabGroupMidtermLocked,
    labChangeRequests,
    rejectLabChangeRequest,
    teacherAssignments,
    selectMidtermForOffering,
  } = useLabChange();

  const [selectedSubject, setSelectedSubject] = useState(null);
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [selectedOffering, setSelectedOffering] = useState(null);
  const [selectedSubgroup, setSelectedSubgroup] = useState(null);
  const [progressTarget, setProgressTarget] = useState(null);
  const navigateToMissing = (target) => {
    setProgressTarget({ ...target });
    if (target.field === "labs") {
      setView("labs");
    } else {
      setSelectedSubgroup(target.labGroupId);
      setView("progress");
    }
  };
  const [view, setView] = useState("labs");
  const canShowFinalExam = selectedOffering !== null && selectedSubgroup !== null &&
    isLabGroupMidtermLocked(selectedOffering, selectedSubgroup, 2);

  const openHome = () => {
    setSelectedSubject(null);
    setSelectedGroup(null);
    setSelectedOffering(null);
    setSelectedSubgroup(null);
    setProgressTarget(null);
    setView("labs");
  };
  const openClass = (offering, nextView, subgroupId, midtermNo) => {
    setSelectedSubject(offering.subjectId);
    setSelectedGroup(offering.academicGroupId);
    setSelectedOffering(offering.id);
    setSelectedSubgroup(subgroupId);
    setProgressTarget(null);
    selectMidtermForOffering(offering.id, midtermNo);
    setView(nextView);
  };

  const teacherOfferingIds = useMemo(
    () =>
      new Set(
        teacherAssignments
          .filter((assignment) => assignment.teacherId === currentTeacher.id)
          .map((assignment) => assignment.subjectOfferingId)
      ),
    [currentTeacher.id, teacherAssignments]
  );

  const requestRows = useMemo(
    () =>
      labChangeRequests
        .map((request) => ({
          request,
          enrollmentRow: getEnrichedEnrollmentById(request.studentSubjectEnrollmentId),
        }))
        .filter(
          (row) =>
            row.enrollmentRow !== null &&
            teacherOfferingIds.has(row.enrollmentRow.offering.id)
        )
        .sort(
          (left, right) =>
            new Date(right.request.requestedAt).getTime() -
            new Date(left.request.requestedAt).getTime()
        ),
    [getEnrichedEnrollmentById, labChangeRequests, teacherOfferingIds]
  );

  const pendingRows = requestRows.filter((row) => row.request.status === "PENDING");
  const recentDecisionRows = requestRows.filter((row) => row.request.status !== "PENDING");

  const approveRequest = async (requestId) => {
    const result = await approveLabChangeRequest(requestId);

    if (!result.ok) {
      alert(t(result.message));
    }
  };

  const rejectRequest = async (requestId) => {
    const result = await rejectLabChangeRequest(requestId);

    if (!result.ok) {
      alert(t(result.message));
    }
  };

  return (
    <DashboardLayout>
      <div className="teacher-layout">
        <TeacherSidebar
          canShowFinalExam={canShowFinalExam}
          onOpenHome={openHome}
          pendingRequestCount={pendingRows.length}
          selectedGroup={selectedGroup}
          selectedOffering={selectedOffering}
          selectedSubject={selectedSubject}
          selectedSubgroup={selectedSubgroup}
          setSelectedGroup={setSelectedGroup}
          setSelectedOffering={setSelectedOffering}
          setSelectedSubject={setSelectedSubject}
          setSelectedSubgroup={setSelectedSubgroup}
          setView={setView}
          view={view}
        />

        <div className="teacher-main">
          {view === "requests" && (
            <TeacherRequestQueue
              approveRequest={approveRequest}
              pendingRows={pendingRows}
              recentDecisionRows={recentDecisionRows}
              rejectRequest={rejectRequest}
            />
          )}

          {view !== "requests" && !selectedSubject && (
            <TeacherHome onOpenClass={openClass} />
          )}

          {view !== "requests" && selectedSubject && !selectedGroup && (
            <p className="placeholder">{t("Select a group.")}</p>
          )}

          {view !== "requests" && selectedSubject && selectedGroup && !selectedOffering && (
            <p className="placeholder">{t("Select an academic year and semester offering.")}</p>
          )}

          {view !== "requests" && selectedOffering && !selectedSubgroup && (
            <>
              <TeacherLabManager
                key={selectedOffering}
                groupId={selectedGroup}
                offeringId={selectedOffering}
                onNavigateToMissing={navigateToMissing}
                progressTarget={progressTarget}
              />
              <p className="placeholder" style={{ marginTop: "1rem" }}>
                {t("Select a subgroup on left to open Progress Overview.")}
              </p>
            </>
          )}

          {view !== "requests" &&
            selectedSubject &&
            selectedGroup &&
            selectedOffering &&
            selectedSubgroup &&
            view === "labs" && (
              <TeacherLabManager
                key={selectedOffering}
                groupId={selectedGroup}
                offeringId={selectedOffering}
                onNavigateToMissing={navigateToMissing}
                progressTarget={progressTarget}
              />
            )}

          {view !== "requests" &&
            selectedSubject &&
            selectedGroup &&
            selectedOffering &&
            selectedSubgroup &&
            view === "progress" && (
              <TeacherProgressTable
                groupId={selectedGroup}
                offeringId={selectedOffering}
                onOpenFinalExam={canShowFinalExam ? () => setView("finalExam") : undefined}
                onNavigateToMissing={navigateToMissing}
                progressTarget={progressTarget}
                subgroupId={selectedSubgroup}
              />
            )}

          {view === "finalExam" && canShowFinalExam && (
            <TeacherFinalExam
              key={`${selectedOffering}:${selectedSubgroup}`}
              offeringId={selectedOffering}
              labGroupId={selectedSubgroup}
              onBack={() => {
                selectMidtermForOffering(selectedOffering, 2);
                setView("progress");
              }}
            />
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}

function TeacherRequestQueue({
  approveRequest,
  pendingRows,
  recentDecisionRows,
  rejectRequest,
}) {
  const { locale, t } = usePreferences();
  return (
    <div>
      <div className="student-card">
        <div className="placement-card-header">
          <div>
            <h2 className="student-card-title" style={{ marginBottom: "0.35rem" }}>
              {t("Pending Lab Change Requests")}
            </h2>
            <div className="placement-meta">
              Approve moves `student_subject_enrollments.lab_group_id`. Reject keeps enrollment
              unchanged.
            </div>
          </div>
          <span className="placement-chip">{t("{0} pending", pendingRows.length)}</span>
        </div>

        <table className="admin-table">
          <thead>
            <tr>
              <th>{t("Student")}</th>
              <th>{t("Offering")}</th>
              <th>{t("Current Lab")}</th>
              <th>{t("Requested Lab")}</th>
              <th>{t("Requested At")}</th>
              <th>{t("Actions")}</th>
            </tr>
          </thead>
          <tbody>
            {pendingRows.length === 0 ? (
              <tr>
                <td colSpan="6" style={{ textAlign: "center" }}>
                  {t("No pending requests in your offerings.")}
                </td>
              </tr>
            ) : (
              pendingRows.map(({ enrollmentRow, request }) => (
                <tr key={request.id}>
                  <td>{enrollmentRow.studentName}</td>
                  <td>
                    {enrollmentRow.subject.name} ({enrollmentRow.academicGroup.code})
                    <div className="placement-meta">
                      {enrollmentRow.offering.academicYear} · {t(enrollmentRow.offering.semester)}
                    </div>
                  </td>
                  <td>{request.currentLabGroupId}</td>
                  <td>{request.requestedLabGroupId}</td>
                  <td>{formatTimestamp(request.requestedAt, locale)}</td>
                  <td>
                    <div style={{ display: "flex", gap: "0.5rem" }}>
                      <button className="table-btn edit" onClick={() => approveRequest(request.id)}>
                        {t("Approve")}
                      </button>
                      <button
                        className="table-btn delete"
                        onClick={() => rejectRequest(request.id)}
                      >
                        {t("Reject")}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="student-card" style={{ marginTop: "1.5rem" }}>
        <div className="placement-card-header">
          <h2 className="student-card-title" style={{ marginBottom: 0 }}>
            {t("Recent Decisions")}
          </h2>
          <span className="placement-chip">{t("{0} decided", recentDecisionRows.length)}</span>
        </div>

        <table className="admin-table">
          <thead>
            <tr>
              <th>{t("Student")}</th>
              <th>{t("Offering")}</th>
              <th>{t("Status")}</th>
              <th>{t("Requested Lab")}</th>
              <th>{t("Decided At")}</th>
            </tr>
          </thead>
          <tbody>
            {recentDecisionRows.length === 0 ? (
              <tr>
                <td colSpan="5" style={{ textAlign: "center" }}>
                  {t("No decisions yet.")}
                </td>
              </tr>
            ) : (
              recentDecisionRows.map(({ enrollmentRow, request }) => (
                <tr key={request.id}>
                  <td>{enrollmentRow.studentName}</td>
                  <td>
                    {enrollmentRow.subject.name} ({enrollmentRow.academicGroup.code})
                    <div className="placement-meta">
                      {enrollmentRow.offering.academicYear} · {t(enrollmentRow.offering.semester)}
                    </div>
                  </td>
                  <td>
                    <span className={getStatusBadgeClass(request.status)}>{t(request.status)}</span>
                  </td>
                  <td>{request.requestedLabGroupId}</td>
                  <td>{request.decidedAt ? formatTimestamp(request.decidedAt, locale) : "-"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
