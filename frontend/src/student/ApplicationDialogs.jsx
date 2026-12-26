import { useEffect, useState } from "react";
import { CircleNotch } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { Dialog, DialogActions, DialogError } from "./Dialog.jsx";
import { DocumentChoice } from "./DocumentChoice.jsx";
import { documentTypeLabels, formatDate } from "./labels.js";

const typeLabel = (type) => documentTypeLabels[type] || documentTypeLabels.OTHER;
const minimumNote = 5; // the API rejects a shorter reason

function useCommand(application, onDone) {
  const { authorizedRequest } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const send = async (action, body, message) => {
    setBusy(true);
    setError("");
    try {
      const response = await authorizedRequest(`/applications/${application.id}/${action}`, {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      onDone(response.data, message);
    } catch (requestError) {
      setError(requestError.message);
      setBusy(false);
    }
  };
  return { busy, error, send };
}

export function SupplementDialog({ application, request, onClose, onDone }) {
  const { authorizedRequest } = useAuth();
  const [documents, setDocuments] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [loadError, setLoadError] = useState("");
  const { busy, error, send } = useCommand(application, onDone);
  const required = request?.metadata?.requiredDocumentTypes || [];

  useEffect(() => {
    let active = true;
    const submitted = new Set(application.documents.map((document) => document.sourceDocumentId));
    authorizedRequest("/students/me/documents").then(({ data }) => {
      if (!active) return;
      const available = data.filter((document) => document.verificationStatus === "VERIFIED" && !submitted.has(document.id));
      const needed = new Set(request?.metadata?.requiredDocumentTypes);
      setDocuments(available);
      setSelectedIds(available.filter((document) => needed.has(document.documentType)).map((document) => document.id));
    }).catch((requestError) => { if (active) setLoadError(requestError.message); });
    return () => { active = false; };
  }, [authorizedRequest, application, request]);

  const chosenTypes = new Set((documents || []).filter((document) => selectedIds.includes(document.id)).map((document) => document.documentType));
  const missing = required.filter((type) => !chosenTypes.has(type));
  const toggle = (id) => setSelectedIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);

  return <Dialog title="Bổ sung hồ sơ" busy={busy} onClose={onClose}>
    <p>UIT cần: <strong>{required.map(typeLabel).join(", ") || "tài liệu bổ sung"}</strong>. Hạn nộp {formatDate(request?.metadata?.dueAt)}.</p>
    {documents
      ? documents.length
        ? <div className="apply-choices" role="group" aria-label="Tài liệu bổ sung">{documents.map((document) => <DocumentChoice key={document.id} type="checkbox" document={document} checked={selectedIds.includes(document.id)} onChange={() => toggle(document.id)}
          detail={`${typeLabel(document.documentType)}, phiên bản ${document.version}`} tag={required.includes(document.documentType) && "Cần nộp"} tone="miss" />)}</div>
        : <DialogError>Bạn chưa có tài liệu mới đã được UIT xác minh. Hãy tải lên ở mục Hồ sơ &amp; CV trước khi nộp lại.</DialogError>
      : !loadError && <div className="portal-loading" role="status"><CircleNotch className="spin" size={20} />Đang tải tài liệu...</div>}
    {documents?.length > 0 && missing.length > 0 && <DialogError>Còn thiếu: {missing.map(typeLabel).join(", ")}.</DialogError>}
    <DialogError>{loadError || error}</DialogError>
    <small>Khi nộp, bạn đồng ý chia sẻ các tài liệu đã chọn với UIT, và với doanh nghiệp sau khi hồ sơ đạt.</small>
    <DialogActions busy={busy} disabled={!selectedIds.length || missing.length > 0} cancel="Để sau" confirm="Nộp bổ sung" onCancel={onClose}
      onConfirm={() => void send("resubmit", { documents: selectedIds.map((documentId) => ({ documentId })), consentToShare: true }, "Đã nộp bổ sung. UIT sẽ kiểm tra lại hồ sơ.")} />
  </Dialog>;
}

const withdrawalReasons = [
  ["STUDENT_CHANGED_PLAN", "Thay đổi kế hoạch cá nhân"],
  ["STUDENT_ACCEPTED_OTHER_OPPORTUNITY", "Đã chọn cơ hội khác"],
  ["STUDENT_OTHER_REASON", "Lý do khác"],
];

export function WithdrawDialog({ application, interview = false, onClose, onDone }) {
  const reasons = interview ? [["STUDENT_SCHEDULE_CONFLICT", "Trùng lịch học hoặc lịch cá nhân"], ...withdrawalReasons] : withdrawalReasons;
  const [reasonCode, setReasonCode] = useState(reasons[0][0]);
  const [note, setNote] = useState("");
  const { busy, error, send } = useCommand(application, onDone);
  const { job } = application;

  return <Dialog title={interview ? "Hủy tham gia phỏng vấn?" : "Rút đơn ứng tuyển?"} busy={busy} onClose={onClose}>
    <p>{interview
      ? <>Lịch phỏng vấn với <strong>{job.company.name}</strong> sẽ bị hủy và đơn chuyển sang Đã rút.</>
      : <>UIT và doanh nghiệp sẽ dừng xử lý đơn <strong>{job.title}</strong>.</>}</p>
    <label><span>Lý do</span><select value={reasonCode} onChange={(event) => setReasonCode(event.target.value)}>{reasons.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    <label><span>Nói rõ hơn</span><textarea rows={3} maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Vài chữ để UIT và doanh nghiệp nắm được" /></label>
    <DialogError>{error}</DialogError>
    <DialogActions danger busy={busy} disabled={note.trim().length < minimumNote} cancel="Giữ lại đơn" confirm={interview ? "Hủy tham gia" : "Rút đơn"} onCancel={onClose}
      onConfirm={() => void send(interview ? "cancel-interview" : "withdraw", { reasonCode, note: note.trim() }, interview ? "Đã hủy tham gia phỏng vấn và báo cho UIT, doanh nghiệp." : "Đã rút đơn và báo cho đơn vị đang xử lý.")} />
  </Dialog>;
}

export function InterviewCancelDialog({ interview, onClose, onDone }) {
  const [note, setNote] = useState("");
  const { job, applicationId } = interview;
  const { busy, error, send } = useCommand({ id: applicationId }, onDone);

  return <Dialog title="Không thể tham gia?" busy={busy} onClose={onClose}>
    <p>Hủy buổi phỏng vấn cũng sẽ <strong>rút đơn {job.title}</strong> tại {job.company.name}. Bạn không lấy lại được buổi hẹn này.</p>
    <label><span>Lý do</span><textarea rows={4} maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Vài chữ để doanh nghiệp nắm được" /></label>
    <DialogError>{error}</DialogError>
    <small>Lý do được gửi đến doanh nghiệp và lưu trong lịch sử đơn.</small>
    <DialogActions danger busy={busy} disabled={note.trim().length < minimumNote} cancel="Giữ lịch hẹn" confirm="Hủy và rút đơn" onCancel={onClose}
      onConfirm={() => void send("cancel-interview", { reasonCode: "STUDENT_CANCELLED_INTERVIEW", note: note.trim() }, "Đã hủy buổi phỏng vấn, rút đơn và báo cho doanh nghiệp.")} />
  </Dialog>;
}

export function OfferDialog({ application, decline = false, onClose, onDone }) {
  const [note, setNote] = useState("");
  const { busy, error, send } = useCommand(application, onDone);
  const { job, recruitmentResult } = application;

  if (decline) return <Dialog title="Từ chối lời mời?" busy={busy} onClose={onClose}>
    <p>Lý do của bạn sẽ được gửi đến <strong>{job.company.name}</strong> và lưu trong lịch sử đơn.</p>
    <label><span>Lý do</span><textarea rows={3} maxLength={2000} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Ví dụ: Tôi đã chọn một cơ hội phù hợp hơn" /></label>
    <DialogError>{error}</DialogError>
    <DialogActions danger busy={busy} disabled={note.trim().length < minimumNote} cancel="Xem lại" confirm="Từ chối lời mời" onCancel={onClose}
      onConfirm={() => void send("offer/decline", { reasonCode: "STUDENT_DECLINED_OFFER", note: note.trim() }, "Đã từ chối lời mời và gửi lý do cho doanh nghiệp.")} />
  </Dialog>;

  return <Dialog title="Nhận lời mời?" busy={busy} onClose={onClose}>
    <p>Bạn chọn thực tập tại <strong>{job.company.name}</strong>, vị trí {job.title}{recruitmentResult?.startDate && <>, bắt đầu {formatDate(recruitmentResult.startDate)}</>}.</p>
    <p>Khi UIT xác nhận, các đơn khác của bạn sẽ được đóng lại.</p>
    <DialogError>{error}</DialogError>
    <DialogActions busy={busy} cancel="Xem lại" confirm="Nhận lời mời" onCancel={onClose}
      onConfirm={() => void send("offer/accept", null, "Bạn đã nhận lời mời. UIT sẽ xác nhận nơi thực tập ở bước tiếp theo.")} />
  </Dialog>;
}
