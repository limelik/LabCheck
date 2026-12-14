import { useLabChange } from "../../context/LabChangeContext.jsx";
import "./TeacherHome.css";
import { usePreferences } from "../../i18n/preferences.js";
import { labGroupLabel } from "../../data/groupLabels.js";

export default function TeacherHome({ onOpenClass }) {
  const { t } = usePreferences();
  const {
    currentTeacher, teacherAssignments, offeringsById, subjectsById,
    academicGroupsById, labGroupsById,
    isFirstMidtermLockedForOffering, isSecondMidtermLockedForOffering, isLabGroupMidtermLocked, teacherProgressByOffering,
  } = useLabChange();
  const classesByOffering = new Map();
  teacherAssignments.filter((assignment) => assignment.teacherId === currentTeacher.id)
    .forEach((assignment) => {
      const offering = offeringsById[assignment.subjectOfferingId];
      if (!offering) return;
      if (!classesByOffering.has(offering.id)) {
        classesByOffering.set(offering.id, { offering, labGroupIds: new Set() });
      }
      classesByOffering.get(offering.id).labGroupIds.add(assignment.labGroupId);
    });
  const classes = [...classesByOffering.values()].sort((a, b) =>
    b.offering.academicYear.localeCompare(a.offering.academicYear) ||
    (subjectsById[a.offering.subjectId]?.name ?? "").localeCompare(subjectsById[b.offering.subjectId]?.name ?? "") ||
    String(a.offering.academicGroupId).localeCompare(String(b.offering.academicGroupId), undefined, { numeric: true })
  );

  return (
    <div className="teacher-home">
      <section className="student-welcome">
        <div className="student-welcome-copy">
          <p className="student-welcome-kicker">{t("Teacher dashboard")}</p>
          <h1>{t("Welcome, {0} {1}!", currentTeacher.firstName, currentTeacher.lastName)}</h1>
          <p className="student-welcome-description">{t("Here’s an overview of your classes. Manage lab assignments or pick up where you left off with grading.")}</p>
          <div className="student-welcome-meta">
            <span>{classes.length === 1 ? t("{0} assigned class", classes.length) : t("{0} assigned classes", classes.length)}</span>
          </div>
        </div>
        <div className="student-welcome-mark" aria-hidden="true">LC</div>
      </section>

      <section aria-labelledby="teacher-classes-title">
        <h2 id="teacher-classes-title" className="student-card-title">{t("Your classes")}</h2>
        {classes.length === 0 ? (
          <div className="student-card">
            <p>{t("Your assigned classes will appear here.")}</p>
          </div>
        ) : (
          <div className="teacher-class-grid">
            {classes.map(({ offering, labGroupIds }) => {
              const firstLocked = isFirstMidtermLockedForOffering(offering.id);
              const secondLocked = isSecondMidtermLockedForOffering(offering.id);
              const midtermNo = firstLocked ? 2 : 1;
              const group = academicGroupsById[offering.academicGroupId];
              const sortedGroupIds = [...labGroupIds].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
              const finalExamGroupIds = sortedGroupIds.filter((id) => isLabGroupMidtermLocked(offering.id, id, 2));
              return (
                <article className="teacher-class-card" key={offering.id}>
                  <div className="teacher-class-heading">
                    <span className="teacher-class-group">{group?.code ?? offering.academicGroupId}</span>
                    <span className="placement-chip">{secondLocked ? t("Both midterms finished") : t("Midterm {0} · Active", midtermNo)}</span>
                  </div>
                  <h3>{subjectsById[offering.subjectId]?.name ?? t("Subject")}</h3>
                  <p className="placement-meta">{offering.academicYear} · {t(offering.semester)}</p>
                  <button type="button" className="primary-button teacher-class-assignments"
                    onClick={() => onOpenClass(offering, "labs", null, midtermNo)}>
                    {t("Lab assignments")}
                  </button>
                  <div className="teacher-class-progress">
                    <p>{t("Progress overview")}</p>
                    <div className="teacher-class-groups">
                      {sortedGroupIds.map((labGroupId) => (
                        <button type="button" className="table-btn edit" key={labGroupId}
                          aria-label={t("Progress overview for {0}, {1}", subjectsById[offering.subjectId]?.name, labGroupsById[labGroupId]?.name ?? labGroupId)}
                          onClick={() => onOpenClass(offering, "progress", labGroupId, midtermNo)}>
                          {labGroupsById[labGroupId]?.name ?? labGroupId} →
                        </button>
                      ))}
                    </div>
                    {finalExamGroupIds.length > 0 && (
                      <div className="teacher-class-groups teacher-class-final-actions">
                        {finalExamGroupIds.map((labGroupId) => {
                          const released = teacherProgressByOffering[offering.id]?.[labGroupId]?.students
                            .some(({ courseResult }) => Boolean(courseResult?.releasedAt));
                          const groupLabel = labGroupLabel(offering.academicGroupId, labGroupId);
                          return (
                            <button type="button" className="primary-button" key={labGroupId}
                              onClick={() => onOpenClass(offering, "finalExam", labGroupId, 2)}>
                              {t(released ? "View Final Results · {0}" : "Grade Final Exam · {0}", groupLabel)}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
