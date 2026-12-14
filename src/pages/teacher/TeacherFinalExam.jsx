import { useRef, useState } from "react";
import { saveAs } from "file-saver";
import * as XLSX from "xlsx";
import { useLabChange } from "../../context/LabChangeContext.jsx";
import { labGroupLabel } from "../../data/groupLabels.js";
import { usePreferences } from "../../i18n/preferences.js";
import "./TeacherFinalExam.css";

function isValidScore(value) {
  return value === "" || (/^\d+$/.test(value) && Number(value) <= 60);
}

export default function TeacherFinalExam({ offeringId, labGroupId, onBack }) {
  const { t, locale } = usePreferences();
  const { finishFinalExam, offeringsById, saveFinalExamResult, subjectsById, teacherProgressByOffering } = useLabChange();
  const dialog = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [drafts, setDrafts] = useState({});
  const offering = offeringsById[offeringId];
  const subject = subjectsById[offering.subjectId];
  const students = [...(teacherProgressByOffering[offeringId]?.[labGroupId]?.students ?? [])]
    .sort((left, right) => left.name.localeCompare(right.name, locale));
  const released = students.some(({ courseResult }) => Boolean(courseResult?.releasedAt));
  const pending = students.filter(({ courseResult }) => !courseResult || courseResult.finalExamStatus === "PENDING").length;
  const hasDrafts = Object.keys(drafts).length > 0;

  async function finish() {
    if (busy || hasDrafts || pending > 0 || released) return;
    setBusy(true);
    setError("");
    try {
      const result = await finishFinalExam(offeringId, labGroupId);
      if (result.ok) dialog.current.close();
      else setError(result.message);
    } finally {
      setBusy(false);
    }
  }

  function updateDraft(enrollmentId, draft) {
    setDrafts((current) => {
      const next = { ...current };
      if (draft) next[enrollmentId] = draft;
      else delete next[enrollmentId];
      return next;
    });
  }

  async function saveDraft(enrollmentId, value) {
    if (busy || drafts[enrollmentId]?.saving) return;
    if (value !== null && !isValidScore(value)) return;

    const result = value === null ? "ABSENT" : value === "" ? null : Number(value);
    updateDraft(enrollmentId, { value, saving: true });
    const response = await saveFinalExamResult(offeringId, labGroupId, { enrollmentId, result });
    updateDraft(enrollmentId, response.ok ? null : { value, error: response.message });
  }

  function exportResults() {
    const rows = [
      ["Student Name", "Midterm 1 (0–20)", "Midterm 2 (0–20)", "Final Exam (0–60)", "Exam status", "Course total (0–100)"]
        .map((heading) => t(heading)),
      ...students.map(({ name, courseResult }) => {
        const { midterm1Points, midterm2Points, finalExamPoints, finalExamStatus, coursePoints } = courseResult ?? {};
        const status = finalExamStatus === "ABSENT" ? "Absent" : finalExamStatus === "GRADED" ? "Graded" : "Pending";
        return [name, midterm1Points, midterm2Points, finalExamPoints, t(status), coursePoints];
      }),
    ];
    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet(rows);
    worksheet["!cols"] = [34, 20, 20, 20, 17, 22].map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(workbook, worksheet, t("Course Results"));
    const bytes = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
    const filename = [subject.code, offering.academicYear, offering.semester, labGroupId, "CourseResults"]
      .join("_").replace(/[^\p{L}\p{N}_-]/gu, "-");
    saveAs(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${filename}.xlsx`);
  }

  return (
    <section className="student-card final-exam-card" aria-labelledby="final-exam-title">
      <button type="button" className="midterm-issue-link" onClick={onBack}>{t("Back to Progress Overview")}</button>
      <header className="placement-card-header final-exam-header">
        <div>
          <h2 id="final-exam-title">{t("Final Exam")}</h2>
          <p className="placement-meta">
            {subject.name} · {labGroupLabel(offering.academicGroupId, labGroupId)} · {offering.academicYear} · {t(offering.semester)}
          </p>
        </div>
        {!!students.length && (
          <span className="placement-chip" role="status">
            {released ? t("Released") : t("{0} of {1} recorded", students.length - pending, students.length)}
          </span>
        )}
      </header>

      {students.length ? (
        <>
          {!released && <p className="placement-meta">
            {t("Type a score from 0 to 60. Press Enter or leave the row to save. Check Absent for a no-show.")}
          </p>}
          <div className="table-scroll" aria-busy={busy}>
            <table className="progress-table final-exam-table">
              <thead>
                <tr>
                  {["Student Name", "Midterm 1 (0–20)", "Midterm 2 (0–20)", "Final Exam (0–60)", "Course total (0–100)"].map(
                    (heading) => <th scope="col" key={heading}>{t(heading)}</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {students.map(({ enrollmentId, name, courseResult }) => {
                  const { midterm1Points, midterm2Points, finalExamPoints, finalExamStatus, coursePoints } = courseResult ?? {};
                  const absent = finalExamStatus === "ABSENT";
                  return (
                    <tr key={enrollmentId}>
                      <th scope="row">{name}</th>
                      <td>{midterm1Points ?? "—"}</td>
                      <td>{midterm2Points ?? "—"}</td>
                      <td>
                        {released ? (absent ? t("Absent ({0} / 60)", finalExamPoints) : finalExamPoints ?? "—") : (
                          <FinalExamGradeEntry
                            name={name} enrollmentId={enrollmentId} readOnly={busy}
                            savedValue={absent ? null : String(finalExamPoints ?? "")}
                            draft={drafts[enrollmentId]}
                            onEdit={(value) => updateDraft(enrollmentId, value === null ? null : { value })}
                            onSave={(value) => saveDraft(enrollmentId, value)}
                          />
                        )}
                      </td>
                      <td className="final-exam-total">{coursePoints ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {error && <p className="midterm-review-error" role="alert">{t(error)}</p>}
          <footer className="final-exam-actions">
            <button type="button" className="export-btn" disabled={busy || hasDrafts} onClick={exportResults}>
              <span aria-hidden="true">⬇</span>{" "}{t("Export Course Results (.xlsx)")}
            </button>
            {!released && (
              <>
                {pending > 0 && <p className="placement-meta">{t("Record a score or mark absent for every student before finishing.")}</p>}
                <button type="button" className="primary-button" disabled={busy || hasDrafts || pending > 0}
                  onClick={() => { setError(""); dialog.current.showModal(); }}>
                  {t("Finish Final Exam")}
                </button>
              </>
            )}
          </footer>
        </>
      ) : <p className="placeholder">{t("There are no students in this lab group.")}</p>}

      <dialog ref={dialog} className="midterm-review" aria-labelledby="final-exam-review-title"
        onCancel={(event) => { if (busy) event.preventDefault(); }}>
        <h2 id="final-exam-review-title">{t("Finish Final Exam")}</h2>
        <p>{t("This will lock final exam grades and release course results to every student in this lab group.")}</p>
        {error && <p className="midterm-review-error" role="alert">{t(error)}</p>}
        <div className="midterm-review-actions">
          <button type="button" className="table-btn edit" disabled={busy} onClick={() => dialog.current.close()}>
            {t("Cancel")}
          </button>
          <button type="button" className="primary-button" disabled={busy || hasDrafts || pending > 0 || released}
            onClick={finish}>
            {busy ? t("Finishing…") : t("Finish Final Exam")}
          </button>
        </div>
      </dialog>
    </section>
  );
}

function FinalExamGradeEntry({ name, enrollmentId, readOnly, savedValue, draft, onEdit, onSave }) {
  const { t } = usePreferences();
  const value = draft ? draft.value : savedValue;
  const absent = value === null;
  const invalid = !absent && !isValidScore(value);
  const error = invalid ? "Enter a whole number from 0 to 60." : draft?.error;
  const errorId = `final-exam-grade-error-${enrollmentId}`;
  const save = () => {
    if (draft && !draft.saving && !invalid) onSave(value);
  };

  return (
    <div
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) save();
      }}
      onKeyDown={(event) => {
        if (!draft || draft.saving) return;
        if (event.key === "Enter") {
          event.preventDefault();
          save();
        } else if (event.key === "Escape") {
          onEdit(null);
        }
      }}
    >
      <div className="final-exam-entry">
        <input
          type="text" inputMode="numeric" autoComplete="off" className="final-exam-score"
          aria-label={t("Final exam result for {0}", name)}
          aria-describedby={error && !absent ? errorId : undefined}
          aria-invalid={invalid || undefined}
          placeholder="—" value={absent ? "" : value}
          disabled={readOnly || absent} readOnly={draft?.saving}
          onChange={(event) => onEdit(event.target.value === savedValue ? null : event.target.value)}
        />
        <label className="final-exam-absence">
          <input type="checkbox" aria-label={t("Mark {0} absent", name)}
            aria-describedby={error && absent ? errorId : undefined}
            checked={absent} disabled={readOnly || draft?.saving}
            onChange={(event) => onSave(event.target.checked ? null : "")} />
          {t("Absent")}
        </label>
      </div>
      {error && <p className="final-exam-entry-error midterm-review-error" id={errorId} role="alert">{t(error)}</p>}
    </div>
  );
}
