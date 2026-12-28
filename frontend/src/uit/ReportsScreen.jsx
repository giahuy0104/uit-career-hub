import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle, CircleNotch, DownloadSimple, Funnel, MagnifyingGlass, X } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { FormField } from "../company/FormField.jsx";
import { Dialog, DialogActions, DialogError } from "../student/Dialog.jsx";
import { Tag } from "../student/InternshipParts.jsx";
import { formatDate, opportunityLabels } from "../student/labels.js";
import { PlacementForecast, ReportCard, ReportState, SkillGap, StalledApplications, useReport } from "./ReportInsights.jsx";
import { ReportNarrative } from "./ReportNarrative.jsx";
import { emptyFilters, filterChips, filterErrors, needsReminder, reportFacts, reportStatuses, reportStatusTag, statusBars, usedFilters } from "./report-view.js";
import "../student/jobs.css";
import "../student/applications.css";
import "../student/internship.css";
import "../company/candidates.css";
import "./form-dialog.css";
import "./reports.css";

const noOptions = { faculties: [], majors: [], cohorts: [], companies: [] };

function FilterDialog({ filters, options, onClose, onApply }) {
  const [form, setForm] = useState(filters);
  const [errors, setErrors] = useState({});
  const change = (key, value) => { setForm((current) => ({ ...current, [key]: value })); setErrors({}); };
  const submit = () => { const found = filterErrors(form); if (Object.keys(found).length) setErrors(found); else onApply(form); };
  const date = (key, label) => <FormField label={label} error={errors[key]}>{(props) => <input {...props} type="date" value={form[key]} onChange={(event) => change(key, event.target.value)} />}</FormField>;
  const select = (key, label, all, items) => <FormField label={label}>{(props) => <select {...props} value={form[key]} onChange={(event) => change(key, event.target.value)}><option value="">{all}</option>{items.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select>}</FormField>;
  const same = (items) => items.map((item) => [item, item]);
  return <Dialog title="Bộ lọc" onClose={onClose}>
    <form className="uit-form report-filters" noValidate onSubmit={(event) => { event.preventDefault(); submit(); }}>
      {date("fromDate", "Nộp từ ngày")}{date("toDate", "Đến ngày")}
      {select("faculty", "Khoa", "Tất cả khoa", same(options.faculties))}{select("major", "Ngành", "Tất cả ngành", same(options.majors))}
      {select("cohort", "Khóa", "Tất cả khóa", same(options.cohorts))}{select("companyId", "Doanh nghiệp", "Tất cả doanh nghiệp", options.companies.map(({ id, name }) => [id, name]))}
      {select("status", "Trạng thái", "Tất cả trạng thái", Object.entries(reportStatuses))}{select("opportunityType", "Loại cơ hội", "Tất cả loại cơ hội", Object.entries(opportunityLabels))}
      <button type="submit" hidden />
    </form>
    <DialogActions cancel="Xóa bộ lọc" confirm="Xem kết quả" onCancel={() => onApply(emptyFilters)} onConfirm={submit} />
  </Dialog>;
}

function fileNameFrom(response, format) {
  return response.headers.get("content-disposition")?.match(/filename="?([^";]+)"?/i)?.[1] || `uit-application-report.${format.toLowerCase()}`;
}

function download(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const anchor = Object.assign(document.createElement("a"), { href: url, download: fileName });
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

const formats = [["CSV", "CSV"], ["XLSX", "Excel"]];
function ExportButtons({ filters, disabled }) {
  const { authorizedResponse } = useAuth();
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => setMessage(""), 6000);
    return () => clearTimeout(timer);
  }, [message]);
  const run = async (format, label) => {
    setBusy(format);
    setError("");
    setMessage("");
    try {
      const response = await authorizedResponse("/uit/reports/applications/exports", { method: "POST", body: JSON.stringify({ format, ...filters }) });
      download(await response.blob(), fileNameFrom(response, format));
      const count = response.headers.get("x-report-row-count");
      setMessage(`Đã xuất ${count ? `${count} hồ sơ` : "hồ sơ"} sang ${label}.`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy("");
    }
  };
  return <>
    <div className="report-exports">{formats.map(([format, label]) => <button key={format} type="button" className="secondary-button" disabled={disabled || Boolean(busy)} onClick={() => void run(format, label)}>{busy === format ? <CircleNotch className="spin" size={18} /> : <DownloadSimple size={18} />}Xuất {label}</button>)}</div>
    <DialogError>{error}</DialogError>
    {message && <div className="toast" role="status"><CheckCircle weight="fill" />{message}</div>}
  </>;
}

const pair = (main, detail) => <div><strong>{main}</strong><small>{detail}</small></div>;

function ApplicationReport({ report, filters, onPage }) {
  return <ReportState report={report} loadingText="Đang tổng hợp báo cáo...">{({ data, summary, meta }) => <>
    <dl className="jobs-card report-facts">{reportFacts(summary).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <div className="report-columns">
      <ReportCard title="Hồ sơ theo trạng thái"><ul className="report-statuses">{statusBars(summary.statusCounts).map(({ status, label, count, share }) => <li key={status}><span>{label}</span><div><i style={{ width: `${share * 100}%` }} /></div><strong>{count}</strong></li>)}</ul></ReportCard>
      <ReportNarrative filters={filters} />
    </div>
    <section className="jobs-card" aria-label="Danh sách hồ sơ">
      <header><h2>Danh sách hồ sơ</h2><span>{meta.totalItems.toLocaleString("vi-VN")} hồ sơ</span></header>
      <ul className="report-rows">{data.map(({ applicationId, student, job, company, status, submittedAt }) => <li key={applicationId}>
        {pair(student.fullName, `${student.studentCode}, khóa ${student.cohort}`)}
        {pair(job.title, company.name)}
        {pair(student.major, student.faculty)}
        <div><Tag tag={reportStatusTag(status)} /><small>Nộp ngày {formatDate(submittedAt)}</small></div>
      </li>)}</ul>
      {meta.totalPages > 1 && <nav className="report-pages" aria-label="Trang"><button type="button" className="secondary-button" disabled={meta.page === 1} onClick={() => onPage(meta.page - 1)}>Trang trước</button><span>Trang {meta.page} / {meta.totalPages}</span><button type="button" className="secondary-button" disabled={meta.page === meta.totalPages} onClick={() => onPage(meta.page + 1)}>Trang sau</button></nav>}
    </section>
  </>}</ReportState>;
}

const tabKeys = ["applications", "skills", "forecast", "stalled"];

/** UIT reports. `actions` is the slot in the page header where the export buttons go. */
export function ReportsScreen({ actions }) {
  const [tab, setTab] = useState("applications");
  const [filters, setFilters] = useState(emptyFilters);
  const [query, setQuery] = useState("");
  const [keyword, setKeyword] = useState(""); // `query` once typing pauses
  const [page, setPage] = useState(1);
  const [filtering, setFiltering] = useState(false);
  const tabs = useRef(null);
  const search = useRef(null);

  useEffect(() => {
    if (query.trim() === keyword) return undefined;
    const timer = setTimeout(() => { setKeyword(query.trim()); setPage(1); }, 400);
    return () => clearTimeout(timer);
  }, [query, keyword]);

  const applied = usedFilters({ ...filters, query: keyword });
  const report = useReport(`/uit/reports/applications?${new URLSearchParams({ page, pageSize: 25, ...applied })}`);
  const stalled = useReport("/uit/applications/stalled");
  const [options, setOptions] = useState(noOptions);
  useEffect(() => { if (report.response) setOptions(report.response.filterOptions); }, [report.response]);

  const apply = (next) => { setFilters(next); setPage(1); setFiltering(false); };
  const clear = () => { apply(emptyFilters); setQuery(""); setKeyword(""); };
  const chips = filterChips(filters, options.companies);
  const waiting = stalled.response?.data.available ? needsReminder(stalled.response.data.items).length : 0;
  const labels = { applications: "Hồ sơ", skills: "Kỹ năng", forecast: "Dự báo", stalled: waiting ? `Chờ lâu (${waiting})` : "Chờ lâu" };
  const moveTab = (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = tabKeys[(tabKeys.indexOf(tab) + step + tabKeys.length) % tabKeys.length];
    setTab(next);
    tabs.current.querySelector(`[data-tab="${next}"]`).focus();
  };
  const empty = report.response && !report.response.summary.totalApplications;

  return <div className="jobs-screen applications reports">
    <div className="internship-tabs" role="tablist" aria-label="Phần báo cáo" ref={tabs} onKeyDown={moveTab}>{tabKeys.map((key) =>
      <button key={key} type="button" role="tab" data-tab={key} id={`report-tab-${key}`} aria-controls="report-panel" aria-selected={tab === key} tabIndex={tab === key ? 0 : -1} onClick={() => setTab(key)}>{labels[key]}</button>)}</div>
    <div className="report-panel" role="tabpanel" id="report-panel" aria-labelledby={`report-tab-${tab}`}>
      {tab === "applications" && <>
        <div className="report-tools">
          <div className="jobs-search" role="search"><label><MagnifyingGlass size={20} /><input ref={search} type="search" aria-label="Tìm hồ sơ" value={query} maxLength={100} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm MSSV, sinh viên, tin hoặc doanh nghiệp" /></label>
            <button type="button" className="secondary-button" onClick={() => setFiltering(true)}><Funnel size={18} />Bộ lọc{chips.length > 0 && ` (${chips.length})`}</button></div>
          {chips.length > 0 && <div className="report-chips">{chips.map(({ key, label }) => <button key={key} type="button" aria-label={`Bỏ lọc ${label}`} onClick={() => { apply({ ...filters, [key]: "" }); search.current.focus({ preventScroll: true }); }}>{label}<X size={16} /></button>)}<button type="button" className="clear" onClick={() => { clear(); search.current.focus({ preventScroll: true }); }}>Xóa bộ lọc</button></div>}
        </div>
        {empty && !report.error ? <div className="jobs-card empty-state"><strong>{Object.keys(applied).length ? "Không có hồ sơ phù hợp" : "Chưa có hồ sơ nào"}</strong><span>{Object.keys(applied).length ? "Đổi khoảng thời gian hoặc bỏ bớt bộ lọc để xem hồ sơ khác." : "Báo cáo sẽ có số liệu khi sinh viên nộp đơn đầu tiên."}</span>{Object.keys(applied).length > 0 && <button type="button" className="secondary-button" onClick={clear}>Xóa bộ lọc</button>}</div>
          : <ApplicationReport report={report} filters={applied} onPage={setPage} />}
      </>}
      {tab === "skills" && <SkillGap options={options} />}
      {tab === "forecast" && <PlacementForecast />}
      {tab === "stalled" && <StalledApplications report={stalled} />}
    </div>
    {filtering && <FilterDialog filters={filters} options={options} onClose={() => setFiltering(false)} onApply={apply} />}
    {actions && tab === "applications" && createPortal(<ExportButtons filters={applied} disabled={!report.response || report.loading || empty} />, actions)}
  </div>;
}
