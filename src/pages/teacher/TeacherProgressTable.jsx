import { labGroupLabel } from "../../data/groupLabels.js";
import { useEffect, useMemo, useState } from "react";
import { getLabNumber } from "../../data/labData.js";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import "./TeacherProgressTable.css";
import { useLabChange } from "../../context/LabChangeContext.jsx";
import { midtermFieldId } from "../../data/midtermReadiness.js";
import MidtermControls from "./MidtermControls.jsx";
import { usePreferences } from "../../i18n/preferences.js";

export default function TeacherProgressTable({ groupId, offeringId, subgroupId, onNavigateToMissing, onOpenFinalExam, progressTarget }) {
  const { t } = usePreferences();
  const {
    attendanceLocksByLab,
    enrollments,
    getActiveMidtermForOffering,
    isLabGroupMidtermLocked,
    teacherProgressByOffering,
    lockLabAttendance,
    markLabMadeUp,
    saveLabResult,
    saveExamResult,
    labsByOffering,
    offeringsById,
    studentsById,
  } = useLabChange();
  const activeMidterm = getActiveMidtermForOffering(offeringId);
  const readOnly = isLabGroupMidtermLocked(offeringId, subgroupId, activeMidterm);
  const [labSavePending, setLabSavePending] = useState(false);
  const allLabs = labsByOffering[offeringId] ?? [];
  const labList = allLabs.filter(
    (lab) => (lab.midtermNo ?? 1) === activeMidterm
  );
  const initialStudents = useMemo(() => {
    const offering = offeringsById[offeringId];
    const savedRows = Object.values(teacherProgressByOffering[offeringId] ?? {})
      .flatMap((section) => section.students);
    if (!offering) return [];
    return enrollments
      .filter((item) => item.subjectOfferingId === offering.id && item.labGroupId === subgroupId)
      .map((item) => {
        const student = studentsById[item.studentId];
        const name = `${student.firstName} ${student.lastName}`;
        return {
          id: item.studentId,
          enrollmentId: item.id,
          name,
          labs: savedRows.find((row) => row.enrollmentId === item.id)?.labs ?? {},
          examScores: savedRows.find((row) => row.enrollmentId === item.id)?.examScores ?? {},
        };
      });
  }, [enrollments, offeringId, offeringsById, studentsById, subgroupId, teacherProgressByOffering]);

  const students = initialStudents;
  const isRollLocked = (lab) => attendanceLocksByLab[lab.id]?.includes(subgroupId) ?? false;
  const nextAttendanceLab = [1, 2].flatMap((midtermNo) =>
    allLabs.filter((lab) => (lab.midtermNo ?? 1) === midtermNo)
  ).find((lab) => !isRollLocked(lab) &&
    !isLabGroupMidtermLocked(offeringId, subgroupId, lab.midtermNo ?? 1));
  const nextLabInThisMidterm = labList.includes(nextAttendanceLab);
  const canRecordMakeUps = !readOnly && students.some((student) => labList.some((lab) => {
    const entry = student.labs[lab.id];
    return entry?.attendance === "absent" && (isRollLocked(lab) || entry.attendanceLocked);
  }));
  const readyToLock = nextLabInThisMidterm && students.every((student) => {
    const entry = student.labs[nextAttendanceLab.id];
    return entry && entry.attendance !== "empty" &&
      (entry.attendance === "absent" || Number.isInteger(entry.grade));
  });
  useEffect(() => {
    if (!progressTarget || progressTarget.labGroupId !== subgroupId || progressTarget.midtermNo !== activeMidterm) return;
    const element = document.getElementById(midtermFieldId(
      progressTarget.enrollmentId, activeMidterm, progressTarget.field, progressTarget.labId
    ));
    element?.scrollIntoView({ block: "center", inline: "center" });
    element?.focus({ preventScroll: true });
  }, [progressTarget, subgroupId, activeMidterm]);

  if (!labList.length || !students.length) {
    return <><MidtermControls offeringId={offeringId} onNavigateToMissing={onNavigateToMissing} />
      <p className="placeholder">{t("No progress data available for midterm {0}.", activeMidterm)}</p></>;
  }

  const runLabAction = async (action) => {
    if (labSavePending) return;
    setLabSavePending(true);
    try {
      const result = await action();
      if (!result.ok) alert(t(result.message));
    } finally {
      setLabSavePending(false);
    }
  };

  const handleLock = (lab) => {
    if (!window.confirm(t("Lock Lab {0}? This finalizes grades and attendance.", getLabNumber(lab)))) return;
    return runLabAction(() => lockLabAttendance(lab.id, subgroupId));
  };

  const handleMakeUp = (student, lab) => {
    if (!window.confirm(t("Record Lab {0} as made up for {1}?", getLabNumber(lab), student.name))) return;
    return runLabAction(() => markLabMadeUp({ enrollmentId: student.enrollmentId, labId: lab.id }));
  };

  const saveAttendance = (student, lab, attendance) => {
    if (attendance === "absent" && Number.isInteger(student.labs[lab.id]?.grade) &&
        !window.confirm(t("Mark {0} absent? This clears their draft grade.", student.name))) return;
    return runLabAction(() => saveLabResult({ enrollmentId: student.enrollmentId, labId: lab.id, attendance }));
  };

  const handleGradeChange = (student, labId, value) => runLabAction(() =>
    saveLabResult({
      enrollmentId: student.enrollmentId,
      labId,
      grade: value === "" ? null : Number(value),
    })
  );

  const handleExamChange = async (index, value) => {
    if (readOnly) return;
    const result = await saveExamResult({
      enrollmentId: students[index].enrollmentId,
      midtermNo: activeMidterm,
      score: value === "" ? null : Number(value),
    });
    if (!result.ok) alert(t(result.message));
  };

  const renderAttendanceBox = (s) => {
    if (s === "present") return ["status-box attendance-present", "Ն"];
    if (s === "absent") return ["status-box attendance-absent", "Բ"];
    if (s === "madeUp") return ["status-box attendance-made-up", "Լ"];
    if (s === "excused") return ["status-box status-empty", "Հ"];
    return ["status-box status-empty", ""];
  };

  const getAbsences = (student) => {
    let count = 0;
    for (const lab of labList) {
      if (student.labs?.[lab.id]?.attendance === "absent") count++;
    }
    return count;
  };

  // If ANY lab is not graded → don't show final
  const hasUngradedLab = (student) => {
    return labList.some((lab) => {
      const entry = student.labs[lab.id];
      return entry?.attendance !== "absent" && !Number.isInteger(entry?.grade);
    });
  };

  // Each midterm's lab points are summed directly, with a maximum of 16.
  const calculateLabPoints = (student) => {
    if (hasUngradedLab(student)) return "";

    let studentPoints = 0;

    for (const lab of labList) {
      const grade = student.labs[lab.id]?.grade;

      studentPoints += Number.isInteger(grade) ? grade : 0;
    }

    return studentPoints;
  };

  // Export — only Not allowed students, no grades
  const exportNotAllowedToExcel = () => {
    const notAllowedList = students
      .map((s) => ({
        name: s.name,
        absences: getAbsences(s),
      }))
      .filter((s) => s.absences >= 3);

    if (notAllowedList.length === 0) {
      alert(t("There are no ineligible students to export."));
      return;
    }

    const worksheet = XLSX.utils.json_to_sheet(
      notAllowedList.map((s) => ({
        [t("Name")]: s.name,
        [t("Absences")]: s.absences,
        [t("Midterm")]: t("Not allowed"),
      }))
    );

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "NotAllowed");

    const filename = `${groupId}_${subgroupId}_NotAllowed.xlsx`;
    const excelFile = XLSX.write(workbook, {
      bookType: "xlsx",
      type: "array",
    });

    saveAs(new Blob([excelFile]), filename);
  };

  return (
    <div>
      <MidtermControls offeringId={offeringId} onNavigateToMissing={onNavigateToMissing} />
      <div className="placement-card-header">
        <h2>{t("Progress Overview — {0} — midterm {1}", labGroupLabel(groupId, subgroupId), activeMidterm)}</h2>
        {activeMidterm === 2 && onOpenFinalExam && (
          <button type="button" className="primary-button" onClick={onOpenFinalExam}>{t("Final Exam")}</button>
        )}
      </div>

      {!readOnly && nextAttendanceLab && !nextLabInThisMidterm && (
        <p className="placement-meta">{t("Lock Lab {0} in Midterm {1} first.", getLabNumber(nextAttendanceLab), nextAttendanceLab.midtermNo)}</p>
      )}

      <div className="table-scroll">
        <table className="progress-table">
        <thead>
          <tr>
            <th>{t("Student Name")}</th>

            {labList.map((lab) => (
              <th key={lab.id}>
                {t("Lab {0}", getLabNumber(lab))}
                <div className="attendance-lab-detail">{t("Diff: {0}", lab.difficulty ?? 1)}</div>
                {isRollLocked(lab) || readOnly ? (
                  <div className="attendance-lab-detail">{t("Locked")}</div>
                ) : lab === nextAttendanceLab ? (
                  <button type="button" className="attendance-lock-button"
                    title={readyToLock ? undefined : t("Mark all attendance and grade everyone who attended.")}
                    disabled={!readyToLock || labSavePending} onClick={() => handleLock(lab)}>
                    {t("Lock lab")}
                  </button>
                ) : (
                  <div className="attendance-lab-detail" title={t("Lock the earlier lab first.")}>{t("Waiting")}</div>
                )}
              </th>
            ))}

            <th>{t("Absences")}</th>
            <th>{t("Midterm")}</th>
            <th>{t("Lab points (0–16)")}</th>
            <th>{t("Exam (0–4)")}</th>
            <th>{t("Overall (0–20)")}</th>
          </tr>
        </thead>

        <tbody>
          {students.map((s, index) => {
            const absences = getAbsences(s);
            const notAllowed = absences >= 3;
            const labPoints = calculateLabPoints(s);
            const examScore = s.examScores?.[activeMidterm];
            const overallPoints = notAllowed
              ? t("Not allowed")
              : labPoints === "" || examScore == null
                ? "—"
                : labPoints + examScore;

            return (
              <tr key={s.id}>
                <td>{s.name}</td>

                {labList.map((lab) => {
                  const entry = s.labs?.[lab.id] || {
                    grade: "empty",
                    attendance: "empty",
                  };

                  const { attendance } = entry;
                  const rollLocked = isRollLocked(lab);
                  const markLocked = attendance !== "empty" && (rollLocked || entry.attendanceLocked);
                  const gradeIsSet = Number.isInteger(entry.grade);
                  const gradeLocked = rollLocked || entry.attendanceLocked;
                  const canGrade = !readOnly && attendance !== "absent" &&
                    (!gradeLocked || (!gradeIsSet && attendance !== "empty"));
                  const canMakeUp = !readOnly && markLocked && attendance === "absent";
                  const canCycle = !readOnly && lab === nextAttendanceLab && !markLocked;
                  const needsFirstMark = !readOnly && rollLocked && attendance === "empty";
                  const [attClass, attSymbol] = renderAttendanceBox(attendance);
                  const attendanceId = midtermFieldId(s.enrollmentId, activeMidterm, "attendance", lab.id);
                  const status = t(attendance === "madeUp" ? "Made up" : attendance === "empty" ? "Unmarked" : attendance);
                  const attendanceLabel = t("Attendance for {0}, lab {1}: {2}", s.name, getLabNumber(lab), status);

                  return (
                    <td key={lab.id}>
                      <div className="status-cell">
                        {/* Grade dropdown */}
                        <select
                          className="grade-select"
                          id={midtermFieldId(s.enrollmentId, activeMidterm, "grade", lab.id)}
                          aria-label={t("Grade for {0}, lab {1}", s.name, getLabNumber(lab))}
                          value={gradeIsSet ? entry.grade : ""}
                          onChange={(e) =>
                            handleGradeChange(s, lab.id, e.target.value)
                          }
                          disabled={!canGrade || labSavePending}
                          title={canGrade && gradeLocked ? t("This grade will lock when saved.") : t("Grade 0–{0}", lab.difficulty ?? 1)}
                        >
                          <option value="" disabled={Boolean(gradeLocked)}>—</option>
                          {Array.from(
                            { length: (lab.difficulty ?? 1) + 1 },
                            (_, g) => (
                              <option key={g} value={g}>
                                {g}
                              </option>
                            )
                          )}
                        </select>

                        {needsFirstMark ? (
                          <select className="grade-select" id={attendanceId} aria-label={attendanceLabel}
                            disabled={labSavePending} value="" title={t("Record first attendance mark")}
                            onChange={(event) => {
                              const mark = event.target.value;
                              if (window.confirm(t("Record {0} for {1}? This mark will be locked.", t(mark), s.name))) {
                                saveAttendance(s, lab, mark);
                              }
                            }}>
                            <option value="" disabled>—</option>
                            <option value="present">{t("present")}</option>
                            <option value="absent">{t("absent")}</option>
                          </select>
                        ) : canCycle || canMakeUp ? (
                          <button type="button" id={attendanceId}
                            aria-label={canMakeUp ? `${attendanceLabel}. ${t("Record make-up")}` : attendanceLabel}
                            disabled={labSavePending} className={attClass}
                            onClick={() => canMakeUp ? handleMakeUp(s, lab) : saveAttendance(
                              s, lab, attendance === "present" ? "absent" : attendance === "absent" ? "empty" : "present"
                            )}
                            title={t(canMakeUp ? "Record make-up" : "Click to cycle attendance")}>
                            {attSymbol}
                          </button>
                        ) : (
                          <span id={attendanceId} tabIndex={-1} className={attClass} title={status} aria-label={attendanceLabel}>
                            {attSymbol}
                          </span>
                        )}
                      </div>
                    </td>
                  );
                })}

                <td style={{ textAlign: "center" }}>{absences}</td>

                <td style={{ textAlign: "center", fontWeight: 700 }}>
                  {notAllowed ? t("Not allowed") : t("Allowed")}
                </td>

                <td style={{ textAlign: "center" }}>
                  {labPoints === "" ? "—" : labPoints}
                </td>
                <td style={{ textAlign: "center" }}>
                  <select
                    className="grade-select"
                    id={midtermFieldId(s.enrollmentId, activeMidterm, "exam")}
                    aria-label={t("Exam score for {0}, midterm {1}", s.name, activeMidterm)}
                    value={examScore ?? ""}
                    onChange={(event) => handleExamChange(index, event.target.value)}
                    disabled={readOnly}
                  >
                    <option value="">—</option>
                    {[0, 1, 2, 3, 4].map((score) => (
                      <option key={score} value={score}>{score}</option>
                    ))}
                  </select>
                </td>
                <td style={{ textAlign: "center" }}>
                  {overallPoints}
                </td>
              </tr>
            );
          })}
        </tbody>
        </table>
      </div>

      <div className="legend">
        {t("Ն = Present · Բ = Absent · Լ = Made up · 3+ outstanding absences → Not allowed")}
        {canRecordMakeUps && <div>{t("Select a locked absence to record a make-up, then enter the grade.")}</div>}
      </div>

      {/* Export button */}
      <button className="export-btn" onClick={exportNotAllowedToExcel}>
        {t("⬇ Export Not allowed")}
      </button>
    </div>
  );
}
