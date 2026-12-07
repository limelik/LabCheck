import { labGroupLabel } from "../../data/groupLabels.js";
import { useEffect, useMemo } from "react";
import { getLabNumber } from "../../data/labData.js";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import "./TeacherProgressTable.css";
import { useLabChange } from "../../context/LabChangeContext.jsx";
import { midtermFieldId } from "../../data/midtermReadiness.js";
import MidtermControls from "./MidtermControls.jsx";
import { usePreferences } from "../../i18n/preferences.js";

export default function TeacherProgressTable({ groupId, offeringId, subgroupId, onNavigateToMissing, progressTarget }) {
  const { t } = usePreferences();
  const {
    enrollments,
    getActiveMidtermForOffering,
    isLabGroupMidtermLocked,
    teacherProgressByOffering,
    saveLabResult,
    saveExamResult,
    labsByOffering,
    offeringsById,
    studentsById,
  } = useLabChange();
  const activeMidterm = getActiveMidtermForOffering(offeringId);
  const readOnly = isLabGroupMidtermLocked(offeringId, subgroupId, activeMidterm);
  const labList = (labsByOffering[offeringId] ?? []).filter(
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

  // Attendance: present → absent → empty → present ...
  const cycleAttendance = (a) => {
    if (a === "present") return "absent";
    if (a === "absent") return "empty";
    return "present";
  };

  const handleAttendanceClick = async (index, labId) => {
    if (readOnly) return;
    const student = students[index];
    const current = student.labs?.[labId] ?? { grade: "empty", attendance: "empty" };
    const attendance = cycleAttendance(current.attendance);
    const result = await saveLabResult({
      enrollmentId: student.enrollmentId,
      labId: Number(labId),
      grade: current.grade === "empty" ? null : current.grade,
      attendance,
    });
    if (!result.ok) alert(t(result.message));
  };

  // Grade dropdown update
  const handleGradeChange = async (index, labId, value) => {
    if (readOnly) return;
    const student = students[index];
    const current = student.labs?.[labId] ?? { grade: "empty", attendance: "empty" };
    const result = await saveLabResult({
      enrollmentId: student.enrollmentId,
      labId: Number(labId),
      grade: value === "" ? null : Number(value),
      attendance: current.attendance,
    });
    if (!result.ok) alert(t(result.message));
  };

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
      const grade = student.labs?.[lab.id]?.grade;
      return grade === "empty" || grade === undefined;
    });
  };

  // Each midterm's lab points are summed directly, with a maximum of 16.
  const calculateLabPoints = (student) => {
    if (hasUngradedLab(student)) return "";

    let studentPoints = 0;

    for (const lab of labList) {
      const grade = Number(student.labs?.[lab.id]?.grade ?? 0);

      studentPoints += grade;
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
      <h2>{t("Progress Overview — {0} — midterm {1}", labGroupLabel(groupId, subgroupId), activeMidterm)}</h2>

      <div className="table-scroll">
        <table className="progress-table">
        <thead>
          <tr>
            <th>{t("Student Name")}</th>

            {labList.map((lab) => (
              <th key={lab.id}>{t("Lab {0}", getLabNumber(lab))}<div style={{ fontSize: 12, opacity: 0.7 }}>{t("Diff: {0}", lab.difficulty ?? 1)}</div>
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

                  const [attClass, attSymbol] = renderAttendanceBox(
                    entry.attendance
                  );

                  return (
                    <td key={lab.id}>
                      <div className="status-cell">
                        {/* Grade dropdown */}
                        <select
                          className="grade-select"
                          id={midtermFieldId(s.enrollmentId, activeMidterm, "grade", lab.id)}
                          aria-label={t("Grade for {0}, lab {1}", s.name, getLabNumber(lab))}
                          value={entry.grade === "empty" ? "" : entry.grade}
                          onChange={(e) =>
                            handleGradeChange(index, lab.id, e.target.value)
                          }
                          disabled={readOnly}
                          title={t("Grade 0–{0}", lab.difficulty ?? 1)}
                        >
                          <option value="">—</option>
                          {Array.from(
                            { length: (lab.difficulty ?? 1) + 1 },
                            (_, g) => (
                              <option key={g} value={g}>
                                {g}
                              </option>
                            )
                          )}
                        </select>

                        {/* Attendance box */}
                        <button
                          type="button"
                          id={midtermFieldId(s.enrollmentId, activeMidterm, "attendance", lab.id)}
                          aria-label={t("Attendance for {0}, lab {1}: {2}", s.name, getLabNumber(lab), t(entry.attendance))}
                          disabled={readOnly}
                          className={attClass}
                          onClick={() => handleAttendanceClick(index, lab.id)}
                          style={{ cursor: readOnly ? "default" : "pointer" }}
                          title={t("Click to cycle attendance")}
                        >
                          {attSymbol}
                        </button>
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

      {/* Legend */}
      <div className="legend">
        {t("Grade: 0..Difficulty    Ն = Present    Բ = Absent Lab points: 0–16    Exam: 0–4 Overall: 0–20    3+ absences → Not allowed")}
      </div>

      {/* Export button */}
      <button className="export-btn" onClick={exportNotAllowedToExcel}>
        {t("⬇ Export Not allowed")}
      </button>
    </div>
  );
}
