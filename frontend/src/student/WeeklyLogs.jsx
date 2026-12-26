import { useRef, useState } from "react";
import { ArrowLeft, CircleNotch, Plus, Warning } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { AiLogFeedback } from "../internships/AiLogFeedback.jsx";
import { Facts, Field, focusField, History, SaveError, Tag } from "./InternshipParts.jsx";
import { daysOverdue, logTag, missingFields, requiredLogFields } from "./internship-view.js";
import { formatDate } from "./labels.js";

const historyLabels = {
  SUBMIT: "Bạn đã nộp nhật ký",
  COMPANY_CONFIRM: "Doanh nghiệp đã xác nhận",
  COMPANY_REQUEST_REVISION: "Doanh nghiệp yêu cầu chỉnh sửa",
  CANCEL: "Nhật ký đã hủy",
};
const fields = [
  { name: "workSummary", label: "Công việc đã làm", hint: "Các việc chính và sản phẩm trong tuần.", maxLength: 6000 },
  { name: "outcomes", label: "Kết quả đạt được", hint: "Nêu cụ thể, có số liệu thì càng tốt.", maxLength: 4000 },
  { name: "difficulties", label: "Khó khăn và cách xử lý", hint: "Vấn đề bạn gặp và cách bạn giải quyết.", maxLength: 4000, optional: true },
  { name: "nextPlan", label: "Kế hoạch tuần sau", hint: "Những việc bạn định làm ở tuần tiếp theo.", maxLength: 4000 },
];
/** "01/12 – 07/12/2026", or both years when the week crosses one. */
function formatPeriod(start, end) {
  const from = formatDate(start);
  return `${start.slice(0, 4) === end.slice(0, 4) ? from.slice(0, 5) : from} – ${formatDate(end)}`;
}
const toForm = (log) => Object.fromEntries(fields.map(({ name }) => [name, log[name] || ""]));

function WeekDetail({ log, endpoint, draft, onDraft, onView, onReload }) {
  const { authorizedRequest } = useAuth();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState(null);
  const [missing, setMissing] = useState([]);
  const root = useRef(null);
  const form = draft || toForm(log);
  const editable = log.availableActions.includes("SAVE");

  const change = (name, value) => {
    onDraft({ ...form, [name]: value });
    setMissing((current) => current.filter((field) => field !== name));
  };
  const save = async () => (await authorizedRequest(`${endpoint}/${log.id}`, {
    method: "PUT",
    body: JSON.stringify({ ...form, expectedVersion: log.version, weekNumber: log.weekNumber }),
  })).data;
  const run = async (name, action) => {
    setBusy(name);
    setError(null);
    try {
      await action();
    } catch (requestError) {
      setError(requestError);
    } finally {
      setBusy("");
    }
  };
  const saveDraft = () => run("save", async () => onView(await save(), `Đã lưu nhật ký tuần ${log.weekNumber}.`));
  const submit = () => {
    const empty = missingFields(form, requiredLogFields);
    setMissing(empty);
    if (empty.length) return focusField(root.current, empty[0]);
    return run("submit", async () => {
      let { version } = log;
      if (draft) {
        const saved = await save();
        onView(saved, "");
        version = saved.logs.find((item) => item.id === log.id).version;
      }
      const { data } = await authorizedRequest(`${endpoint}/${log.id}/submit`, {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ expectedVersion: version }),
      });
      onView(data, `Đã nộp nhật ký tuần ${log.weekNumber}. Doanh nghiệp sẽ xem và xác nhận.`);
    });
  };

  return <div className="internship-body" ref={root}>
    <div className="internship-head">
      <div><h2>Nhật ký tuần {log.weekNumber}</h2><p>{formatPeriod(log.periodStart, log.periodEnd)}, hạn nộp {formatDate(log.dueDate)}</p></div>
      <Tag tag={logTag(log)} />
    </div>
    {log.status === "COMPANY_REVISION_REQUIRED" && <section className="application-callout"><h3><Warning size={20} />Doanh nghiệp cần bạn sửa nhật ký</h3>{log.latestNote && <p>{log.latestNote}</p>}</section>}
    {log.overdue && editable && <section className="application-callout"><h3><Warning size={20} />Tuần này đã quá hạn {daysOverdue(log.dueDate)} ngày</h3><p>Bạn vẫn nộp được. Doanh nghiệp sẽ xác nhận sau khi bạn nộp.</p></section>}
    {editable ? <>
      <div className="internship-form">{fields.map((field) => <Field key={field.name} {...field} rows={3} form={form} onChange={change} readOnly={Boolean(busy)} invalid={missing.includes(field.name)} />)}</div>
      <AiLogFeedback placementId={log.placementId} weekNumber={log.weekNumber} form={form} />
      <SaveError error={error} onReload={onReload} />
      <div className="internship-actions-bar">
        <span>Khi nộp, nội dung đang viết được lưu luôn.</span>
        <button type="button" className="secondary-button" disabled={Boolean(busy)} onClick={() => void saveDraft()}>{busy === "save" && <CircleNotch className="spin" />}Lưu nháp</button>
        <button type="button" className="primary-button" disabled={Boolean(busy)} onClick={() => void submit()}>{busy === "submit" && <CircleNotch className="spin" />}Nộp nhật ký</button>
      </div>
    </> : <Facts items={fields.map(({ name, label }) => [label, log[name]])} />}
    <History title="Lịch sử xử lý" history={log.history} labels={historyLabels} />
  </div>;
}

export function WeeklyLogs({ placement, endpoint, data, targetLogId, onView, onReload }) {
  const { authorizedRequest } = useAuth();
  const { logs: unordered, summary } = data;
  const logs = unordered.slice().sort((left, right) => right.weekNumber - left.weekNumber);
  const target = logs.find((log) => log.id === targetLogId);
  // Open on what needs work: the oldest week still to submit, else the latest one.
  const [selectedId, setSelectedId] = useState((target || logs.findLast((log) => log.availableActions.includes("SUBMIT")) || logs[0])?.id);
  const [detailOpen, setDetailOpen] = useState(Boolean(target)); // only matters on narrow screens
  const [drafts, setDrafts] = useState({}); // unsaved text by week, kept while moving between weeks
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState(null);
  const selected = logs.find((log) => log.id === selectedId) || logs[0];

  const setDraft = (id, draft) => setDrafts((current) => ({ ...current, [id]: draft }));
  const create = async () => {
    const weekNumber = summary.nextWeekNumber;
    setCreating(true);
    setError(null);
    try {
      const response = await authorizedRequest(endpoint, { method: "POST", body: JSON.stringify({ weekNumber }) });
      onView(response.data, `Đã tạo nhật ký tuần ${weekNumber}.`);
      setSelectedId(response.data.logs.find((log) => log.weekNumber === weekNumber)?.id);
      setDetailOpen(true);
    } catch (requestError) {
      setError(requestError);
    } finally {
      setCreating(false);
    }
  };
  const createButton = (className) => summary.canCreate && <button type="button" className={className} disabled={creating} onClick={() => void create()}>{creating ? <CircleNotch className="spin" size={18} /> : <Plus size={18} />}Tạo tuần {summary.nextWeekNumber}</button>;

  if (!logs.length) return <div className="jobs-card empty-state">
    <strong>Chưa có nhật ký tuần</strong>
    <span>{summary.canCreate ? "Tạo tuần đầu tiên để ghi lại công việc của bạn." : placement.status === "COMPLETED" ? "Kỳ thực tập đã kết thúc mà không có nhật ký nào." : "Bạn viết được nhật ký khi kỳ thực tập bắt đầu."}</span>
    {createButton("primary-button")}
    <SaveError error={error} onReload={onReload} />
  </div>;

  return <div className="jobs-columns">
    <section className="jobs-card internship-weeks" aria-label="Các tuần">
      <header><div><h2>Các tuần</h2><p>{summary.confirmed} trên {summary.total} tuần đã xác nhận</p></div>{createButton("secondary-button")}</header>
      <SaveError error={error} onReload={onReload} />
      <ul>{logs.map((log) => <li key={log.id}><button type="button" className={`job-row ${log.id === selected.id ? "selected" : ""}`} aria-pressed={log.id === selected.id} onClick={() => { setSelectedId(log.id); setDetailOpen(true); }}>
        <span className="job-row__main"><strong>Tuần {log.weekNumber}</strong><small>{formatPeriod(log.periodStart, log.periodEnd)}</small></span>
        <Tag tag={logTag(log)} />
      </button></li>)}</ul>
    </section>
    <aside className={`job-detail internship-log ${detailOpen ? "open" : ""}`} aria-label={`Nhật ký tuần ${selected.weekNumber}`}>
      <button type="button" className="job-detail__close" onClick={() => setDetailOpen(false)}><ArrowLeft size={20} />Các tuần</button>
      <WeekDetail key={selected.id} log={selected} endpoint={endpoint} draft={drafts[selected.id]} onDraft={(draft) => setDraft(selected.id, draft)} onReload={onReload}
        onView={(view, text) => { setDraft(selected.id, undefined); onView(view, text); }} />
    </aside>
  </div>;
}
