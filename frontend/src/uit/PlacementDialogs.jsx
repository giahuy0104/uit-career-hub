import { useState } from "react";

import { localDay } from "../company/candidate-view.js";
import { Dialog, DialogActions, DialogError } from "../student/Dialog.jsx";
import { FieldNote, NoteField, useDecision } from "./ApplicationReviewDialogs.jsx";
import { confirmedText, transitionErrors } from "./placement-view.js";

const optionalNote = <>Ghi chú <small className="review-optional">(không bắt buộc)</small></>;
const noteBody = (note) => (note.trim() ? { note: note.trim() } : {});

function DateField({ label, error, hint, onChange, ...input }) {
  return <label><span>{label}</span>
    <input type="date" {...input} aria-invalid={Boolean(error)} aria-describedby={error ? "review-date-error" : undefined} onChange={(event) => onChange(event.target.value)} />
    {hint && !error && <small>{hint}</small>}
    <FieldNote id="review-date-error">{error}</FieldNote>
  </label>;
}

export function ConfirmPlacementDialog({ item: application, onClose, onDone }) {
  const { student, job, recruitmentResult } = application;
  const { busy, error, send } = useDecision("/uit/applications", application.id, onDone);
  const [startDate, setStartDate] = useState(recruitmentResult?.startDate?.slice(0, 10) || "");
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const close = () => onClose(Boolean(error));
  const submit = () => {
    setTried(true);
    if (startDate) void send("confirm-placement", { startDate, ...noteBody(note) }, ({ autoWithdrawnApplicationIds }) => confirmedText(student.fullName, autoWithdrawnApplicationIds?.length));
  };
  return <Dialog title="Xác nhận nơi thực tập?" busy={busy} onClose={close}>
    <p><strong>{student.fullName}</strong> sẽ thực tập ở vị trí <strong>{job.title}</strong> tại <strong>{job.company.name}</strong>.</p>
    <p>Các đơn khác còn mở của sinh viên sẽ tự đóng, lịch phỏng vấn liên quan bị hủy. Bước này không hoàn tác được.</p>
    <DateField label="Ngày bắt đầu" value={startDate} error={tried && !startDate ? "Chọn ngày bắt đầu." : ""} onChange={setStartDate} />
    <NoteField label={optionalNote} rows={3} maxLength={500} value={note} onChange={setNote} />
    <DialogError>{error}</DialogError>
    <DialogActions busy={busy} cancel="Hủy" confirm="Xác nhận" onCancel={close} onConfirm={submit} />
  </Dialog>;
}

function TransitionDialog({ item: placement, onClose, onDone, action, title, dateLabel, text, doneText, startDate }) {
  const { student, job } = placement;
  const { busy, error, send } = useDecision("/uit/placements", placement.id, onDone);
  const today = localDay();
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const errors = transitionErrors({ date, note }, { today, startDate });
  const shown = tried ? errors : {};
  const close = () => onClose(Boolean(error));
  const submit = () => {
    setTried(true);
    if (!errors.date && !errors.note) void send(action, { expectedVersion: placement.version, effectiveDate: date, ...noteBody(note) }, doneText);
  };
  return <Dialog title={title} busy={busy} onClose={close}>
    <p><strong>{student.fullName}</strong>, {job.title} tại {job.company.name}. {text}</p>
    <DateField label={dateLabel} max={today} min={startDate} value={date} error={shown.date} hint="Không chọn được ngày trong tương lai." onChange={setDate} />
    <NoteField label={optionalNote} rows={3} maxLength={1000} value={note} error={shown.note} onChange={setNote} />
    <DialogError>{error}</DialogError>
    <DialogActions busy={busy} cancel="Hủy" confirm="Ghi nhận" onCancel={close} onConfirm={submit} />
  </Dialog>;
}

export const StartPlacementDialog = (props) => <TransitionDialog {...props} action="start" title="Ghi nhận bắt đầu thực tập" dateLabel="Ngày bắt đầu thực tế"
  text="Sinh viên và doanh nghiệp đều nhận được thông báo." doneText={`Đã ghi nhận ${props.item.student.fullName} bắt đầu thực tập.`} />;

export const CompletePlacementDialog = (props) => <TransitionDialog {...props} action="complete" title="Ghi nhận hoàn thành" dateLabel="Ngày hoàn thành" startDate={props.item.actualStartDate || undefined}
  text="Sinh viên và doanh nghiệp đều nhận được thông báo và gửi được phiếu đánh giá." doneText={`Đã ghi nhận ${props.item.student.fullName} hoàn thành thực tập.`} />;
