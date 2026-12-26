import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CalendarBlank,
  Check,
  CheckCircle,
  CircleNotch,
  ClipboardText,
  ClockCounterClockwise,
  MagnifyingGlass,
  PaperPlaneTilt,
  PencilSimple,
  SealCheck,
  Warning,
  X,
} from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { EmptyHint, MetricCard, Panel, Status, userInitials } from "../shared/WorkspaceShell.jsx";
import { WeeklyLogPanel } from "./WeeklyLogPanel.jsx";
import { RiskBadge, RiskCard } from "./InternshipRisk.jsx";
import { LogSimilarityCard } from "./LogSimilarity.jsx";
import "./internship-plan.css";

const statusCopy = {
  NOT_CREATED: ["Chưa tạo kế hoạch", "neutral"],
  DRAFT: ["Bản nháp", "neutral"],
  PENDING_COMPANY_REVIEW: ["Chờ doanh nghiệp duyệt", "warning"],
  COMPANY_REVISION_REQUIRED: ["Doanh nghiệp yêu cầu sửa", "urgent"],
  PENDING_UIT_REVIEW: ["Chờ UIT duyệt", "warning"],
  UIT_REVISION_REQUIRED: ["UIT yêu cầu sửa", "urgent"],
  APPROVED: ["Đã phê duyệt", "success"],
  CANCELLED: ["Đã hủy", "neutral"],
};

const actionCopy = {
  SUBMIT: "Sinh viên đã nộp kế hoạch",
  COMPANY_CONFIRM: "Doanh nghiệp đã xác nhận",
  COMPANY_REQUEST_REVISION: "Doanh nghiệp yêu cầu chỉnh sửa",
  UIT_APPROVE: "UIT đã phê duyệt",
  UIT_REQUEST_REVISION: "UIT yêu cầu chỉnh sửa",
  CANCEL: "Kế hoạch đã hủy",
};

const roleEndpoints = {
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

function statusOf(item) {
  return item?.plan?.status || "NOT_CREATED";
}

function ReviewModal({ mode, role, busy, error, onClose, onSubmit }) {
  const revision = mode === "revision";
  const [reasonCode, setReasonCode] = useState("PLAN_CONTENT_INCOMPLETE");
  const [note, setNote] = useState("");
  const approveText = role === "admin" ? "Phê duyệt kế hoạch" : "Xác nhận kế hoạch";
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal portal-modal internship-review-modal" role="dialog" aria-modal="true" aria-labelledby="internship-review-title" onMouseDown={(event) => event.stopPropagation()}>
        <button type="button" className="modal-close" aria-label="Đóng" onClick={onClose}><X /></button>
        <span className={`modal-icon ${revision ? "" : "success"}`}>{revision ? <PencilSimple /> : <SealCheck />}</span>
        <h2 id="internship-review-title">{revision ? "Yêu cầu chỉnh sửa kế hoạch" : approveText}</h2>
        <p>{revision ? "Góp ý sẽ được gửi cho sinh viên và lưu trong lịch sử xử lý." : "Hành động này sẽ chuyển kế hoạch sang bước tiếp theo và không chỉnh sửa trực tiếp nội dung."}</p>
        {revision && <div className="modal-form">
          <label><span>Nhóm lý do *</span><select value={reasonCode} onChange={(event) => setReasonCode(event.target.value)}><option value="PLAN_CONTENT_INCOMPLETE">Nội dung chưa đầy đủ</option><option value="TIMELINE_NEEDS_ADJUSTMENT">Thời gian cần điều chỉnh</option><option value="SUPERVISOR_INFORMATION_INVALID">Thông tin người hướng dẫn chưa đúng</option><option value="LEARNING_OUTCOMES_NEED_DETAIL">Mục tiêu học tập cần cụ thể hơn</option><option value="OTHER">Lý do khác</option></select></label>
          <label><span>Góp ý chi tiết *</span><textarea autoFocus value={note} onChange={(event) => setNote(event.target.value)} maxLength={2000} placeholder="Nêu rõ nội dung sinh viên cần chỉnh sửa..." /></label>
        </div>}
        {error && <p className="form-error" role="alert"><Warning />{error}</p>}
        <div className="modal-actions"><button type="button" className="secondary-button" disabled={busy} onClick={onClose}>Hủy</button><button type="button" className="primary-button" disabled={busy || (revision && note.trim().length < 5)} onClick={() => onSubmit(revision ? { reasonCode, note: note.trim() } : {})}>{busy ? <><CircleNotch className="spin" />Đang xử lý</> : revision ? <><PaperPlaneTilt />Gửi yêu cầu</> : <><Check />{approveText}</>}</button></div>
      </div>
    </div>
  );
}

function PlanFields({ item }) {
  const plan = item.plan;
  if (!plan) return <EmptyHint icon={ClipboardText} title="Sinh viên chưa tạo kế hoạch" text="Nội dung sẽ xuất hiện tại đây sau khi sinh viên lưu bản nháp đầu tiên." />;
  return <div className="internship-plan-readonly">
    <div className="wide"><small>Tên kế hoạch</small><strong>{plan.title || "—"}</strong></div>
    <div><small>Bộ phận</small><strong>{plan.department || "—"}</strong></div>
    <div><small>Người hướng dẫn</small><strong>{plan.companySupervisorName || "—"}</strong><span>{plan.companySupervisorEmail || ""}</span></div>
    <div><small>Thời gian</small><strong>{formatDate(plan.startDate)} – {formatDate(plan.endDate)}</strong></div>
    <div className="wide"><small>Mục tiêu</small><p>{plan.objectives || "—"}</p></div>
    <div className="wide"><small>Công việc dự kiến</small><p>{plan.expectedTasks || "—"}</p></div>
    <div className="wide"><small>Kỹ năng dự kiến</small><p>{plan.expectedSkills || "—"}</p></div>
  </div>;
}

function PlanHistory({ history = [] }) {
  return <Panel title="Lịch sử phê duyệt" action={<Status tone="neutral">{history.length} cập nhật</Status>} className="internship-history-panel">
    {history.length === 0 ? <EmptyHint icon={ClockCounterClockwise} title="Chưa có lịch sử duyệt" text="Lịch sử bắt đầu khi sinh viên nộp kế hoạch lần đầu." /> : <ol className="internship-history">{[...history].reverse().map((entry) => <li key={entry.id}><span><CheckCircle weight="fill" /></span><div><strong>{actionCopy[entry.action] || entry.action}</strong><p>{entry.actorName} · {formatDate(entry.createdAt, true)}</p>{entry.note && <blockquote>{entry.note}</blockquote>}</div></li>)}</ol>}
  </Panel>;
}

export function InternshipPlanWorkspace({ role, targetPlacementId }) {
  const { authorizedRequest } = useAuth();
  const [items, setItems] = useState([]);
  const [selectedId, setSelectedId] = useState(targetPlacementId || "");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [reviewMode, setReviewMode] = useState("");
  const [risk, setRisk] = useState(null);
  const [similarity, setSimilarity] = useState(null);

  const endpoint = roleEndpoints[role];
  const selected = items.find((item) => item.placement.id === selectedId) || items[0] || null;
  const filteredItems = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("vi-VN");
    if (!normalized) return items;
    return items.filter((item) => [item.placement.student.fullName, item.placement.student.studentCode, item.placement.job.title, item.placement.job.company.name]
      .some((value) => value?.toLocaleLowerCase("vi-VN").includes(normalized)));
  }, [items, query]);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await authorizedRequest(endpoint);
      setItems(response.data);
      setSelectedId((current) => response.data.some((item) => item.placement.id === current) ? current : response.data[0]?.placement.id || "");
    } catch (requestError) {
      setError(getError(requestError));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, [endpoint]);
  // UIT only: early-warning scores from the risk model; the page works the same without them.
  useEffect(() => {
    if (role !== "admin") return;
    authorizedRequest("/uit/internship-supervision/risk").then((response) => setRisk(response.data)).catch(() => setRisk(null));
    authorizedRequest("/uit/internship-supervision/log-similarity").then((response) => setSimilarity(response.data)).catch(() => setSimilarity(null));
  }, [role]);
  const riskOf = (placementId) => risk?.items?.find((item) => item.placementId === placementId);
  useEffect(() => { if (targetPlacementId) setSelectedId(targetPlacementId); }, [targetPlacementId]);
  useEffect(() => { setError(""); }, [selected?.placement.id, selected?.plan?.version]);

  const replaceItem = (next) => {
    setItems((current) => current.map((item) => item.placement.id === next.placement.id ? next : item));
    setSelectedId(next.placement.id);
  };

  const review = async (payload) => {
    if (!selected?.plan || busy) return;
    const revision = reviewMode === "revision";
    const action = revision ? "request-revision" : role === "admin" ? "approve" : "confirm";
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await authorizedRequest(`${endpoint}/${selected.placement.id}/plan/${action}`, {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ expectedVersion: selected.plan.version, ...payload }),
      });
      replaceItem(response.data);
      setReviewMode("");
      setMessage(revision ? "Đã gửi yêu cầu chỉnh sửa cho sinh viên." : role === "admin" ? "Đã phê duyệt kế hoạch thực tập." : "Đã xác nhận và chuyển kế hoạch đến UIT.");
    } catch (requestError) {
      setError(getError(requestError));
    } finally {
      setBusy(false);
    }
  };

  const waitingCount = items.filter((item) => role === "company" ? statusOf(item) === "PENDING_COMPANY_REVIEW" : statusOf(item) === "PENDING_UIT_REVIEW").length;
  const approvedCount = items.filter((item) => statusOf(item) === "APPROVED").length;
  const draftCount = items.filter((item) => ["NOT_CREATED", "DRAFT"].includes(statusOf(item))).length;

  if (loading) return <div className="portal-loading" role="status"><CircleNotch className="spin" />Đang tải kế hoạch thực tập...</div>;
  if (error && !items.length) return <Panel title="Kế hoạch thực tập"><div className="portal-error" role="alert"><Warning />{error}<button type="button" className="secondary-button small" onClick={() => void load()}>Thử lại</button></div></Panel>;

  return <>
    {message && <div className="toast" role="status"><CheckCircle weight="fill" />{message}</div>}
    <div className="metric-grid three internship-metrics"><MetricCard label="Tổng kỳ thực tập" value={items.length} helper="Placement thuộc phạm vi tài khoản" Icon={ClipboardText} /><MetricCard label="Đang chờ bạn duyệt" value={waitingCount} helper="Ưu tiên xử lý trong hàng chờ" Icon={CalendarBlank} tone="amber" /><MetricCard label="Đã phê duyệt" value={approvedCount} helper={draftCount ? `${draftCount} kế hoạch chưa nộp` : "Không còn bản nháp tồn"} Icon={SealCheck} tone="green" /></div>
    {error && <p className="review-error internship-page-error" role="alert"><Warning />{error}</p>}
    {!items.length ? <Panel title="Kế hoạch thực tập"><EmptyHint icon={ClipboardText} title="Chưa có kỳ thực tập" text="Kế hoạch được mở sau khi UIT xác nhận sinh viên đã nhận việc." /></Panel> : <div className="internship-workspace">
      <Panel title="Danh sách theo dõi" action={<Status tone="info">{filteredItems.length} hồ sơ</Status>} className="internship-list-panel">
        <label className="internship-search"><MagnifyingGlass /><input aria-label="Tìm kỳ thực tập" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm sinh viên, vị trí, doanh nghiệp..." /></label>
        <div className="internship-list">{filteredItems.map((item) => { const status = statusCopy[statusOf(item)]; return <button type="button" key={item.placement.id} className={selected?.placement.id === item.placement.id ? "selected" : ""} onClick={() => setSelectedId(item.placement.id)}><span className="candidate-initials">{userInitials(item.placement.student.fullName)}</span><span><strong>{item.placement.student.fullName}</strong><small>{item.placement.student.studentCode} · {item.placement.job.title}</small></span><span className="internship-list-status"><Status tone={status[1]}>{status[0]}</Status>{role === "admin" && <RiskBadge assessment={riskOf(item.placement.id)} />}</span><ArrowRight /></button>; })}</div>
      </Panel>
      {selected && <div className="internship-detail-column">{role === "admin" && <RiskCard assessment={riskOf(selected.placement.id)} model={risk?.model} />}{role === "admin" && <LogSimilarityCard result={similarity} placementId={selected.placement.id} />}<Panel title="Nội dung kế hoạch" action={<Status tone={statusCopy[statusOf(selected)][1]}>{statusCopy[statusOf(selected)][0]}</Status>} className="internship-detail-panel">
        <div className="internship-heading"><span className="large-avatar small">{userInitials(selected.placement.student.fullName)}</span><div><h2>{selected.placement.student.fullName}</h2><p>{selected.placement.student.studentCode} · {selected.placement.job.title}</p><small>{selected.placement.job.company.name}</small></div>{selected.plan && <span className="version-label">Phiên bản {selected.plan.version} · Lần nộp {selected.plan.currentSubmissionNo}</span>}</div>
        {selected.plan?.latestNote && ["COMPANY_REVISION_REQUIRED", "UIT_REVISION_REQUIRED"].includes(selected.plan.status) && <div className="internship-revision-note"><Warning /><div><strong>Nội dung cần chỉnh sửa</strong><p>{selected.plan.latestNote}</p></div></div>}
        <PlanFields item={selected} />
        {error && <p className="form-error" role="alert"><Warning />{error}</p>}
        <div className="review-actions internship-actions"><button type="button" className="secondary-button" disabled={busy} onClick={() => void load()}><ClockCounterClockwise />Làm mới</button>{selected.availableActions.includes("REQUEST_REVISION") && <button type="button" className="secondary-button danger-text" disabled={busy} onClick={() => { setError(""); setReviewMode("revision"); }}><PencilSimple />Yêu cầu sửa</button>}{(selected.availableActions.includes("CONFIRM") || selected.availableActions.includes("APPROVE")) && <button type="button" className="primary-button" disabled={busy} onClick={() => { setError(""); setReviewMode("approve"); }}><SealCheck />{role === "admin" ? "Phê duyệt" : "Xác nhận"}</button>}</div>
      </Panel><WeeklyLogPanel key={selected.placement.id} role={role} placementId={selected.placement.id} /><PlanHistory history={selected.plan?.history} /></div>}
    </div>}
    {reviewMode && <ReviewModal mode={reviewMode} role={role} busy={busy} error={error} onClose={() => { if (!busy) { setReviewMode(""); setError(""); } }} onSubmit={(payload) => void review(payload)} />}
  </>;
}
