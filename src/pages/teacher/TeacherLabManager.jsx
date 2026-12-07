import AttachmentLinks from "../../components/AttachmentLinks.jsx";
import { useEffect, useRef, useState } from "react";
import {
  getEditableLabTitle,
  getLabNumber,
  getLabTitle,
  getMidtermLabPoints,
  MAX_LAB_DIFFICULTY,
  MAX_LABS,
  MIDTERM_LAB_POINTS,
} from "../../data/labData.js";
import { useLabChange } from "../../context/LabChangeContext.jsx";
import MidtermControls from "./MidtermControls.jsx";
import "./TeacherLabManager.css";
import { usePreferences } from "../../i18n/preferences.js";

export default function TeacherLabManager({ offeringId, groupId, onNavigateToMissing, progressTarget }) {
  const { t } = usePreferences();
  const assignmentsRef = useRef(null);
  useEffect(() => {
    if (progressTarget?.field === "labs") {
      assignmentsRef.current?.scrollIntoView({ block: "center" });
      assignmentsRef.current?.focus({ preventScroll: true });
    }
  }, [progressTarget]);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newDifficulty, setNewDifficulty] = useState(1);
  const [newFiles, setNewFiles] = useState([]);
  const [createError, setCreateError] = useState("");
  const [editingLabId, setEditingLabId] = useState(null);
  useEffect(() => {
    if (!isCreateOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setIsCreateOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isCreateOpen]);
  const {
    createLab: createLabRequest,
    deleteLab: deleteLabRequest,
    getActiveMidtermForOffering,
    areMidtermAssignmentsLocked,
    labsByOffering,
    saveLab: saveLabRequest,
    uploadLabAttachment,
    deleteLabAttachment,
  } = useLabChange();
  const labList = labsByOffering[offeringId] ?? [];
  const activeMidterm = getActiveMidtermForOffering(offeringId);
  const labListLocked = areMidtermAssignmentsLocked(offeringId, activeMidterm);
  const visibleLabs = labList.filter((lab) => (lab.midtermNo ?? 1) === activeMidterm);
  const remainingPoints = MIDTERM_LAB_POINTS - getMidtermLabPoints(labList, activeMidterm);
  const nextLabNumber = Math.max(0, ...labList.map((lab) => getLabNumber(lab) ?? 0)) + 1;
  const maxNewDifficulty = Math.min(MAX_LAB_DIFFICULTY, remainingPoints);

  const openCreateDialog = () => {
    if (labListLocked) return;
    if (labList.length >= MAX_LABS) {
      alert(t("Maximum of 14 labs reached."));
      return;
    }
    if (remainingPoints <= 0) {
      alert(t("This midterm already has 16 lab points."));
      return;
    }
    setNewTitle("");
    setNewDescription("");
    setNewDifficulty(Math.min(3, maxNewDifficulty));
    setNewFiles([]);
    setCreateError("");
    setIsCreateOpen(true);
  };

  const createLab = async (event) => {
    event.preventDefault();
    const title = newTitle.trim();
    const difficulty = Number(newDifficulty);
    if (!title) {
      setCreateError("Enter a lab title.");
      return;
    }
    if (labListLocked || labList.length >= MAX_LABS || remainingPoints <= 0 ||
        !Number.isInteger(difficulty) || difficulty < 1 ||
        difficulty > MAX_LAB_DIFFICULTY || difficulty > remainingPoints) {
      setCreateError(`Difficulty must be a whole number from 1 to ${maxNewDifficulty}.`);
      return;
    }

    const result = await createLabRequest({
      offeringId,
      title,
      description: newDescription.trim(),
      difficulty,
      midtermNo: activeMidterm,
    });
    if (!result.ok) {
      setCreateError(result.message);
      return;
    }
    setIsCreateOpen(false);
    const files = newFiles;
    setNewFiles([]);
    for (const file of files) {
      const uploadResult = await uploadLabAttachment(result.id, file);
      if (!uploadResult.ok) {
        alert(t("Lab created, but {0} could not be uploaded: {1}", file.name, t(uploadResult.message)));
        break;
      }
    }
  };

  const saveEdit = async (id, updatedLab) => {
    if (!updatedLab.title.trim() || !Number.isInteger(updatedLab.difficulty) ||
        updatedLab.difficulty < 1 || updatedLab.difficulty > MAX_LAB_DIFFICULTY) {
      alert(t("Enter a lab title and a difficulty from 1 to 5."));
      return;
    }
    const maxPoints = getMidtermLabPoints(labList.filter((lab) => lab.id !== id), activeMidterm);
    if (maxPoints + Number(updatedLab.difficulty) > MIDTERM_LAB_POINTS) {
      alert(t("Labs in one midterm can total at most 16 points."));
      return;
    }
    const result = await saveLabRequest(id, {
      title: updatedLab.title.trim(),
      description: updatedLab.description,
      difficulty: updatedLab.difficulty,
    });
    if (!result.ok) {
      alert(t(result.message));
      return;
    }
    setEditingLabId(null);
  };

  const deleteLab = async (id) => {
    if (labListLocked) return;
    const result = await deleteLabRequest(id);
    if (!result.ok) alert(t(result.message));
  };

  const addFiles = async (id, files) => {
    for (const file of files) {
      const result = await uploadLabAttachment(id, file);
      if (!result.ok) {
        alert(t("Could not upload {0}: {1}", file.name, t(result.message)));
        return;
      }
    }
  };

  const removeFile = async (id, fileIndex) => {
    const file = labList.find((lab) => lab.id === id)?.attachments?.[fileIndex];
    if (!file) return;
    const result = await deleteLabAttachment(id, file.id);
    if (!result.ok) alert(t(result.message));
  };

  return (
    <div className="lab-manager">
      <div className="lab-header" ref={assignmentsRef} tabIndex={-1}>
        <h2>{t("Labs for {0} — midterm {1}", groupId, activeMidterm)}</h2>
        <button className="add-lab-btn" onClick={openCreateDialog}
          disabled={labListLocked || labList.length >= MAX_LABS || remainingPoints <= 0}>
          {t("+ Add Lab")}
        </button>
      </div>
      <MidtermControls offeringId={offeringId} onNavigateToMissing={onNavigateToMissing} />

      {labListLocked && <p className="placement-meta">{t("A lab group has finished this midterm. You can edit existing labs. Adding and deleting labs is locked.")}</p>}
      <div className="lab-list">
        {visibleLabs.map((lab) => (
          <LabCard
            key={lab.id}
            lab={lab}
            isEditing={editingLabId === lab.id}
            onEdit={() => setEditingLabId(lab.id)}
            onCancel={() => setEditingLabId(null)}
            onSave={saveEdit}
            onDelete={deleteLab}
            onAddFiles={addFiles}
            onRemoveFile={removeFile}
            maxDifficulty={Math.min(MAX_LAB_DIFFICULTY, MIDTERM_LAB_POINTS - getMidtermLabPoints(
              labList.filter((item) => item.id !== lab.id), activeMidterm
            ))}
            deleteDisabled={labListLocked || lab.hasLockedAttendance}
          />
        ))}
      </div>

      {isCreateOpen && (
        <div className="lab-dialog-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setIsCreateOpen(false);
        }}>
          <section className="lab-dialog" role="dialog" aria-modal="true" aria-labelledby="create-lab-heading">
            <div className="lab-dialog-heading">
              <div>
                <h2 id="create-lab-heading">{t("Create Lab {0}", nextLabNumber)}</h2>
                <p>{t("Midterm {0} · {1} points remaining", activeMidterm, remainingPoints)}</p>
              </div>
              <button type="button" className="lab-dialog-close" aria-label={t("Close dialog")}
                onClick={() => setIsCreateOpen(false)}>×</button>
            </div>
            <form onSubmit={createLab}>
              <label className="lab-field">
                {t("Lab {0} title", nextLabNumber)}
                <input className="lab-input" value={newTitle} autoFocus required
                  onChange={(event) => setNewTitle(event.target.value)} />
              </label>
              <label className="lab-field">
                {t("Description")}
                <textarea className="lab-textarea" value={newDescription}
                  onChange={(event) => setNewDescription(event.target.value)} />
              </label>
              <label className="lab-field">
                {t("Difficulty / maximum points (1–{0})", maxNewDifficulty)}
                <select className="lab-input"
                  value={newDifficulty} required
                  onChange={(event) => setNewDifficulty(Number(event.target.value))}>
                  {Array.from({ length: maxNewDifficulty }, (_, index) => index + 1).map((points) => (
                    <option key={points} value={points}>{points}</option>
                  ))}
                </select>
              </label>
              <label className="lab-field">
                {t("Attach files")}
                <input className="lab-input" type="file" multiple
                  onChange={(event) => {
                    const files = Array.from(event.target.files ?? []);
                    setNewFiles((current) => [...current, ...files]);
                    event.target.value = "";
                  }} />
              </label>
              {newFiles.length > 0 && (
                <ul className="lab-file-list">
                  {newFiles.map((file, index) => (
                    <li key={`${file.name}-${index}`}>
                      <span>{file.name}</span>
                      <button type="button" aria-label={t("Remove {0}", file.name)}
                        onClick={() => setNewFiles((current) => current.filter((_, i) => i !== index))}>×</button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="lab-file-note">{t("Each file must be 10 MB or smaller.")}</p>
              {createError && <p className="lab-form-error" role="alert">{t(createError)}</p>}
              <div className="lab-dialog-actions">
                <button type="button" className="cancel-btn" onClick={() => setIsCreateOpen(false)}>{t("Cancel")}</button>
                <button type="submit" className="save-btn">{t("Create Lab {0}", nextLabNumber)}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

function LabCard({ lab, isEditing, onEdit, onCancel, onSave, onDelete, onAddFiles, onRemoveFile, maxDifficulty, deleteDisabled }) {
  const { t } = usePreferences();
  const [tempTitle, setTempTitle] = useState(getEditableLabTitle(lab));
  const [tempDesc, setTempDesc] = useState(lab.description);
  const [tempDifficulty, setTempDifficulty] = useState(lab.difficulty ?? 3);
  const fileInputRef = useRef(null);

  const startEditing = () => {
    setTempTitle(getEditableLabTitle(lab));
    setTempDesc(lab.description);
    setTempDifficulty(lab.difficulty ?? 3);
    onEdit();
  };

  return (
    <div className="lab-card">
      {!isEditing && (
        <>
          <div className="lab-info">
            <h3 className="lab-title">
              {getLabTitle(lab, t)}{" "}
              <span style={{ fontWeight: 500, opacity: 0.75 }}>{t("(Difficulty: {0})", lab.difficulty ?? 3)}</span>
            </h3>

            <p className="lab-desc">{lab.description || t("No description.")}</p>
            {(lab.attachments ?? []).length > 0 && (
              <ul className="lab-file-list">
                {lab.attachments.map((file, index) => (
                  <li key={`${file.name}-${index}`}>
                    <AttachmentLinks file={file} />
                    <button type="button" aria-label={t("Remove {0}", file.name)}
                      onClick={() => onRemoveFile(lab.id, index)}>×</button>
                  </li>
                ))}
              </ul>
            )}
            <input ref={fileInputRef} className="lab-hidden-input" type="file" multiple
              aria-label={t("Attach files to {0}", getLabTitle(lab, t))}
              onChange={(event) => {
                onAddFiles(lab.id, Array.from(event.target.files ?? []));
                event.target.value = "";
              }} />
            <button type="button" className="upload-btn" onClick={() => fileInputRef.current?.click()}>
              {t("Attach files")}
            </button>
          </div>

          <div className="lab-actions">
            <button className="icon-btn" aria-label={t("Edit")} onClick={startEditing}>
              ✏️
            </button>
            <button className="icon-btn delete" aria-label={t("Delete")} onClick={() => onDelete(lab.id)}
              disabled={deleteDisabled}
              title={lab.hasLockedAttendance ? t("A locked lab cannot be deleted.") : undefined}>
              🗑️
            </button>
          </div>
        </>
      )}

      {isEditing && (
        <div className="lab-edit">
          <input
            className="lab-input"
            value={tempTitle}
            onChange={(e) => setTempTitle(e.target.value)}
          />

          <textarea
            className="lab-textarea"
            value={tempDesc}
            onChange={(e) => setTempDesc(e.target.value)}
          />

          <label style={{ display: "block", marginTop: 8 }}>{t("Difficulty / maximum points (1–{0}):", maxDifficulty)}</label>
          <select
            className="lab-input"
            value={tempDifficulty}
            onChange={(e) => setTempDifficulty(Number(e.target.value))}
          >
            {Array.from({ length: maxDifficulty }, (_, index) => index + 1).map((points) => (
              <option key={points} value={points}>{points}</option>
            ))}
          </select>

          <label className="lab-field">
            {t("Attach files")}
            <input type="file" multiple
              onChange={(event) => {
                onAddFiles(lab.id, Array.from(event.target.files ?? []));
                event.target.value = "";
              }} />
          </label>
          <ul className="lab-file-list">
            {(lab.attachments ?? []).map((file, index) => (
              <li key={file.id}>
                <AttachmentLinks file={file} />
                <button type="button" aria-label={t("Remove {0}", file.name)}
                  onClick={() => onRemoveFile(lab.id, index)}>×</button>
              </li>
            ))}
          </ul>

          <div className="edit-buttons">
            <button
              className="save-btn"
              onClick={() =>
                onSave(lab.id, {
                  title: tempTitle,
                  description: tempDesc,
                  difficulty: tempDifficulty,
                })
              }
            >
              {t("Save")}
            </button>

            <button className="cancel-btn" onClick={onCancel}>
              {t("Cancel")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
