import { useEffect, useMemo, useState } from "react";
import {
  CalendarBlank,
  Check,
  CheckCircle,
  CircleNotch,
  ClockCounterClockwise,
  FileText,
  NotePencil,
  PaperPlaneTilt,
  SealCheck,
  Warning,
  X,
} from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { EmptyHint, Panel, Status } from "../shared/WorkspaceShell.jsx";
import { AiWeeklyLogSummary } from "./AiAssistant.jsx";
import "./weekly-log.css";

const statusCopy = {
  DRAFT: ["Bản nháp", "neutral"],
  SUBMITTED: ["Chờ doanh nghiệp", "warning"],
  COMPANY_REVISION_REQUIRED: ["Cần chỉnh sửa", "urgent"],
  COMPANY_CONFIRMED: ["Đã xác nhận", "success"],
  CANCELLED: ["Đã hủy", "neutral"],
};

const actionCopy = {
  SUBMIT: "Sinh viên đã nộp nhật ký",
  COMPANY_CONFIRM: "Doanh nghiệp đã xác nhận",
  COMPANY_REQUEST_REVISION: "Doanh nghiệp yêu cầu chỉnh sửa",
  CANCEL: "Nhật ký đã hủy",
};

const roleBase = {
  company: "/company/internships",
  admin: "/uit/internship-supervision",
};

const dateFormatter = new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" });
const dateTimeFormatter = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" });

function formatDate(value, withTime = false) {
  if (!value) return "—";
  const date = withTime ? new Date(value) : new Date(`${value.slice(0, 10)}T00:00:00`);
  return (withTime ? dateTimeFormatter : dateFormatter).format(date);
}

function getError(error) {
  return error?.message || "Không thể kết nối đến hệ thống. Vui lòng thử lại.";
}

function ReviewModal({ mode, busy, error, onClose, onSubmit }) {
  const revision = mode === "revision";
  const [reasonCode, setReasonCode] = useState("LOG_CONTENT_INCOMPLETE");
  const [note, setNote] = useState("");
  return <div className="modal-backdrop" onMouseDown={onClose}>
    <div className="modal portal-modal weekly-log-modal" role="dialog" aria-modal="true" aria-labelledby="weekly-log-modal-title" onMouseDown={(event) => event.stopPropagation()}>
      <button type="button" className="modal-close" aria-label="Đóng" disabled={busy} onClick={onClose}><X /></button>
      <span className={`modal-icon ${revision ? "" : "success"}`}>{revision ? <NotePencil /> : <SealCheck />}</span>
      <h2 id="weekly-log-modal-title">{revision ? "Yêu cầu chỉnh sửa nhật ký" : "Xác nhận nhật ký tuần"}</h2>
      <p>{revision ? "Góp ý sẽ được gửi đến sinh viên và lưu trong lịch sử xử lý." : "Xác nhận rằng nội dung phản ánh đúng công việc và tiến độ trong tuần."}</p>
      <div className="modal-form">
        {revision && <label><span>Nhóm lý do *</span><select value={reasonCode} onChange={(event) => setReasonCode(event.target.value)}><option value="LOG_CONTENT_INCOMPLETE">Nội dung chưa đầy đủ</option><option value="OUTCOME_NEEDS_EVIDENCE">Kết quả cần làm rõ</option><option value="NEXT_PLAN_NEEDS_DETAIL">Kế hoạch tuần tới chưa cụ thể</option><option value="OTHER">Lý do khác</option></select></label>}
        <label><span>{revision ? "Góp ý chi tiết *" : "Ghi chú (không bắt buộc)"}</span><textarea autoFocus value={note} onChange={(event) => setNote(event.target.value)} maxLength={2000} placeholder={revision ? "Nêu rõ nội dung sinh viên cần bổ sung..." : "Ghi nhận ngắn của người hướng dẫn..."} /></label>
      </div>
      {error && <p className="form-error" role="alert"><Warning />{error}</p>}
      <div className="modal-actions"><button type="button" className="secondary-button" disabled={busy} onClick={onClose}>Hủy</button><button type="button" className="primary-button" disabled={busy || (revision && note.trim().length < 5)} onClick={() => onSubmit({ reasonCode: revision ? reasonCode : null, note: note.trim() || null })}>{busy ? <><CircleNotch className="spin" />Đang xử lý</> : revision ? <><PaperPlaneTilt />Gửi yêu cầu</> : <><Check />Xác nhận nhật ký</>}</button></div>
    </div>
  </div>;
}

function LogFields({ log }) {
  return <div className="weekly-log-readonly">
    <div><small>Công việc đã thực hiện</small><p>{log.workSummary || "—"}</p></div>
    <div><small>Kết quả đạt được</small><p>{log.outcomes || "—"}</p></div>
    <div><small>Khó khăn và hướng xử lý</small><p>{log.difficulties || "—"}</p></div>
    <div><small>Kế hoạch tuần tiếp theo</small><p>{log.nextPlan || "—"}</p></div>
  </div>;
}

function LogHistory({ history = [] }) {
  if (!history.length) return <EmptyHint icon={ClockCounterClockwise} title="Chưa có lịch sử xử lý" text="Lịch sử bắt đầu khi sinh viên nộp nhật ký lần đầu." />;
  return <ol className="weekly-log-history">{[...history].reverse().map((entry) => <li key={entry.id}><span><CheckCircle weight="fill" /></span><div><strong>{actionCopy[entry.action] || entry.action}</strong><small>{entry.actorName} · {formatDate(entry.createdAt, true)}</small>{entry.note && <blockquote>{entry.note}</blockquote>}</div></li>)}</ol>;
}

export function WeeklyLogPanel({ role, placementId }) {
  const { authorizedRequest } = useAuth();
  const [data, setData] = useState(null);
  const [globalSummary, setGlobalSummary] = useState(null);
  const [overdueTotal, setOverdueTotal] = useState(null);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [reviewMode, setReviewMode] = useState("");

  const endpoint = `${roleBase[role]}/${placementId}/weekly-logs`;
  const logs = data?.logs || [];
  const selected = logs.find((log) => log.id === selectedId) || logs[0] || null;
  const orderedLogs = useMemo(() => [...logs].sort((a, b) => b.weekNumber - a.weekNumber), [logs]);
  const chronologicalLogs = useMemo(() => [...logs].sort((a, b) => a.weekNumber - b.weekNumber), [logs]);
  const logsByWeek = useMemo(() => new Map(logs.map((log) => [log.weekNumber, log])), [logs]);
  // What AI2 summarises: each submitted week's status and latest submission number.
  const aiLogsKey = useMemo(() => chronologicalLogs.filter((log) => log.currentSubmissionNo > 0)
    .map((log) => `${log.id}:${log.status}:${log.currentSubmissionNo}`).join("|"), [chronologicalLogs]);

  const load = async (keepSelection = true) => {
    setLoading(true);
    setError("");
    try {
      const requests = [authorizedRequest(endpoint)];
      if (role === "admin") {
        requests.push(authorizedRequest("/uit/internship-supervision/summary"));
        requests.push(authorizedRequest("/uit/internship-supervision/overdue"));
      }
      const [viewResponse, summaryResponse, overdueResponse] = await Promise.all(requests);
      setData(viewResponse.data);
      setSelectedId((current) => keepSelection && viewResponse.data.logs.some((log) => log.id === current) ? current : viewResponse.data.logs[0]?.id || "");
      if (summaryResponse) setGlobalSummary(summaryResponse.data);
      if (overdueResponse) setOverdueTotal(overdueResponse.data.length);
    } catch (requestError) {
      setError(getError(requestError));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setData(null);
    setSelectedId("");
    setMessage("");
    void load(false);
  }, [endpoint]);
  useEffect(() => { setError(""); }, [selected?.id, selected?.version]);

  const applyView = (next, preferredId = selectedId) => {
    setData(next);
    setSelectedId(next.logs.some((log) => log.id === preferredId) ? preferredId : next.logs[0]?.id || "");
  };

  const review = async (payload) => {
    if (!selected || busy) return;
    const revision = reviewMode === "revision";
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await authorizedRequest(`${endpoint}/${selected.id}/${revision ? "request-revision" : "confirm"}`, {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ expectedVersion: selected.version, ...payload }),
      });
      applyView(response.data, selected.id);
      setReviewMode("");
      setMessage(revision ? `Đã gửi yêu cầu chỉnh sửa nhật ký tuần ${selected.weekNumber}.` : `Đã xác nhận nhật ký tuần ${selected.weekNumber}.`);
    } catch (requestError) {
      setError(getError(requestError));
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) return <Panel title="Nhật ký thực tập hằng tuần"><div className="portal-loading" role="status"><CircleNotch className="spin" />Đang tải nhật ký thực tập...</div></Panel>;
  if (error && !data) return <Panel title="Nhật ký thực tập hằng tuần"><div className="portal-error" role="alert"><Warning />{error}<button type="button" className="secondary-button small" onClick={() => void load(false)}>Thử lại</button></div></Panel>;

  const selectedStatus = selected ? statusCopy[selected.status] || [selected.status, "neutral"] : null;
  return <>
    {message && <div className="toast" role="status"><CheckCircle weight="fill" />{message}</div>}
    <Panel title="Nhật ký thực tập hằng tuần" action={<Status tone="info">{logs.length} tuần</Status>} className="weekly-log-panel">
      <div className="weekly-log-summary">
        <div><span>Tổng nhật ký</span><strong>{data?.summary.total || 0}</strong></div>
        <div><span>Đã xác nhận</span><strong>{data?.summary.confirmed || 0}</strong></div>
        <div><span>Chờ doanh nghiệp</span><strong>{data?.summary.awaitingCompany || 0}</strong></div>
        <div className={data?.summary.overdue ? "needs-attention" : ""}><span>Quá hạn</span><strong>{data?.summary.overdue || 0}</strong></div>
      </div>
      {role === "admin" && globalSummary && <div className="weekly-global-summary"><div><small>Toàn trường</small><strong>{globalSummary.startedPlacements} kỳ đang diễn ra · {globalSummary.totalLogs} nhật ký</strong></div><span><Warning />{overdueTotal ?? globalSummary.overdue} nhật ký quá hạn cần theo dõi</span></div>}
      {error && <p className="review-error weekly-log-error" role="alert"><Warning />{error}</p>}
      {logs.length > 0 && <AiWeeklyLogSummary key={placementId} role={role} placementId={placementId} logsKey={aiLogsKey} onSelectWeek={(weekNumber) => { const log = logsByWeek.get(weekNumber); if (log) setSelectedId(log.id); }} />}
      <div className="weekly-log-toolbar">
        <p>{role === "company" ? "Kiểm tra nội dung trước khi xác nhận hoặc gửi góp ý." : "UIT theo dõi tiến độ; nội dung nhật ký do sinh viên và doanh nghiệp xác nhận."}</p>
        <button type="button" className="secondary-button small" disabled={loading || busy} onClick={() => void load()}>{loading ? <CircleNotch className="spin" /> : <ClockCounterClockwise />}Làm mới</button>
      </div>
      {!logs.length ? <EmptyHint icon={FileText} title="Chưa có nhật ký tuần" text="Nhật ký sẽ xuất hiện khi kỳ thực tập bắt đầu và sinh viên tạo tuần đầu tiên." /> : <div className="weekly-log-workspace">
        <nav className="weekly-log-list" aria-label="Danh sách tuần thực tập">{orderedLogs.map((log) => { const copy = statusCopy[log.status] || [log.status, "neutral"]; return <button type="button" key={log.id} className={selected?.id === log.id ? "selected" : ""} onClick={() => setSelectedId(log.id)}><span className="week-number">T{log.weekNumber}</span><span><strong>Tuần {log.weekNumber}</strong><small>{formatDate(log.periodStart)} – {formatDate(log.periodEnd)}</small></span><Status tone={copy[1]}>{log.overdue ? "Quá hạn" : copy[0]}</Status></button>; })}</nav>
        {selected && <section className="weekly-log-detail" aria-label={`Nhật ký tuần ${selected.weekNumber}`}>
          <header><div><span className="weekly-eyebrow"><CalendarBlank />Tuần {selected.weekNumber} · Hạn {formatDate(selected.dueDate)}</span><h3>{formatDate(selected.periodStart)} – {formatDate(selected.periodEnd)}</h3></div><div className="weekly-log-state"><Status tone={selected.overdue ? "urgent" : selectedStatus[1]}>{selected.overdue ? "Quá hạn" : selectedStatus[0]}</Status><small>Phiên bản {selected.version} · Lần nộp {selected.currentSubmissionNo}</small></div></header>
          {selected.status === "COMPANY_REVISION_REQUIRED" && selected.latestNote && <div className="weekly-revision-note"><Warning /><div><strong>Nội dung cần chỉnh sửa</strong><p>{selected.latestNote}</p></div></div>}
          <LogFields log={selected} />
          <div className="weekly-log-actions">
            {role === "company" && selected.availableActions.includes("REQUEST_REVISION") && <button type="button" className="secondary-button danger-text" disabled={busy} onClick={() => { setError(""); setReviewMode("revision"); }}><NotePencil />Yêu cầu sửa</button>}
            {role === "company" && selected.availableActions.includes("CONFIRM") && <button type="button" className="primary-button" disabled={busy} onClick={() => { setError(""); setReviewMode("confirm"); }}><SealCheck />Xác nhận nhật ký</button>}
          </div>
          <div className="weekly-log-history-section"><h4>Lịch sử xử lý</h4><LogHistory history={selected.history} /></div>
        </section>}
      </div>}
    </Panel>
    {reviewMode && <ReviewModal mode={reviewMode} busy={busy} error={error} onClose={() => { if (!busy) { setReviewMode(""); setError(""); } }} onSubmit={(payload) => void review(payload)} />}
  </>;
}
