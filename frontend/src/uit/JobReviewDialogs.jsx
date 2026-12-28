import { useState } from "react";

import { Dialog, DialogActions, DialogError } from "../student/Dialog.jsx";
import { formatDate } from "../student/labels.js";
import { NoteField, useDecision } from "./ApplicationReviewDialogs.jsx";
import { noteError } from "./application-review-view.js";

const path = "/uit/jobs";

export function ApproveJobDialog({ item: job, onClose, onDone }) {
  const { busy, error, send } = useDecision(path, job.id, onDone);
  const close = () => onClose(Boolean(error));
  return <Dialog title="Duyệt và đăng tin?" busy={busy} onClose={close}>
    <p><strong>{job.title}</strong> của <strong>{job.company.name}</strong> sẽ hiện ngay cho sinh viên đến hết {formatDate(job.deadline)}.</p>
    <p>Doanh nghiệp cũng nhận được thông báo.</p>
    <DialogError>{error}</DialogError>
    <DialogActions busy={busy} cancel="Hủy" confirm="Duyệt và đăng tin" onCancel={close} onConfirm={() => void send("approve", null, "Đã duyệt và đăng tin.")} />
  </Dialog>;
}

/** Both decisions send a note the company reads; only the words around it differ. */
function NoteDialog({ job, onClose, onDone, decision, reasonCode, title, intro, label, subject, placeholder, confirm, done, danger }) {
  const { busy, error, send } = useDecision(path, job.id, onDone);
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const close = () => onClose(Boolean(error));
  const submit = () => {
    setTried(true);
    if (!noteError(note)) void send(decision, { reasonCode, note: note.trim() }, done);
  };
  return <Dialog title={title} busy={busy} onClose={close}>
    <p>{intro}</p>
    <NoteField label={label} value={note} error={tried ? noteError(note, subject) : ""} onChange={setNote} placeholder={placeholder} />
    <DialogError>{error}</DialogError>
    <DialogActions danger={danger} busy={busy} cancel="Hủy" confirm={confirm} onCancel={close} onConfirm={submit} />
  </Dialog>;
}

export function ReviseJobDialog({ item: job, ...props }) {
  return <NoteDialog {...props} job={job} decision="request-revision" reasonCode="UIT_REVISION_REQUIRED" title="Yêu cầu chỉnh sửa"
    intro={<><strong>{job.company.name}</strong> sẽ nhận được nội dung này, sửa tin rồi gửi lại cho UIT.</>}
    label="Nội dung cần sửa" subject="Nội dung" placeholder="Nêu rõ phần cần sửa hoặc bổ sung" confirm="Gửi yêu cầu" done="Đã gửi yêu cầu chỉnh sửa đến doanh nghiệp." />;
}

export function RejectJobDialog({ item: job, ...props }) {
  return <NoteDialog {...props} job={job} danger decision="reject" reasonCode="UIT_REJECTED" title="Từ chối tin?"
    intro={<><strong>{job.title}</strong> sẽ không được đăng và doanh nghiệp không sửa lại được tin này. Nếu chỉ cần sửa nội dung, hãy chọn Yêu cầu chỉnh sửa.</>}
    label="Lý do gửi doanh nghiệp" subject="Lý do" placeholder="Nêu ngắn gọn, lịch sự" confirm="Từ chối tin" done="Đã từ chối tin và báo cho doanh nghiệp." />;
}
