import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowSquareOut, CircleNotch, MagnifyingGlass, ShieldCheck, Warning } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { companyInitials } from "../shared/company-initials.js";
import { NO_COMPANY_FILTERS, companyIndustries, companySizeLabel, companyWebsite, filterCompanies } from "./company-view.js";
import { logJobEvent } from "./job-events.js";
import { formatDate, workModeLabels } from "./labels.js";
import { resolveVisibleSelection } from "./list-state.js";
import "./jobs.css";
import "./companies.css";

const Loading = ({ children }) => <div className="portal-loading" role="status"><CircleNotch className="spin" size={22} />{children}</div>;
const LoadError = ({ text, onRetry }) => <div className="portal-error" role="alert"><Warning size={21} /><span>{text}</span><button type="button" className="secondary-button" onClick={onRetry}>Thử lại</button></div>;

function CompanyJobs({ company, navigate }) {
  const { authorizedRequest } = useAuth();
  const [jobs, setJobs] = useState(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    setError("");
    authorizedRequest(`/jobs?page=1&pageSize=100&companyId=${encodeURIComponent(company.id)}`)
      .then(({ data }) => { if (active) setJobs(data); })
      .catch((requestError) => { if (active) setError(requestError.message); });
    return () => { active = false; };
  }, [authorizedRequest, company.id, reload]);

  const openJob = (job) => {
    logJobEvent(authorizedRequest, { jobId: job.id, type: "VIEW", source: "JOB_LIST" });
    navigate("jobs", { companyId: company.id, companyName: company.name, jobId: job.id });
  };

  if (error) return <LoadError text={error} onRetry={() => setReload((value) => value + 1)} />;
  if (!jobs) return <Loading>Đang tải tin tuyển dụng...</Loading>;
  return <ul className="company-jobs">{jobs.map((job) => <li key={job.id}><button type="button" onClick={() => openJob(job)}>
    <span><strong>{job.title}</strong><small>{workModeLabels[job.workMode]}, hạn nộp {formatDate(job.deadline)}</small></span><ArrowRight size={18} />
  </button></li>)}</ul>;
}

function CompanyDetail({ company, navigate }) {
  const count = company.recruitingJobCount;
  const website = companyWebsite(company.website);
  return <>
    <div className="job-detail__head"><span className="job-mark" aria-hidden="true">{companyInitials(company.name)}</span><div><h2>{company.name}</h2><p>{company.industry || "Chưa cập nhật lĩnh vực"}</p></div></div>
    <p className="company-verified"><ShieldCheck size={20} />Đối tác đã được UIT xác minh</p>
    {count > 0 && <div className="job-detail__apply"><button type="button" className="primary-button" onClick={() => navigate("jobs", { companyId: company.id, companyName: company.name })}>Xem {count} tin tuyển dụng</button></div>}
    <section><h3>Giới thiệu</h3><p>{company.description || "Doanh nghiệp chưa cập nhật phần giới thiệu."}</p></section>
    <dl className="job-detail__facts">
      <div><dt>Địa chỉ</dt><dd>{company.address || "Chưa cập nhật"}</dd></div>
      <div><dt>Quy mô</dt><dd>{companySizeLabel(company.companySize)}</dd></div>
      {website && <div><dt>Website</dt><dd><a href={website.href} target="_blank" rel="noreferrer">{website.label}<ArrowSquareOut size={16} /></a></dd></div>}
    </dl>
    <section><h3>Đang tuyển</h3>{count > 0 ? <CompanyJobs key={company.id} company={company} navigate={navigate} /> : <p>Doanh nghiệp chưa có tin nào đang nhận hồ sơ.</p>}</section>
  </>;
}

export function CompaniesScreen({ navigate }) {
  const { authorizedRequest } = useAuth();
  const [companies, setCompanies] = useState(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [filters, setFilters] = useState(NO_COMPANY_FILTERS);
  const [selectedId, setSelectedId] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false); // only matters on narrow screens

  useEffect(() => {
    let active = true;
    setError("");
    authorizedRequest("/companies?page=1&pageSize=100")
      .then(({ data }) => { if (active) setCompanies(data); })
      .catch((requestError) => { if (active) setError(requestError.message); });
    return () => { active = false; };
  }, [authorizedRequest, reload]);

  const industries = useMemo(() => companyIndustries(companies || []), [companies]);
  const filtered = useMemo(() => filterCompanies(companies || [], filters), [companies, filters]);
  if (error) return <LoadError text={error} onRetry={() => setReload((value) => value + 1)} />;
  if (!companies) return <Loading>Đang tải doanh nghiệp đối tác...</Loading>;
  if (!companies.length) return <div className="jobs-screen"><div className="jobs-card empty-state"><strong>Chưa có doanh nghiệp đối tác</strong><span>Doanh nghiệp được UIT xác minh sẽ xuất hiện tại đây.</span></div></div>;

  const { query, industry, recruitingOnly } = filters;
  const change = (patch) => setFilters((current) => ({ ...current, ...patch }));
  const filtersActive = Boolean(query.trim() || industry || recruitingOnly);
  const selected = resolveVisibleSelection(filtered, selectedId);

  return <div className="jobs-screen companies">
    <div className="jobs-search" role="search">
      <label><MagnifyingGlass size={20} /><input type="search" aria-label="Tìm doanh nghiệp" value={query} onChange={(event) => change({ query: event.target.value })} placeholder="Tên, lĩnh vực hoặc địa chỉ" /></label>
      <div>
        <select aria-label="Lĩnh vực" value={industry} onChange={(event) => change({ industry: event.target.value })}><option value="">Tất cả lĩnh vực</option>{industries.map((item) => <option key={item} value={item}>{item}</option>)}</select>
        <button type="button" className="secondary-button" aria-pressed={recruitingOnly} onClick={() => change({ recruitingOnly: !recruitingOnly })}>Đang tuyển</button>
      </div>
    </div>
    {!selected
      ? <div className="jobs-card empty-state"><strong>Không có doanh nghiệp phù hợp</strong><span>Thử từ khóa khác hoặc bỏ bớt bộ lọc.</span><button type="button" className="secondary-button" onClick={() => setFilters(NO_COMPANY_FILTERS)}>Xóa bộ lọc</button></div>
      : <div className="jobs-columns">
        <section className="jobs-card" aria-label="Danh sách doanh nghiệp">
          <header><h2>{filtersActive ? "Kết quả tìm" : "Tất cả doanh nghiệp"}</h2><span>{filtersActive ? `${filtered.length} trong ${companies.length} doanh nghiệp` : `${companies.length} doanh nghiệp`}</span></header>
          <ul>{filtered.map((company) => <li key={company.id}>
            <button type="button" className={`job-row has-side ${selected.id === company.id ? "selected" : ""}`} aria-pressed={selected.id === company.id} onClick={() => { setSelectedId(company.id); setDetailOpen(true); }}>
              <span className="job-mark" aria-hidden="true">{companyInitials(company.name)}</span>
              <span className="job-row__main"><strong>{company.name}</strong><small>{company.industry || "Chưa cập nhật lĩnh vực"}</small>{company.address && <small>{company.address}</small>}</span>
              <span className="job-row__side">{company.recruitingJobCount > 0 ? <span className="job-tag have">{company.recruitingJobCount} tin đang tuyển</span> : <span>Chưa có tin</span>}</span>
            </button>
          </li>)}</ul>
        </section>
        <aside className={`job-detail ${detailOpen ? "open" : ""}`} aria-label="Chi tiết doanh nghiệp">
          <button type="button" className="job-detail__close" onClick={() => setDetailOpen(false)}><ArrowLeft size={20} />Danh sách doanh nghiệp</button>
          <CompanyDetail company={selected} navigate={navigate} />
        </aside>
      </div>}
  </div>;
}
