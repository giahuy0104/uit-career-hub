import { useState } from "react";

import { useAuth } from "../auth/AuthContext.jsx";
import { Dialog, DialogActions, DialogError } from "../student/Dialog.jsx";
import { formatBytes } from "../student/labels.js";
import { localDay, offerFileError } from "./candidate-view.js";
import { InterviewSlotPicker } from "./InterviewSlotPicker.jsx";
import { RejectionNote } from "./RejectionNote.jsx";

const minimumNote = 5; // the API rejects a shorter reason

/** Runs one command on the application and keeps the dialog open when it fails. */
export function useCommand() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (task) => {
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (requestError) {
      setError(requestError.message);
      setBusy(false);
    }
  };
  return { busy, error, run };
}

const post = (body) => ({ method: "POST", headers: { "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify(body) });

export function InterviewDialog({ application, interviewerName, onClose, onInvited }) {
  const { authorizedRequest } = useAuth();
  const { busy, error, run } = useCommand();
  const [date, setDate] = useState(localDay(1));
  const [time, setTime] = useState("09:30");
  const [mode, setMode] = useState("ONLINE");
  const [interviewer, setInterviewer] = useState(interviewerName || "");
  const [meetingUrl, setMeetingUrl] = useState("");
  const [location, setLocation] = useState("");
  const placeReady = mode === "PHONE" || (mode === "ONLINE" ? /^https?:\/\/.+/.test(meetingUrl.trim()) : location.trim().length >= 3);
  const ready = date && time && interviewer.trim().length >= 2 && placeReady;
  const send = () => run(async () => {
    await authorizedRequest(`/companies/me/applications/${application.id}/interviews`, post({
      scheduledAt: `${date}T${time}:00+07:00`,
      timeZone: "Asia/Ho_Chi_Minh",
      mode,
      interviewerName: interviewer.trim(),
      ...(mode === "ONLINE" ? { meetingUrl: meetingUrl.trim() } : {}),
      ...(mode === "ONSITE" ? { location: location.trim() } : {}),
    }));
    await onInvited("Đã tạo lịch và gửi lời mời phỏng vấn.");
  });

  return <Dialog title="Mời phỏng vấn" busy={busy} onClose={onClose}>
    <p><strong>{application.student.fullName}</strong>, {application.job.title}</p>
    <InterviewSlotPicker applicationId={application.id} date={date} time={time} onPick={(day, hour) => { setDate(day); setTime(hour); }} />
    <div className="candidate-fields">
      <label><span>Ngày</span><input type="date" value={date} min={localDay()} onChange={(event) => setDate(event.target.value)} /></label>
      <label><span>Giờ</span><input type="time" value={time} onChange={(event) => setTime(event.target.value)} /></label>
      <label><span>Hình thức</span><select value={mode} onChange={(event) => setMode(event.target.value)}><option value="ONLINE">Trực tuyến</option><option value="ONSITE">Tại văn phòng</option><option value="PHONE">Điện thoại</option></select></label>
      <label><span>Người phỏng vấn</span><input type="text" value={interviewer} maxLength={150} onChange={(event) => setInterviewer(event.target.value)} /></label>
    </div>
    {mode === "ONLINE" && <label><span>Đường dẫn tham gia</span><input type="url" value={meetingUrl} maxLength={2000} onChange={(event) => setMeetingUrl(event.target.value)} placeholder="https://meet.google.com/..." /></label>}
    {mode === "ONSITE" && <label><span>Địa điểm</span><input type="text" value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Địa chỉ, tầng, phòng" /></label>}
    <DialogError>{error}</DialogError>
    <DialogActions busy={busy} disabled={!ready} cancel="Hủy" confirm="Gửi lời mời" onCancel={onClose} onConfirm={() => void send()} />
  </Dialog>;
}

/** "Không phù hợp" while screening, or "Chưa đạt" after the interview. The student reads the reason. */
export function RejectDialog({ application, afterInterview = false, onClose, onDone }) {
  const { authorizedRequest } = useAuth();
  const { busy, error, run } = useCommand();
  const [note, setNote] = useState("");
  const send = () => run(async () => {
    const response = afterInterview
      ? await authorizedRequest(`/companies/me/applications/${application.id}/results`, post({ outcome: "FAIL", reasonCode: "INTERVIEW_SKILL_GAP", note: note.trim() }))
      : await authorizedRequest(`/companies/me/applications/${application.id}/reject`, post({ reasonCode: "COMPANY_NOT_SUITABLE", note: note.trim() }));
    onDone(response.data, afterInterview ? "Đã ghi nhận kết quả chưa đạt." : "Đã ghi nhận ứng viên không phù hợp.");
  });

  return <Dialog title={afterInterview ? "Chưa đạt phỏng vấn?" : "Không phù hợp?"} busy={busy} onClose={onClose}>
    <p><strong>{application.student.fullName}</strong> sẽ nhận được lý do này. Bạn không thể mở lại hồ sơ sau khi gửi.</p>
    <label><span>Lý do</span><textarea rows={4} value={note} maxLength={2000} onChange={(event) => setNote(event.target.value)} placeholder="Nêu ngắn gọn, lịch sự" /></label>
    <RejectionNote applicationId={application.id} stage={afterInterview ? "INTERVIEW" : "SCREENING"} hint={note} onUse={setNote} />
    <DialogError>{error}</DialogError>
    <DialogActions danger busy={busy} disabled={note.trim().length < minimumNote} cancel="Hủy" confirm="Gửi kết quả" onCancel={onClose} onConfirm={() => void send()} />
  </Dialog>;
}

export function CompanyOfferDialog({ application, onClose, onDone }) {
  const { authorizedRequest } = useAuth();
  const { busy, error, run } = useCommand();
  const [startDate, setStartDate] = useState(localDay(1));
  const [file, setFile] = useState(null);
  const [note, setNote] = useState("");
  const fileError = file ? offerFileError(file) : "";
  const path = `/companies/me/applications/${application.id}`;
  const upload = async () => {
    const { data } = await authorizedRequest(`${path}/offer-document/uploads`, {
      method: "POST",
      body: JSON.stringify({ fileName: file.name, mimeType: "application/pdf", fileSizeBytes: file.size }),
    });
    const stored = await fetch(data.uploadUrl, { method: data.method, headers: data.headers, body: file });
    if (!stored.ok) throw new Error("Chưa tải được tệp offer lên. Vui lòng thử lại.");
    await authorizedRequest(`${path}/offer-document/uploads/${data.uploadId}/complete`, { method: "POST" });
    return data.uploadId;
  };
  const send = () => run(async () => {
    const offerUploadId = file ? await upload() : null;
    const response = await authorizedRequest(`${path}/results`, post({
      outcome: "PASS",
      startDate,
      ...(note.trim() ? { internalNote: note.trim() } : {}),
      ...(offerUploadId ? { offerUploadId } : {}),
    }));
    onDone(response.data, "Đã gửi offer và chờ sinh viên phản hồi.");
  });

  return <Dialog title="Gửi offer" busy={busy} onClose={onClose}>
    <p><strong>{application.student.fullName}</strong> đạt phỏng vấn. Sinh viên sẽ xem và trả lời offer.</p>
    <label><span>Ngày bắt đầu dự kiến</span><input type="date" value={startDate} min={localDay()} onChange={(event) => setStartDate(event.target.value)} /></label>
    <div className="candidate-file" role="group" aria-label="Tệp offer">
      <strong>Tệp offer (không bắt buộc)</strong>
      <div>
        <label className="secondary-button">{file ? "Đổi tệp" : "Chọn tệp PDF"}<input type="file" className="sr-only" accept="application/pdf,.pdf" disabled={busy} onChange={(event) => { setFile(event.target.files?.[0] || file); event.target.value = ""; }} /></label>
        {file ? <><small>{file.name}, {formatBytes(file.size)}</small><button type="button" className="link-button" disabled={busy} onClick={() => setFile(null)}>Bỏ tệp</button></> : <small>Tối đa 10 MB</small>}
      </div>
    </div>
    <label><span>Ghi chú nội bộ</span><textarea rows={3} value={note} maxLength={2000} onChange={(event) => setNote(event.target.value)} placeholder="Chỉ công ty bạn xem được" /></label>
    <DialogError>{fileError || error}</DialogError>
    <DialogActions busy={busy} disabled={!startDate || Boolean(fileError)} cancel="Hủy" confirm="Gửi offer" onCancel={onClose} onConfirm={() => void send()} />
  </Dialog>;
}
