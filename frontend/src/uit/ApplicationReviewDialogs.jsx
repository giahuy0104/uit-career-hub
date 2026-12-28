import { useState } from "react";

import { useAuth } from "../auth/AuthContext.jsx";
import { localDay } from "../company/candidate-view.js";
import { useCommand } from "../company/CandidateDialogs.jsx";
import { Dialog, DialogActions, DialogError } from "../student/Dialog.jsx";
import { documentTypeLabels } from "../student/labels.js";
import { dueAtOf, noteError, supplementErrors } from "./application-review-view.js";

const command = (body) => ({ method: "POST", headers: { "Idempotency-Key": crypto.randomUUID() }, ...(body ? { body: JSON.stringify(body) } : {}) });

/** Sends one decision on `path` and keeps the dialog open when it fails. `text` may be a function of the answer. */
export function useDecision(path, id, onDone) {
  const { authorizedRequest } = useAuth();
  const { busy, error, run } = useCommand();
  const send = (decision, body, text) => run(async () => {
    const { data } = await authorizedRequest(`${path}/${id}/${decision}`, command(body));
    onDone(id, typeof text === "function" ? text(data) : text);
  });
  return { busy, error, send };
}

export const FieldNote = ({ id, children }) => children ? <em className="review-field-error" id={id} role="alert">{children}</em> : null;

export function NoteField({ label, value, error, onChange, placeholder, rows = 4, maxLength = 2000 }) {
  return <label><span>{label}</span>
    <textarea rows={rows} value={value} maxLength={maxLength} placeholder={placeholder} aria-invalid={Boolean(error)} aria-describedby={error ? "review-note-error" : undefined} onChange={(event) => onChange(event.target.value)} />
    <FieldNote id="review-note-error">{error}</FieldNote>
  </label>;
}

export function ForwardDialog({ item: application, onClose, onDone }) {
  const { busy, error, send } = useDecision("/uit/applications", application.id, onDone);
  return <Dialog title="Chuyển đến doanh nghiệp?" busy={busy} onClose={() => onClose(Boolean(error))}>
    <p><strong>{application.job.company.name}</strong> sẽ xem được hồ sơ và tài liệu của <strong>{application.student.fullName}</strong> cho vị trí {application.job.title}.</p>
    <p>Sinh viên cũng nhận được thông báo.</p>
    <DialogError>{error}</DialogError>
    <DialogActions busy={busy} cancel="Hủy" confirm="Duyệt và chuyển" onCancel={() => onClose(Boolean(error))} onConfirm={() => void send("forward", null, "Đã chuyển hồ sơ đến doanh nghiệp.")} />
  </Dialog>;
}

export function SupplementDialog({ item: application, onClose, onDone }) {
  const { busy, error, send } = useDecision("/uit/applications", application.id, onDone);
  const [types, setTypes] = useState(["TRANSCRIPT"]);
  const [date, setDate] = useState(localDay(3));
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const errors = supplementErrors({ types, date, note });
  const shown = tried ? errors : {};
  const submit = () => {
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    void send("request-supplement", { reasonCode: "MISSING_REQUIRED_DOCUMENTS", note: note.trim(), requiredDocumentTypes: types, dueAt: dueAtOf(date) }, "Đã gửi yêu cầu bổ sung đến sinh viên.");
  };
  return <Dialog title="Yêu cầu bổ sung" busy={busy} onClose={() => onClose(Boolean(error))}>
    <p><strong>{application.student.fullName}</strong> sẽ nhận được yêu cầu này và nộp lại hồ sơ.</p>
    <fieldset className="review-types">
      <legend>Tài liệu cần bổ sung</legend>
      {Object.entries(documentTypeLabels).map(([value, label]) => <label key={value}><input type="checkbox" checked={types.includes(value)} onChange={() => setTypes((current) => current.includes(value) ? current.filter((item) => item !== value) : [...current, value])} />{label}</label>)}
      <FieldNote>{shown.types}</FieldNote>
    </fieldset>
    <label><span>Hạn bổ sung</span><input type="date" value={date} min={localDay()} aria-invalid={Boolean(shown.date)} onChange={(event) => setDate(event.target.value)} /><FieldNote>{shown.date}</FieldNote></label>
    <NoteField label="Nội dung gửi sinh viên" value={note} error={shown.note} onChange={setNote} placeholder="Nêu rõ tài liệu cần sửa hoặc nộp thêm" />
    <DialogError>{error}</DialogError>
    <DialogActions busy={busy} cancel="Hủy" confirm="Gửi yêu cầu" onCancel={() => onClose(Boolean(error))} onConfirm={submit} />
  </Dialog>;
}

export function RejectApplicationDialog({ item: application, onClose, onDone }) {
  const { busy, error, send } = useDecision("/uit/applications", application.id, onDone);
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const submit = () => {
    setTried(true);
    if (noteError(note)) return;
    void send("reject", { reasonCode: "UIT_ELIGIBILITY_NOT_MET", note: note.trim() }, "Đã từ chối hồ sơ và báo cho sinh viên.");
  };
  return <Dialog title="Từ chối hồ sơ?" busy={busy} onClose={() => onClose(Boolean(error))}>
    <p>Đơn của <strong>{application.student.fullName}</strong> sẽ kết thúc và không chuyển đến doanh nghiệp. Nếu chỉ thiếu giấy tờ, hãy chọn Yêu cầu bổ sung.</p>
    <NoteField label="Lý do gửi sinh viên" value={note} error={tried ? noteError(note, "Lý do") : ""} onChange={setNote} placeholder="Nêu ngắn gọn, lịch sự" />
    <DialogError>{error}</DialogError>
    <DialogActions danger busy={busy} cancel="Hủy" confirm="Từ chối hồ sơ" onCancel={() => onClose(Boolean(error))} onConfirm={submit} />
  </Dialog>;
}
