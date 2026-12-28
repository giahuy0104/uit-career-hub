import { useEffect, useRef, useState } from "react";
import { ArrowLeft, CaretDown, Check, CheckCircle, CircleNotch, MagnifyingGlass, Warning } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { AiWeeklyLogSummary } from "../internships/AiAssistant.jsx";
import { userInitials } from "../shared/WorkspaceShell.jsx";
import { Facts, History, Tag } from "../student/InternshipParts.jsx";
import { formatDate, formatPeriod } from "../student/labels.js";
import { resolveVisibleSelection } from "../student/list-state.js";
import { awaitingLogs, companyLogTag, companyPlanSteps, companyPlanTag, filterInternships, firstTab, groupInternships, internshipTags, placementLabels } from "./company-internship-view.js";
import { InternshipReviewDialog } from "./InternshipReviewDialog.jsx";
import "../student/jobs.css";
import "../student/applications.css";
import "../student/internship.css";
import "./candidates.css";
import "./job-posts.css";
import "./company-internships.css";

const planHistory = {
  SUBMIT: "Sinh viên đã nộp kế hoạch",
  COMPANY_CONFIRM: "Doanh nghiệp đã xác nhận",
  COMPANY_REQUEST_REVISION: "Doanh nghiệp yêu cầu chỉnh sửa",
  UIT_APPROVE: "UIT đã phê duyệt",
  UIT_REQUEST_REVISION: "UIT yêu cầu chỉnh sửa",
  CANCEL: "Kế hoạch đã hủy",
};
const logHistory = {
  SUBMIT: "Sinh viên đã nộp nhật ký",
  COMPANY_CONFIRM: "Doanh nghiệp đã xác nhận",
  COMPANY_REQUEST_REVISION: "Doanh nghiệp yêu cầu chỉnh sửa",
  CANCEL: "Nhật ký đã hủy",
};

function Loading({ children }) {
  return <div className="jobs-card portal-loading" role="status"><CircleNotch className="spin" size={22} />{children}</div>;
}

function LoadError({ children, onRetry }) {
  return <div className="portal-error" role="alert"><Warning size={21} /><span>{children}</span><button type="button" className="secondary-button" onClick={onRetry}>Thử lại</button></div>;
}

function ReviewButtons({ actions, label, onReview }) {
  if (!actions.includes("CONFIRM")) return null;
  return <div className="internship-review">
    <button type="button" className="primary-button" onClick={() => onReview(false)}>{label}</button>
    <button type="button" className="secondary-button" onClick={() => onReview(true)}>Yêu cầu sửa</button>
  </div>;
}

function RevisionNote({ title, note }) {
  return <section className="application-callout"><h3><Warning size={20} />{title}</h3>{note && <p>{note}</p>}</section>;
}

function PlanTab({ item, onReview }) {
  const { plan } = item;
  if (!plan) return <div className="empty-state"><strong>Sinh viên chưa nộp kế hoạch</strong><span>Bạn sẽ nhận thông báo khi có kế hoạch cần xác nhận.</span></div>;
  return <>
    {plan.status !== "CANCELLED" && <ol className="application-steps" aria-label="Các bước duyệt kế hoạch">{companyPlanSteps(plan).map(({ label, state, at, note }, index) => <li key={label} className={state} aria-current={state === "current" || state === "action" ? "step" : undefined}>
      <span aria-hidden="true">{state === "done" ? <Check size={14} weight="bold" /> : index + 1}</span>
      <div><strong>{label}</strong>{(at || note) && <small>{at ? formatDate(at) : note}</small>}</div>
    </li>)}</ol>}
    {item.availableActions.includes("CONFIRM") && <section className="post-next">
      <div><h3>Kế hoạch đang chờ bạn</h3><p>Xác nhận xong, kế hoạch được chuyển đến UIT.</p></div>
      <ReviewButtons actions={item.availableActions} label="Xác nhận kế hoạch" onReview={onReview} />
    </section>}
    {plan.status === "COMPANY_REVISION_REQUIRED" && <RevisionNote title="Bạn đã yêu cầu sửa kế hoạch" note={plan.latestNote} />}
    {plan.status === "UIT_REVISION_REQUIRED" && <RevisionNote title="UIT yêu cầu sinh viên sửa kế hoạch" note={plan.latestNote} />}
    <Facts items={[
      ["Tên kế hoạch", plan.title],
      ["Bộ phận", plan.department],
      ["Email người hướng dẫn", plan.companySupervisorEmail],
      ["Mục tiêu", plan.objectives],
      ["Công việc dự kiến", plan.expectedTasks],
      ["Kỹ năng muốn phát triển", plan.expectedSkills],
    ]} />
    <History title="Lịch sử duyệt" history={plan.history} labels={planHistory} />
  </>;
}

function Week({ log, open, onToggle, onReview }) {
  const contentId = `week-${log.id}`;
  return <li id={`${contentId}-row`}>
    <h4><button type="button" aria-expanded={open} aria-controls={contentId} onClick={onToggle}>
      <span className="job-row__main"><strong>Tuần {log.weekNumber}</strong><small>{formatPeriod(log.periodStart, log.periodEnd)}</small></span>
      <Tag tag={companyLogTag(log)} />
      <CaretDown size={18} />
    </button></h4>
    {open && <div className="internship-week" id={contentId}>
      {log.status === "COMPANY_REVISION_REQUIRED" && <RevisionNote title="Nội dung cần chỉnh sửa" note={log.latestNote} />}
      <dl>
        <div><dt>Công việc đã làm</dt><dd>{log.workSummary || "Chưa có"}</dd></div>
        <div><dt>Kết quả đạt được</dt><dd>{log.outcomes || "Chưa có"}</dd></div>
        <div><dt>Khó khăn và cách xử lý</dt><dd>{log.difficulties || "Không có"}</dd></div>
        <div><dt>Kế hoạch tuần sau</dt><dd>{log.nextPlan || "Chưa có"}</dd></div>
      </dl>
      <p>{log.submittedAt ? `Nộp ngày ${formatDate(log.submittedAt)}, lần ${log.currentSubmissionNo}` : `Sinh viên chưa nộp, hạn nộp ${formatDate(log.dueDate)}`}</p>
      <ReviewButtons actions={log.availableActions} label="Xác nhận nhật ký" onReview={onReview} />
      {log.history?.length > 1 && <History title="Lịch sử xử lý" history={log.history} labels={logHistory} />}
    </div>}
  </li>;
}

function LogsTab({ placement, data, targetLogId, onReview }) {
  const logs = data.logs.slice().sort((left, right) => right.weekNumber - left.weekNumber);
  // Open the notified week, else the one that has waited longest, else the latest.
  const [openId, setOpenId] = useState(() => (logs.find((log) => log.id === targetLogId) || logs.findLast((log) => log.availableActions.includes("CONFIRM")) || logs[0])?.id);
  const list = useRef(null);
  // What the AI summary was made from: each submitted week's status and submission number.
  const logsKey = logs.filter((log) => log.currentSubmissionNo > 0).map((log) => `${log.id}:${log.status}:${log.currentSubmissionNo}`).join("|");
  const showWeek = (weekNumber) => {
    const log = logs.find((item) => item.weekNumber === weekNumber);
    if (!log) return;
    setOpenId(log.id);
    requestAnimationFrame(() => list.current?.querySelector(`[id="week-${log.id}-row"]`)?.scrollIntoView({ block: "start" }));
  };

  if (!logs.length) return <div className="empty-state"><strong>Chưa có nhật ký tuần</strong><span>{placement.status === "COMPLETED" ? "Kỳ thực tập đã kết thúc mà không có nhật ký nào." : "Sinh viên viết nhật ký hằng tuần khi kỳ thực tập bắt đầu."}</span></div>;
  return <>
    <AiWeeklyLogSummary role="company" placementId={placement.id} logsKey={logsKey} onSelectWeek={showWeek} />
    <section className="internship-weeks-list" aria-label="Các tuần">
      <header><h3>Các tuần</h3><span>{data.summary.confirmed} trên {data.summary.total} tuần đã xác nhận</span></header>
      <ul ref={list}>{logs.map((log) => <Week key={log.id} log={log} open={log.id === openId} onToggle={() => setOpenId(log.id === openId ? null : log.id)} onReview={(revision) => onReview(log, revision)} />)}</ul>
    </section>
  </>;
}

function InternshipDetail({ item, notification, onItem, onReload, onMessage }) {
  const { authorizedRequest } = useAuth();
  const { placement, plan } = item;
  const [tab, setTab] = useState(() => firstTab(item, notification?.resourceType));
  const [logs, setLogs] = useState(null);
  const [error, setError] = useState("");
  const [reloadVersion, setReloadVersion] = useState(0);
  const [review, setReview] = useState(null); // { log, revision }; no log means the plan
  const tabs = useRef(null);

  useEffect(() => {
    let active = true;
    authorizedRequest(`/company/internships/${placement.id}/weekly-logs`)
      .then(({ data }) => { if (active) { setLogs(data); setError(""); } })
      .catch((requestError) => { if (active) setError(requestError.message); });
    return () => { active = false; };
  }, [authorizedRequest, placement.id, reloadVersion]);

  const awaiting = logs ? logs.summary.awaitingCompany : awaitingLogs(item);
  const finish = (data, text) => {
    if (review.log) {
      setLogs(data);
      onItem({ ...item, logsAwaitingCompany: data.summary.awaitingCompany });
    } else onItem(data);
    setReview(null);
    onMessage(text);
  };
  const reload = () => {
    setReview(null);
    setReloadVersion((value) => value + 1);
    onReload();
  };
  const moveTab = (event) => {
    if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    const next = tab === "logs" ? "plan" : "logs";
    setTab(next);
    tabs.current.querySelector(`[data-tab="${next}"]`).focus();
  };
  const start = plan?.startDate || placement.actualStartDate || placement.expectedStartDate;
  const items = [
    ["logs", "Nhật ký tuần", awaiting > 0 && [`${awaiting} chờ xác nhận`, "action"]],
    ["plan", "Kế hoạch", plan?.status !== "APPROVED" && companyPlanTag(item)],
  ];

  return <>
    <div className="job-detail__head application-head"><span className="candidate-mark" aria-hidden="true">{userInitials(placement.student.fullName)}</span><div><h2>{placement.student.fullName}</h2><p>{placement.student.studentCode}, {placement.job.title}</p></div></div>
    <dl className="internship-overview">
      <div><dt>Thời gian</dt><dd>{start ? `${formatDate(start)}${plan?.endDate ? ` – ${formatDate(plan.endDate)}` : ""}` : "Chưa có"}</dd></div>
      <div><dt>Người hướng dẫn</dt><dd>{plan?.companySupervisorName || "Chưa có"}</dd></div>
      <div><dt>Trạng thái</dt><dd>{placementLabels[placement.status] || placement.status}</dd></div>
    </dl>
    <div className="internship-tabs" role="tablist" aria-label="Phần thực tập" ref={tabs} onKeyDown={moveTab}>{items.map(([key, label, tag]) => <button key={key} type="button" role="tab" data-tab={key} id={`internship-tab-${key}`} aria-controls="internship-panel" aria-selected={tab === key} tabIndex={tab === key ? 0 : -1} onClick={() => setTab(key)}>{label}{tag && <Tag tag={tag} />}</button>)}</div>
    <div className="internship-panel" role="tabpanel" id="internship-panel" aria-labelledby={`internship-tab-${tab}`}>
      {tab === "plan" ? <PlanTab item={item} onReview={(revision) => setReview({ revision })} />
        : error ? <LoadError onRetry={() => setReloadVersion((value) => value + 1)}>{error}</LoadError>
          : !logs ? <Loading>Đang tải nhật ký...</Loading>
            : <LogsTab placement={placement} data={logs} targetLogId={notification?.resourceType === "INTERNSHIP_WEEKLY_LOG" ? notification.resourceId : null} onReview={(log, revision) => setReview({ log, revision })} />}
    </div>
    {review && <InternshipReviewDialog item={item} {...review} onClose={() => setReview(null)} onDone={finish} onReload={reload} />}
  </>;
}

export function CompanyInternshipsScreen({ navigate, notification = null }) {
  const { authorizedRequest } = useAuth();
  const targetId = notification?.payload?.placementId || null;
  const [items, setItems] = useState(null);
  const [selectedId, setSelectedId] = useState(targetId);
  const [detailOpen, setDetailOpen] = useState(false); // only matters on narrow screens
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [reloadVersion, setReloadVersion] = useState(0);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    authorizedRequest("/company/internships").then(({ data }) => {
      if (!active) return;
      setItems(data);
      setError("");
    }).catch((requestError) => { if (active) setError(requestError.message); });
    return () => { active = false; };
  }, [authorizedRequest, reloadVersion]);

  const targetFound = Boolean(items?.some((item) => item.placement.id === targetId));
  useEffect(() => {
    if (!targetFound) return;
    setSelectedId(targetId);
    setQuery("");
    setDetailOpen(true);
  }, [targetFound, targetId, notification?.id]);

  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => setMessage(""), 6000);
    return () => clearTimeout(timer);
  }, [message]);

  const reload = () => { setError(""); setReloadVersion((value) => value + 1); };
  if (error) return <LoadError onRetry={reload}>{error}</LoadError>;
  if (!items) return <Loading>Đang tải sinh viên thực tập...</Loading>;
  if (!items.length) return <div className="jobs-card empty-state"><strong>Chưa có sinh viên thực tập</strong><span>Sinh viên hiện ở đây sau khi nhận offer và được UIT xác nhận.</span><button type="button" className="secondary-button" onClick={() => navigate("company-candidates")}>Xem ứng viên</button></div>;

  const groups = groupInternships(filterInternships(items, query));
  const visible = groups.flatMap((group) => group.items.map((item) => ({ id: item.placement.id, item })));
  const selected = resolveVisibleSelection(visible, selectedId)?.item;
  const target = selected && selected.placement.id === targetId ? notification : null;
  const select = (id) => { setSelectedId(id); setDetailOpen(true); };

  return <div className="jobs-screen applications internships company-internships">
    {message && <div className="toast" role="status"><CheckCircle weight="fill" />{message}</div>}
    <div className="jobs-search" role="search"><label><MagnifyingGlass size={20} /><input type="search" aria-label="Tìm sinh viên" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm tên, MSSV hoặc vị trí" /></label></div>
    {!selected ? <div className="jobs-card empty-state"><strong>Không tìm thấy sinh viên</strong><span>Thử tên, MSSV hoặc vị trí khác.</span><button type="button" className="secondary-button" onClick={() => setQuery("")}>Xóa từ khóa</button></div>
      : <div className="jobs-columns">
        <div className="jobs-column">{groups.map((group) => <section className="jobs-card" key={group.key} aria-label={group.label}>
          <header><h2>{group.label}</h2><span>{group.items.length} sinh viên</span></header>
          <ul>{group.items.map((item) => { const { id, student, job } = item.placement; const active = id === selected.placement.id; return <li key={id}><button type="button" className={`job-row application-row ${active ? "selected" : ""}`} aria-pressed={active} onClick={() => select(id)}>
            <span className="candidate-mark" aria-hidden="true">{userInitials(student.fullName)}</span>
            <span className="job-row__main"><strong>{student.fullName}</strong><small>{job.title}</small><span className="application-row__meta">{internshipTags(item).map((tag) => <Tag key={tag[0]} tag={tag} />)}</span></span>
          </button></li>; })}</ul>
        </section>)}</div>
        <aside className={`job-detail application-detail ${detailOpen ? "open" : ""}`} aria-label="Chi tiết thực tập" key={`${selected.placement.id}:${target?.id || ""}`}>
          <button type="button" className="job-detail__close" onClick={() => setDetailOpen(false)}><ArrowLeft size={20} />Sinh viên thực tập</button>
          <InternshipDetail item={selected} notification={target} onReload={reload} onMessage={setMessage}
            onItem={(next) => { setSelectedId(next.placement.id); setItems((current) => current.map((item) => item.placement.id === next.placement.id ? next : item)); }} />
        </aside>
      </div>}
  </div>;
}
