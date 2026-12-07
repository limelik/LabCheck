import { usePreferences } from "../i18n/preferences.js";
export default function AttachmentLinks({ file }) {
  const { t } = usePreferences();
  return (
    <span className="attachment-links">
      <span>{file.name}</span>{" "}
      <a href={`/api/labs/attachments/${file.id}/view`} target="_blank" rel="noopener noreferrer">{t("View")}</a>{" · "}
      <a href={`/api/labs/attachments/${file.id}/download`}>{t("Download")}</a>
    </span>
  );
}
