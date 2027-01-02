import SectionIcon from "./SectionIcon";

export default function ConfirmDialog({
  isOpen,
  title,
  message,
  confirmText = "Potwierdź",
  cancelText  = "Anuluj",
  isDangerous = false,
  onConfirm,
  onCancel,
}) {
  if (!isOpen) return null;

  return (
    <div className="dialog-overlay">
      <div className="dialog" style={{ maxWidth: "380px" }}>
        <div className="dialog-head">
          <SectionIcon name="remove" />
          <h2 className="dialog-title">{title}</h2>
        </div>
        <p className="dialog-text" style={{ marginBottom: "24px" }}>
          {message}
        </p>
        <div className="dialog-actions">
          <button className="btn btn-outline" onClick={onCancel}>
            {cancelText}
          </button>
          <button
            className={`btn ${isDangerous ? "btn-danger-solid" : "btn-primary"}`}
            onClick={onConfirm}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
