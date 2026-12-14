import AttachmentLinks from "../../components/AttachmentLinks.jsx";
import { useMemo, useState } from "react";
import DashboardLayout from "../../layout/DashboardLayout.jsx";
import { getLabNumber, getLabTitle } from "../../data/labData.js";
import { useLabChange } from "../../context/LabChangeContext.jsx";
import { usePreferences } from "../../i18n/preferences.js";

const VIEWS = {
  OVERVIEW: "overview",
  PROGRESS: "progress",
  REQUESTS: "requests",
  SUBJECT_LABS: "subject_labs",
};

function getStatusBadgeClass(status) {
  if (status === "APPROVED") return "status-badge status-badge-approved";
  if (status === "REJECTED") return "status-badge status-badge-rejected";
  if (status === "PENDING") return "status-badge status-badge-pending";
  return "status-badge status-badge-neutral";
}

export default function StudentDashboard() {
  const { t } = usePreferences();
  const {
    createLabChangeRequest,
    currentStudent,
    enrollments,
    getEnrichedEnrollment,
    labsByOffering,
    teacherProgressByOffering,
  } = useLabChange();

  const [view, setView] = useState(VIEWS.OVERVIEW);
  const [selectedEnrollmentId, setSelectedEnrollmentId] = useState(null);

  const subjectPlacements = useMemo(
    () =>
      enrollments
        .filter((enrollment) => enrollment.studentId === currentStudent.id)
        .map(getEnrichedEnrollment)
        .sort((left, right) =>
          left.subject.name.localeCompare(right.subject.name) ||
          right.offering.academicYear.localeCompare(left.offering.academicYear) ||
          left.offering.semester.localeCompare(right.offering.semester)
        ),
    [currentStudent.id, enrollments, getEnrichedEnrollment]
  );

  const selectedPlacement = useMemo(
    () => subjectPlacements.find((item) => item.enrollment.id === selectedEnrollmentId) ?? null,
    [selectedEnrollmentId, subjectPlacements]
  );

  const selectedSubject = selectedPlacement?.subject ?? null;

  const { completedCount, pendingCount, pendingRequestCount } = useMemo(() => {
    let completed = 0;
    let pending = 0;
    for (const placement of subjectPlacements) {
      const assignedLabs = labsByOffering[placement.offering.id] ?? [];
      const progressRows = Object.values(
        teacherProgressByOffering[placement.offering.id] ?? {}
      ).flatMap((section) => section.students);
      const studentProgress = progressRows.find(
        (student) => student.enrollmentId === placement.enrollment.id
      );
      for (const lab of assignedLabs) {
        if (Number.isInteger(studentProgress?.labs?.[lab.id]?.grade)) completed++;
        else pending++;
      }
    }

    return {
      completedCount: completed,
      pendingCount: pending,
      pendingRequestCount: subjectPlacements.filter(
        (item) => item.latestRequest?.status === "PENDING"
      ).length,
    };
  }, [labsByOffering, subjectPlacements, teacherProgressByOffering]);

  return (
    <DashboardLayout>
      <div className="student-layout">
        <aside className="student-sidebar">
          <h3 className="sidebar-section-title">{t("My Subjects")}</h3>
          <div className="student-subject-list">
            {subjectPlacements.map((placement) => (
              <button
                key={placement.enrollment.id}
                className={
                  "subject-pill" +
                  (placement.enrollment.id === selectedEnrollmentId ? " subject-pill-active" : "")
                }
                onClick={() => {
                  setSelectedEnrollmentId(placement.enrollment.id);
                  setView(VIEWS.SUBJECT_LABS);
                }}
              >
                {placement.subject.name}
              </button>
            ))}
          </div>

          <div className="student-sidebar-divider" />

          <button
            className={
              "subject-pill" + (view === VIEWS.PROGRESS ? " subject-pill-active" : "")
            }
            onClick={() => setView(VIEWS.PROGRESS)}
          >
            {t("Progress Overview")}
          </button>

          <button
            className={
              "subject-pill" + (view === VIEWS.REQUESTS ? " subject-pill-active" : "")
            }
            onClick={() => setView(VIEWS.REQUESTS)}
            style={{ marginTop: "0.5rem" }}
          >
            {t("Lab Change Requests")}
          </button>
        </aside>

        <section className="student-main">
          {view === VIEWS.OVERVIEW && (
            <StudentOverview
              completedCount={completedCount}
              pendingCount={pendingCount}
              pendingRequestCount={pendingRequestCount}
              studentName={`${currentStudent.firstName} ${currentStudent.lastName}`}
              subjectPlacements={subjectPlacements}
            />
          )}

          {view === VIEWS.SUBJECT_LABS && selectedSubject && selectedPlacement && (
            <SubjectLabs
              labsByOffering={labsByOffering}
              placement={selectedPlacement}
              subject={selectedSubject}
            />
          )}

          {view === VIEWS.REQUESTS && (
            <StudentRequestPage
              createLabChangeRequest={createLabChangeRequest}
              subjectPlacements={subjectPlacements}
            />
          )}

          {view === VIEWS.PROGRESS && (
            <StudentProgressOverview
              labsByOffering={labsByOffering}
              placements={subjectPlacements}
              teacherProgressByOffering={teacherProgressByOffering}
            />
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}

function StudentOverview({
  completedCount,
  pendingCount,
  pendingRequestCount,
  studentName,
  subjectPlacements,
}) {
  const { t } = usePreferences();
  return (
    <div className="student-panel">
      <section className="student-welcome">
        <div className="student-welcome-copy">
          <p className="student-welcome-kicker">{t("Student dashboard")}</p>
          <h1>{t("Welcome back, {0}!", studentName.split(" ")[0])}</h1>
          <p className="student-welcome-description">
            {t("Your lab progress, current groups, and next steps — all in one place.")}
          </p>
          <div className="student-welcome-meta">
            <span><span className="student-welcome-dot" />{t("{0} active subjects", subjectPlacements.length)}</span>
            <span>{t("{0} labs completed", completedCount)}</span>
          </div>
        </div>
        <div className="student-welcome-mark" aria-hidden="true">LC</div>
      </section>

      <div className="student-card">
        <h2 className="student-card-title">{t("Quick Stats")}</h2>
        <div className="quick-stats-row">
          <div className="quick-stat-card quick-stat-completed">
            <div className="quick-stat-label">{t("Completed Labs")}</div>
            <div className="quick-stat-value">{completedCount}</div>
          </div>

          <div className="quick-stat-card quick-stat-pending">
            <div className="quick-stat-label">{t("Pending Labs")}</div>
            <div className="quick-stat-value">{pendingCount}</div>
          </div>

          <div className="quick-stat-card quick-stat-request">
            <div className="quick-stat-label">{t("Pending Requests")}</div>
            <div className="quick-stat-value">{pendingRequestCount}</div>
          </div>
        </div>
      </div>

      <div className="student-card">
        <h2 className="student-card-title">{t("Current Lab Membership")}</h2>
        <table className="admin-table">
          <thead>
            <tr>
              <th>{t("Subject")}</th>
              <th>{t("Current Lab")}</th>
              <th>{t("Request Status")}</th>
            </tr>
          </thead>
          <tbody>
            {subjectPlacements.map((placement) => (
              <tr key={placement.enrollment.id}>
                <td>{placement.subject.name}</td>
                <td>{placement.currentLabGroup.code}</td>
                <td>
                  <span className={getStatusBadgeClass(placement.latestRequest?.status)}>
                    {t(placement.latestRequest?.status ?? "NO REQUEST")}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SubjectLabs({ labsByOffering, placement, subject }) {
  const { t } = usePreferences();
  const { isFirstMidtermLockedForOffering } = useLabChange();
  const subjectLabs = labsByOffering[placement.offering.id] ?? [];
  const visibleLabs = isFirstMidtermLockedForOffering(placement.offering.id)
    ? subjectLabs
    : subjectLabs.filter((lab) => (lab.midtermNo ?? 1) === 1);
  return (
    <div className="student-panel">
      <header className="student-header">
        <h1>{t("{0} - Lab Assignments", subject.name)}</h1>
      </header>

      <div className="student-card">
        <div className="placement-card-header">
          <div>
            <h2 className="student-card-title" style={{ marginBottom: "0.35rem" }}>
              {t("Current Lab")}
            </h2>
            <div className="placement-meta">
              {placement.academicGroup.code} • {placement.offering.academicYear} • {t(placement.offering.semester)}
            </div>
          </div>
          <span className="placement-chip">{placement.currentLabGroup.code}</span>
        </div>
      </div>

      <div className="lab-list">
        {visibleLabs.map((lab) => (
          <article key={lab.id} className="lab-card">
            <h3 className="lab-title">{t("Midterm {0} · {1}", lab.midtermNo ?? 1, getLabTitle(lab, t))}</h3>
            {lab.description && <p className="lab-description">{lab.description}</p>}

            {(lab.attachments ?? []).length > 0 && (
              <div className="student-lab-files">
                {lab.attachments.map((file) => (
                  <AttachmentLinks key={file.id} file={file} />
                ))}
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}

function StudentRequestPage({ createLabChangeRequest, subjectPlacements }) {
  const { t } = usePreferences();
  return (
    <div className="student-panel">
      <header className="student-header">
        <h1>{t("Lab Change Requests")}</h1>
      </header>

      <div className="student-card">
        <div className="placement-card-header">
          <div>
            <h2 className="student-card-title" style={{ marginBottom: "0.35rem" }}>
              {t("Request workflow")}
            </h2>
            <div className="placement-meta">
              {t("System keeps current lab until teacher approves. One pending request allowed per subject enrollment.")}
            </div>
          </div>
        </div>

        <div className="request-list">
          {subjectPlacements.map((placement) => (
            <StudentRequestCard
              key={placement.enrollment.id}
              createLabChangeRequest={createLabChangeRequest}
              placement={placement}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function StudentRequestCard({ createLabChangeRequest, placement }) {
  const { t } = usePreferences();
  const [requestedLabGroupId, setRequestedLabGroupId] = useState(
    placement.labGroupOptions.find((item) => item.id !== placement.currentLabGroup.id)?.id ?? ""
  );

  const latestRequest = placement.latestRequest;
  const canSubmitRequest = latestRequest?.status !== "PENDING" && requestedLabGroupId !== "";

  const submitRequest = async () => {
    const result = await createLabChangeRequest({
      studentSubjectEnrollmentId: placement.enrollment.id,
      requestedLabGroupId,
    });

    if (!result.ok) {
      alert(t(result.message));
      return;
    }

    alert(t("Lab change request submitted."));
  };

  return (
    <article className="request-card">
      <div className="placement-card-header">
        <div>
          <h3 className="lab-title" style={{ marginBottom: "0.35rem" }}>
            {placement.subject.name}
          </h3>
          <div className="placement-meta">{t("Current lab: {0}", placement.currentLabGroup.code)}</div>
        </div>
        <span className={getStatusBadgeClass(latestRequest?.status)}>
          {t(latestRequest?.status ?? "NO REQUEST")}
        </span>
      </div>

      <div className="request-form-row">
        <select
          className="form-input compact-input"
          disabled={latestRequest?.status === "PENDING"}
          value={requestedLabGroupId}
          onChange={(event) => setRequestedLabGroupId(event.target.value)}
        >
          <option value="">{t("Select requested lab")}</option>
          {placement.labGroupOptions
            .filter((item) => item.id !== placement.currentLabGroup.id)
            .map((item) => (
              <option key={item.id} value={item.id}>
                {item.code}
              </option>
            ))}
        </select>

        <button
          className="primary-button"
          disabled={!canSubmitRequest}
          onClick={submitRequest}
        >
          {t("Request Change")}
        </button>
      </div>
    </article>
  );
}

function StudentProgressOverview({ labsByOffering, placements, teacherProgressByOffering }) {
  const { t } = usePreferences();
  const { isFirstMidtermLockedForOffering, isLabGroupMidtermLocked } = useLabChange();

  return (
    <div className="student-panel">
      <header className="student-header"><h1>{t("Progress Overview")}</h1></header>
      {placements.map((placement) => {
        const subjectLabs = labsByOffering[placement.offering.id] ?? [];
        const midtermNumbers = isFirstMidtermLockedForOffering(placement.offering.id) ? [1, 2] : [1];
        const teacherRow = Object.values(teacherProgressByOffering[placement.offering.id] ?? {})
          .flatMap((section) => section.students)
          .find((row) => row.enrollmentId === placement.enrollment.id);

        const midtermCards = midtermNumbers.map((midtermNo) => {
          const midtermLabs = subjectLabs.filter((lab) => (lab.midtermNo ?? 1) === midtermNo);
          const subjectProgress = teacherRow?.labs ?? {};
          const absences = midtermLabs.filter(
            (lab) => subjectProgress[lab.id]?.attendance === "absent"
          ).length;
          const notAllowed = absences >= 3;
          const allGraded = midtermLabs.length > 0 && midtermLabs.every(
            (lab) => subjectProgress[lab.id]?.attendance === "absent" || Number.isInteger(subjectProgress[lab.id]?.grade)
          );
          const score = allGraded
            ? midtermLabs.reduce((sum, lab) => {
                const grade = subjectProgress[lab.id].grade;
                return sum + (Number.isInteger(grade) ? grade : 0);
              }, 0)
            : null;
          const examScore = teacherRow?.examScores?.[midtermNo] ?? null;
          const overallScore = score === null || examScore === null
            ? null
            : score + examScore;

          return (
            <div className="student-card" key={`${placement.enrollment.id}-${midtermNo}`}>
              <h2>{t("{0} — midterm {1}{2}", placement.subject.name, midtermNo, midtermNo === 1 && midtermNumbers.length === 2 ? t(" (locked)") : "")}</h2>
              {midtermLabs.length === 0 ? <p>{t("No labs yet.")}</p> : (
                <table className="progress-table">
                  <thead><tr><th>{t("Lab")}</th><th>{t("Max points")}</th><th>{t("Grade")}</th><th>{t("Attendance")}</th></tr></thead>
                  <tbody>
                    {midtermLabs.map((lab) => {
                      const result = subjectProgress[lab.id] ?? {};
                      return (
                        <tr key={lab.id}>
                          <td>{t("Lab {0}", getLabNumber(lab))}</td>
                          <td>{lab.difficulty}</td>
                          <td>{Number.isInteger(result.grade) ? result.grade : "—"}</td>
                          <td>{t(result.attendance === "madeUp" ? "Made up" : result.attendance ?? "Unmarked")}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
              <p>{t("Absences: {0} · Eligibility: {1} · Lab points: {2} / 16  · Exam: {3} / 4  · Overall: {4} / 20", absences, notAllowed ? t("Not allowed") : t("Allowed"), score ?? "—", examScore ?? "—", notAllowed ? t("Not allowed") : overallScore ?? "—")}</p>
            </div>
          );
        });
        if (isLabGroupMidtermLocked(placement.offering.id, placement.enrollment.labGroupId, 2)) {
          midtermCards.push(
            <StudentCourseResult key={`${placement.enrollment.id}-course`}
              subject={placement.subject.name} result={teacherRow?.courseResult} />
          );
        }
        return midtermCards;
      })}
      <p className="legend">{t("Whole-number grades · 3+ outstanding absences: Not allowed · Each midterm has 16 lab points and a 4-point exam")}</p>
    </div>
  );
}

function StudentCourseResult({ subject, result }) {
  const { t } = usePreferences();
  return (
    <section className="student-card">
      <h2>{t("{0} — Course Results", subject)}</h2>
      {result?.releasedAt ? (
        <table className="progress-table">
          <thead>
            <tr>
              <th scope="col">{t("Midterm 1 (0–20)")}</th>
              <th scope="col">{t("Midterm 2 (0–20)")}</th>
              <th scope="col">{t("Final Exam (0–60)")}</th>
              <th scope="col">{t("Course total (0–100)")}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{result.midterm1Points ?? "—"}</td>
              <td>{result.midterm2Points ?? "—"}</td>
              <td>{result.finalExamStatus === "ABSENT"
                ? t("Absent ({0} / 60)", result.finalExamPoints)
                : result.finalExamPoints ?? "—"}</td>
              <td><strong>{result.coursePoints ?? "—"}</strong></td>
            </tr>
          </tbody>
        </table>
      ) : <p>{t("Final exam results are awaiting release.")}</p>}
    </section>
  );
}
