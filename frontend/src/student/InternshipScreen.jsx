import { useEffect, useState } from "react";
import { CheckCircle, CircleNotch, Warning } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { companyInitials } from "../shared/company-initials.js";
import { InternshipPlan } from "./InternshipPlan.jsx";
import { Tag } from "./InternshipParts.jsx";
import { WeeklyLogs } from "./WeeklyLogs.jsx";
import { initialTab, tabTags } from "./internship-view.js";
import { formatDate } from "./labels.js";
import "./jobs.css";
import "./applications.css";
import "./internship.css";

const placementLabels = { HIRED: "Chưa bắt đầu", STARTED: "Đang thực tập", COMPLETED: "Đã hoàn thành" };
const Loading = () => <div className="jobs-card portal-loading" role="status"><CircleNotch className="spin" size={22} />Đang tải quá trình thực tập...</div>;
const LoadError = ({ text, onRetry }) => <div className="portal-error" role="alert"><Warning size={21} /><span>{text}</span><button type="button" className="secondary-button" onClick={onRetry}>Thử lại</button></div>;

/** One internship: its logs load here, so the tabs can say what is overdue before they are opened. */
function Placement({ item, onItem, onMessage, onReload, notification }) {
  const { authorizedRequest } = useAuth();
  const endpoint = `/student/internships/${item.placement.id}/weekly-logs`;
  const [logs, setLogs] = useState(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [tab, setTab] = useState("");

  useEffect(() => {
    let active = true;
    setLogs(null);
    setError("");
    authorizedRequest(endpoint)
      .then(({ data }) => { if (active) setLogs(data); })
      .catch((requestError) => { if (active) setError(requestError.message); });
    return () => { active = false; };
  }, [authorizedRequest, endpoint, reload]);

  if (error) return <LoadError text={error} onRetry={() => setReload((value) => value + 1)} />;
  if (!logs) return <Loading />;

  const tags = tabTags(item, logs.summary);
  // Fixed once shown: submitting the plan must not move the student to the other tab.
  const current = tab || initialTab(tags, notification?.resourceType);
  if (!tab) setTab(current);
  const tabs = [["logs", "Nhật ký tuần"], ["plan", "Kế hoạch"]];
  const onKeyDown = (event) => {
    if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    const next = current === "logs" ? "plan" : "logs";
    setTab(next);
    document.getElementById(`internship-tab-${next}`)?.focus();
  };

  return <>
    <div className="internship-tabs" role="tablist" aria-label="Nhật ký và kế hoạch" onKeyDown={onKeyDown}>{tabs.map(([key, label]) => <button type="button" role="tab" key={key} id={`internship-tab-${key}`} aria-controls={`internship-panel-${key}`} aria-selected={current === key} tabIndex={current === key ? 0 : -1} onClick={() => setTab(key)}>{label}{tags[key] && <Tag tag={tags[key]} />}</button>)}</div>
    {/* Both stay mounted, so unsaved text survives a look at the other tab. */}
    <div role="tabpanel" id="internship-panel-logs" aria-labelledby="internship-tab-logs" hidden={current !== "logs"}>
      <WeeklyLogs placement={item.placement} endpoint={endpoint} data={logs} targetLogId={notification?.resourceType === "INTERNSHIP_WEEKLY_LOG" ? notification.resourceId : null}
        onView={(view, text) => { setLogs(view); onMessage(text); }} onReload={() => setReload((value) => value + 1)} />
    </div>
    <div role="tabpanel" id="internship-panel-plan" aria-labelledby="internship-tab-plan" hidden={current !== "plan"}>
      <InternshipPlan item={item} onItem={onItem} onReload={onReload} />
    </div>
  </>;
}

export function InternshipScreen({ notification, navigate }) {
  const { authorizedRequest } = useAuth();
  const targetId = notification?.payload?.placementId;
  const [items, setItems] = useState(null);
  const [selectedId, setSelectedId] = useState(targetId);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    setError("");
    authorizedRequest("/student/internships")
      .then(({ data }) => { if (active) setItems(data); })
      .catch((requestError) => { if (active) setError(requestError.message); });
    return () => { active = false; };
  }, [authorizedRequest, reload]);
  useEffect(() => { if (targetId) setSelectedId(targetId); }, [targetId]);
  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => setMessage(""), 6000);
    return () => clearTimeout(timer);
  }, [message]);

  const retry = () => setReload((value) => value + 1);
  if (error) return <LoadError text={error} onRetry={retry} />;
  if (!items) return <Loading />;
  if (!items.length) return <div className="jobs-screen"><div className="jobs-card empty-state"><strong>Bạn chưa có kỳ thực tập</strong><span>Nhật ký và kế hoạch mở ra khi UIT xác nhận bạn đã nhận việc.</span><button type="button" className="primary-button" onClick={() => navigate("applications")}>Xem đơn ứng tuyển</button></div></div>;

  const item = items.find(({ placement }) => placement.id === selectedId) || items[0];
  const { placement, plan } = item;
  const start = placement.actualStartDate || plan?.startDate || placement.expectedStartDate;
  const facts = [
    ["Thời gian", plan?.endDate ? `${formatDate(start)} – ${formatDate(plan.endDate)}` : start ? `Từ ${formatDate(start)}` : "Chưa có"],
    ["Người hướng dẫn", plan?.companySupervisorName || "Chưa có"],
    ["Trạng thái", placementLabels[placement.status] || placement.status],
  ];
  const applyItem = (next, text) => {
    setItems((current) => current.map((entry) => entry.placement.id === next.placement.id ? next : entry));
    setMessage(text);
  };

  return <div className="jobs-screen internships">
    {message && <div className="toast" role="status"><CheckCircle weight="fill" />{message}</div>}
    {items.length > 1 && <label className="internship-switcher"><span>Kỳ thực tập</span><select value={placement.id} onChange={(event) => setSelectedId(event.target.value)}>{items.map((entry) => <option key={entry.placement.id} value={entry.placement.id}>{entry.placement.job.title}, {entry.placement.job.company.name}</option>)}</select></label>}
    <section className="jobs-card internship-summary" aria-label="Thông tin kỳ thực tập">
      <div className="job-detail__head"><span className="job-mark" aria-hidden="true">{companyInitials(placement.job.company.name)}</span><div><h2>{placement.job.title}</h2><p>{placement.job.company.name}</p></div></div>
      <dl>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    </section>
    <Placement key={`${placement.id}-${notification?.id || ""}`} item={item} onItem={applyItem} onMessage={setMessage} onReload={retry} notification={targetId === placement.id ? notification : null} />
  </div>;
}
