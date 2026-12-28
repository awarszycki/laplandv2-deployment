import { useState } from "react";
import { LuFileText, LuEye, LuDownload, LuTrash2 } from "react-icons/lu";
import ConfirmDialog from "./ConfirmDialog";
import { FreshSweep } from "./LightSweep";
import {
  categoryLabel, canPreview, isImage, fileUrl, formatSize, formatDate,
} from "../lib/attachments";

const CATEGORY_BADGE = { ticket: "badge", booking: "badge badge-success", other: "badge badge-outline" };

export default function AttachmentList({ attachments, members, onDelete, showOwner = true }) {
  const [deleteConfirm, setDeleteConfirm] = useState(null);

  const getName = id => members.find(m => m.id === id)?.name;

  if (attachments.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-icon"><LuFileText size={30} /></div>
        <div>Brak załączników</div>
      </div>
    );
  }

  return (
    <>
      <ul className="attachment-list">
        {attachments.map(a => {
          const owner    = a.member_id == null ? "Dla wszystkich" : getName(a.member_id) || "—";
          const uploader = getName(a.uploaded_by_id);
          return (
            <li key={a.id} className="attachment-item">
              <FreshSweep id={`attachment:${a.id}`} />
              <a className="attachment-thumb" href={fileUrl(a, !canPreview(a))} target="_blank" rel="noreferrer"
                title={canPreview(a) ? "Podgląd" : "Pobierz"}>
                {isImage(a)
                  ? <img src={fileUrl(a)} alt="" loading="lazy" />
                  : <span className="attachment-ext">{a.original_name.split(".").pop().toUpperCase()}</span>}
              </a>
              <div className="attachment-info">
                <div className="attachment-title">
                  <span className={CATEGORY_BADGE[a.category] || "badge badge-outline"}>{categoryLabel(a.category)}</span>
                  {a.description}
                </div>
                <div className="attachment-meta">
                  {showOwner && <><strong>{owner}</strong> · </>}
                  {a.original_name} · {formatSize(a.size_bytes)}
                </div>
                <div className="attachment-meta">
                  {uploader ? `dodał(a) ${uploader} · ` : ""}{formatDate(a.created_at)}
                </div>
              </div>
              <div className="attachment-actions">
                {canPreview(a) && (
                  <a className="btn-icon-action" href={fileUrl(a)} target="_blank" rel="noreferrer" title="Podgląd">
                    <LuEye size={16} />
                  </a>
                )}
                <a className="btn-icon-action" href={fileUrl(a, true)} download title="Pobierz">
                  <LuDownload size={16} />
                </a>
                <button className="btn-icon-action btn-delete-icon" title="Usuń"
                  onClick={() => setDeleteConfirm(a)}>
                  <LuTrash2 size={16} />
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <ConfirmDialog
        isOpen={!!deleteConfirm}
        title="Usunąć załącznik?"
        message={deleteConfirm ? `„${deleteConfirm.description}” (${deleteConfirm.original_name}) zostanie trwale usunięty.` : ""}
        confirmText="Usuń"
        isDangerous
        onConfirm={() => { onDelete(deleteConfirm.id); setDeleteConfirm(null); }}
        onCancel={() => setDeleteConfirm(null)}
      />
    </>
  );
}
