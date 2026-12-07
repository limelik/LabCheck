import { useRef, useState } from "react";
import "./MidtermControls.css";
import { useLabChange } from "../../context/LabChangeContext.jsx";
import { getLabTitle, getMidtermLabPoints, MIDTERM_LAB_POINTS } from "../../data/labData.js";
import { usePreferences } from "../../i18n/preferences.js";

export default function MidtermControls({ offeringId, onNavigateToMissing }) {
  const { t } = usePreferences();
  const dialogRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const {
    getActiveMidtermForOffering,
    getMidtermLockReadinessForOffering,
    isFirstMidtermLockedForOffering,
    isSecondMidtermLockedForOffering,
    lockFirstMidtermForOffering,
    lockSecondMidtermForOffering,
    selectMidtermForOffering,
    labsByOffering,
    labGroupsById,
  } = useLabChange();
  const active = getActiveMidtermForOffering(offeringId);
  const locked = isFirstMidtermLockedForOffering(offeringId);
  const secondLocked = isSecondMidtermLockedForOffering(offeringId);
  const labs = labsByOffering[offeringId] ?? [];
  const assignedPoints = getMidtermLabPoints(labs, active);
  const readiness = getMidtermLockReadinessForOffering(offeringId, active);
  const openReview = () => {
    setError("");
    dialogRef.current.showModal();
  };
  const navigate = (target) => {
    dialogRef.current.close();
    onNavigateToMissing({ ...target, midtermNo: active });
  };
  const lock = async () => {
    if (busy || !readiness.ok) return;
    setBusy(true);
    setError("");
    try {
      const result = await (active === 1
        ? lockFirstMidtermForOffering(offeringId)
        : lockSecondMidtermForOffering(offeringId));
      if (result.ok) dialogRef.current.close();
      else setError(result.message);
    } catch {
      setError("Could not lock the midterm. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="placement-card-header" style={{ marginBottom: "1rem" }}>
      <div>
        <div className="placement-meta">{t("Midterm {0} lab points assigned: {1}/{2}", active, assignedPoints, MIDTERM_LAB_POINTS)}</div>
        <button type="button" className="table-btn edit" onClick={() => selectMidtermForOffering(offeringId, 1)}>{t("First midterm {0}", locked ? t("(locked)") : active === 1 ? t("(active)") : "")}</button>{" "}
        <button type="button" className="table-btn edit" disabled={!locked}
          onClick={() => selectMidtermForOffering(offeringId, 2)}>{t("Second midterm {0}", secondLocked ? t("(locked)") : active === 2 ? t("(active)") : "")}</button>
      </div>
      {!locked && (
        <button type="button" className="primary-button"
          onClick={openReview}>
          {t("Finish Midterm 1")}
        </button>
      )}
      {locked && active === 2 && !secondLocked && (
        <button type="button" className="primary-button"
          onClick={openReview}>
          {t("Finish Midterm 2")}
        </button>
      )}
      <dialog ref={dialogRef} className="midterm-review" aria-labelledby="midterm-review-title"
        onCancel={(event) => { if (busy) event.preventDefault(); }}>
        <h2 id="midterm-review-title">{t("Finish Midterm {0}", active)}</h2>
        <p>
          {active === 1
            ? t("This will finish Midterm 1 for your assigned lab groups and open Midterm 2 for you.")
            : t("This will finish Midterm 2 for your assigned lab groups.")}
          {" "}{t("Your groups’ results will become read-only. Other teachers can continue grading their groups. Shared lab assignments will also become read-only to protect finalized results.")}
        </p>
        {!readiness.ok && <p>{t("Complete the items below, then return to this button to review again.")}</p>}
        {!readiness.pointsReady && (
          <div className="midterm-review-item">
            <strong>{t("Lab assignments: {0}/{1} points", assignedPoints, MIDTERM_LAB_POINTS)}</strong>
            <p>{t("Lab points must total exactly {0}.", MIDTERM_LAB_POINTS)}</p>
            <button type="button" className="table-btn edit" onClick={() => navigate({ field: "labs" })}>
              {t("Go to lab assignments")}
            </button>
          </div>
        )}
        {readiness.incompleteStudents?.map((student) => (
          <section className="midterm-review-item" key={student.enrollmentId}>
            <h3>{student.name} <span>· {labGroupsById[student.labGroupId]?.name ?? student.labGroupId}</span></h3>
            <ul>
              {student.issues.map((issue) => {
                const lab = labs.find((item) => item.id === issue.labId);
                const label = lab
                  ? t(issue.field === "grade" ? "{0} — grade" : "{0} — attendance", getLabTitle(lab, t))
                  : t(issue.label);
                return (
                  <li key={`${issue.field}-${issue.labId ?? "exam"}`}>
                    <button type="button" className="midterm-issue-link" onClick={() => navigate({
                      enrollmentId: student.enrollmentId, labGroupId: student.labGroupId, ...issue,
                    })}>{label} →</button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        {readiness.ok && <p>{t("All required results in your assigned groups are complete. You can now finish this midterm.")}</p>}
        {error && <p role="alert" className="midterm-review-error">{t(error)}</p>}
        <div className="midterm-review-actions">
          <button type="button" className="table-btn edit" disabled={busy} onClick={() => dialogRef.current.close()}>{t("Close")}</button>
          <button type="button" className="primary-button" disabled={busy || !readiness.ok} onClick={lock}>
            {busy ? t("Finishing…") : active === 1 ? t("Finish Midterm 1") : t("Finish Midterm 2")}
          </button>
        </div>
      </dialog>
    </div>
  );
}
