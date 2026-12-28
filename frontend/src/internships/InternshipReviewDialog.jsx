import { useRef, useState } from "react";

import { useAuth } from "../auth/AuthContext.jsx";
import { Dialog, DialogActions, DialogError } from "../student/Dialog.jsx";
import { FormField } from "../company/FormField.jsx";

const reasons = {
  plan: [
    ["PLAN_CONTENT_INCOMPLETE", "Nội dung chưa đầy đủ"],
    ["TIMELINE_NEEDS_ADJUSTMENT", "Thời gian cần điều chỉnh"],
    ["SUPERVISOR_INFORMATION_INVALID", "Thông tin người hướng dẫn chưa đúng"],
    ["LEARNING_OUTCOMES_NEED_DETAIL", "Mục tiêu học tập cần cụ thể hơn"],
    ["OTHER", "Lý do khác"],
  ],
  log: [
    ["LOG_CONTENT_INCOMPLETE", "Nội dung chưa đầy đủ"],
    ["OUTCOME_NEEDS_EVIDENCE", "Kết quả cần làm rõ"],
    ["NEXT_PLAN_NEEDS_DETAIL", "Kế hoạch tuần tới chưa cụ thể"],
    ["OTHER", "Lý do khác"],
  ],
};

/** Confirm or send back a plan, or one weekly log when `log` is given. */
export function InternshipReviewDialog({ view, item, log, revision, onClose, onDone, onReload }) {
  const { authorizedRequest } = useAuth();
  const { placement, plan } = item;
  const options = reasons[log ? "log" : "plan"];
  const [reasonCode, setReasonCode] = useState(options[0][0]);
  const [note, setNote] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const commandId = useRef(crypto.randomUUID()); // one key per dialog, so a retry never records the decision twice
  const target = log ? `nhật ký tuần ${log.weekNumber}` : "kế hoạch";
  const stale = error?.status === 409;

  const send = async () => {
    const text = note.trim();
    if (revision && text.length < 5) return setInvalid(true);
    setBusy(true);
    setError(null);
    try {
      const { data } = await authorizedRequest(`${view.endpoint}/${placement.id}/${log ? `weekly-logs/${log.id}` : "plan"}/${revision ? "request-revision" : log ? "confirm" : view.planAction.toLowerCase()}`, {
        method: "POST",
        headers: { "Idempotency-Key": commandId.current },
        body: JSON.stringify({ expectedVersion: (log || plan).version, ...(revision ? { reasonCode, note: text } : log && { note: text || null }) }),
      });
      onDone(data, revision ? `Đã gửi yêu cầu sửa ${target}.` : log ? `Đã xác nhận ${target}.` : view.planDone);
    } catch (requestError) {
      setError(requestError);
      setBusy(false);
    }
  };

  const name = <strong>{placement.student.fullName}</strong>;
  return <Dialog title={revision ? `Yêu cầu sửa ${target}` : log ? `Xác nhận ${target}?` : `${view.planLabel}?`} busy={busy} onClose={stale ? onReload : onClose}>
    <p>{revision ? <>{name} {log ? "sẽ nhận góp ý này và nộp lại." : view.planRevisionText}</>
      : log ? <>{name} sẽ thấy nhật ký đã được xác nhận. Bạn không thể đổi lại sau đó.</>
        : <>Kế hoạch của {name} {view.planConfirmText}</>}</p>
    {revision && <FormField label="Nhóm lý do">{(props) => <select {...props} value={reasonCode} disabled={busy} onChange={(event) => setReasonCode(event.target.value)}>{options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>}</FormField>}
    {(revision || log) && <FormField label={revision ? "Góp ý" : "Ghi chú (không bắt buộc)"} error={invalid && "Nhập góp ý ít nhất 5 ký tự."}>{(props) => <textarea {...props} rows={revision ? 4 : 3} maxLength={2000} value={note} disabled={busy}
      placeholder={revision ? "Nêu rõ phần cần bổ sung" : "Nhận xét ngắn cho sinh viên"} onChange={(event) => { setNote(event.target.value); setInvalid(false); }} />}</FormField>}
    <DialogError>{error?.message}</DialogError>
    {stale ? <DialogActions cancel="Đóng" confirm="Tải lại" onCancel={onReload} onConfirm={onReload} />
      : <DialogActions busy={busy} cancel="Hủy" confirm={revision ? "Gửi yêu cầu" : log ? "Xác nhận" : view.planConfirmLabel} onCancel={onClose} onConfirm={() => void send()} />}
  </Dialog>;
}
