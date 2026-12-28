import { useState } from "react";

import { Dialog, DialogActions, DialogError } from "../student/Dialog.jsx";
import { NoteField, useDecision } from "./ApplicationReviewDialogs.jsx";
import { noteError } from "./application-review-view.js";

const path = "/uit/student-documents";

export function VerifyDocumentDialog({ item: document, onClose, onDone }) {
  const { busy, error, send } = useDecision(path, document.id, onDone);
  const close = () => onClose(Boolean(error));
  return <Dialog title="Xác minh tài liệu?" busy={busy} onClose={close}>
    <p><strong>{document.student.fullName}</strong> sẽ dùng được tệp <strong>{document.fileName}</strong> khi nộp đơn.</p>
    <p>Sinh viên nhận được thông báo. Quyết định này không đổi lại được.</p>
    <DialogError>{error}</DialogError>
    <DialogActions busy={busy} cancel="Hủy" confirm="Xác minh hợp lệ" onCancel={close} onConfirm={() => void send("review", { decision: "VERIFY" }, "Đã xác minh tài liệu và báo cho sinh viên.")} />
  </Dialog>;
}

export function RejectDocumentDialog({ item: document, onClose, onDone }) {
  const { busy, error, send } = useDecision(path, document.id, onDone);
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const close = () => onClose(Boolean(error));
  const submit = () => {
    setTried(true);
    if (!noteError(note)) void send("review", { decision: "REJECT", note: note.trim() }, "Đã từ chối tài liệu và gửi lý do cho sinh viên.");
  };
  return <Dialog title="Từ chối tài liệu?" busy={busy} onClose={close}>
    <p><strong>{document.student.fullName}</strong> sẽ nhận được lý do và có thể tải lên bản khác. Quyết định này không đổi lại được.</p>
    <NoteField label="Lý do gửi sinh viên" value={note} error={tried ? noteError(note, "Lý do") : ""} onChange={setNote} placeholder="Ví dụ: Tệp bị mờ, thiếu trang hoặc không đúng loại" />
    <DialogError>{error}</DialogError>
    <DialogActions danger busy={busy} cancel="Hủy" confirm="Từ chối tài liệu" onCancel={close} onConfirm={submit} />
  </Dialog>;
}
