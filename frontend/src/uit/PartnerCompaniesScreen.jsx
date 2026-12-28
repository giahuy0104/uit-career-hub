import { useEffect, useRef, useState } from "react";
import { ArrowLeft, CheckCircle, CircleNotch, MagnifyingGlass, Plus, Warning } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { statusTag } from "../company/company-profile-view.js";
import { companyInitials } from "../shared/company-initials.js";
import { loadAllPages } from "../shared/load-all-pages.js";
import { userInitials } from "../shared/WorkspaceShell.jsx";
import { companySizeLabel, companyWebsite } from "../student/company-view.js";
import { Facts, Tag } from "../student/InternshipParts.jsx";
import { formatDate } from "../student/labels.js";
import { resolveVisibleSelection } from "../student/list-state.js";
import { ActivationDialog, AddRecruiterDialog, CreateCompanyDialog, EditCompanyDialog, NewLinkDialog, StateDialog } from "./PartnerCompanyDialogs.jsx";
import { groupCompanies, partnerTag, partnerTags, recruiterActions } from "./partner-company-view.js";
import "../student/jobs.css";
import "../student/applications.css";
import "../student/internship.css";
import "../company/candidates.css";
import "../company/job-posts.css";
import "./partner-companies.css";

const endpoint = "/uit/companies";

function Loading({ children }) {
  return <div className="jobs-card portal-loading" role="status"><CircleNotch className="spin" size={22} />{children}</div>;
}

function LoadError({ children, onRetry }) {
  return <div className="portal-error" role="alert"><Warning size={21} /><span>{children}</span><button type="button" className="secondary-button" onClick={onRetry}>Thử lại</button></div>;
}

function InfoTab({ company, openDialog }) {
  const website = companyWebsite(company.website);
  const restore = company.partnerStatus !== "ACTIVE";
  return <>
    <section>
      <header className="partner-section"><h3>Hồ sơ doanh nghiệp</h3><button type="button" className="secondary-button" onClick={() => openDialog("edit")}>Sửa thông tin</button></header>
      <Facts items={[
        ["Tên pháp lý", company.legalName],
        ["Mã số thuế", company.taxCode],
        ["Quy mô", company.companySize && companySizeLabel(company.companySize)],
        ["Website", website ? <a href={website.href} target="_blank" rel="noreferrer">{website.label}</a> : company.website],
        ["Địa chỉ", company.address],
        ["Giới thiệu", company.description],
      ].map(([label, value]) => [label, value || "Chưa có"])} />
    </section>
    {["ACTIVE", "SUSPENDED"].includes(company.partnerStatus) && <section className="partner-state">
      <h3>{restore ? "Đang tạm ngưng hợp tác" : "Tạm ngưng hợp tác"}</h3>
      <p>{restore ? "Tài khoản của doanh nghiệp không đăng nhập được cho đến khi UIT kích hoạt lại." : "Mọi tài khoản của doanh nghiệp bị đăng xuất và không đăng nhập được cho đến khi UIT kích hoạt lại."}</p>
      <button type="button" className={restore ? "primary-button" : "secondary-button danger"} onClick={() => openDialog("state", { restore })}>{restore ? "Kích hoạt lại" : "Tạm ngưng"} doanh nghiệp</button>
    </section>}
  </>;
}

function AccountsTab({ company, openDialog }) {
  const active = company.partnerStatus === "ACTIVE";
  const buttons = {
    link: ["Tạo link kích hoạt mới", "", (user) => openDialog("link", { user })],
    suspend: ["Tạm ngưng", "danger", (user) => openDialog("state", { user })],
    reactivate: ["Kích hoạt lại", "", (user) => openDialog("state", { user, restore: true })],
  };
  return <section>
    <header className="partner-section"><h3>Tài khoản tuyển dụng</h3>{active && <button type="button" className="secondary-button" onClick={() => openDialog("add")}><Plus size={18} />Thêm tài khoản</button>}</header>
    {!active && <p className="partner-note">Doanh nghiệp không ở trạng thái hợp tác nên chưa thay đổi được tài khoản.</p>}
    <ul className="partner-accounts">{company.recruiters.map((user) => {
      const actions = recruiterActions(user, company.partnerStatus);
      return <li key={user.userId}>
        <span className="candidate-mark" aria-hidden="true">{userInitials(user.fullName)}</span>
        <div>
          <strong>{user.fullName}</strong><small>{user.title || "Nhà tuyển dụng"}</small><small className="partner-email">{user.email}</small>
          <p><Tag tag={statusTag(user.status)} />{user.isPrimary && <Tag tag={["Phụ trách chính", "active"]} />}</p>
          {actions.length > 0 && <footer>{actions.map((key) => { const [label, tone, open] = buttons[key]; return <button key={key} type="button" className={`secondary-button ${tone}`} aria-label={`${label}: ${user.fullName}`} onClick={() => open(user)}>{label}</button>; })}</footer>}
        </div>
      </li>;
    })}</ul>
  </section>;
}

const dialogs = { edit: EditCompanyDialog, add: AddRecruiterDialog, state: StateDialog, link: NewLinkDialog };

function CompanyDetail({ summary, onCompany, onReload }) {
  const { authorizedRequest } = useAuth();
  const [company, setCompany] = useState(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [tab, setTab] = useState("info");
  const [dialog, setDialog] = useState(null);
  const tabs = useRef(null);

  useEffect(() => {
    let active = true;
    authorizedRequest(`${endpoint}/${summary.id}`)
      .then(({ data }) => { if (active) { setCompany(data); setError(""); } })
      .catch((requestError) => { if (active) setError(requestError.message); });
    return () => { active = false; };
  }, [authorizedRequest, summary.id, version]);

  const current = company || summary;
  const done = (next, message, activation) => { setCompany(next); setDialog(null); onCompany(next, message, activation); };
  const reload = () => { setDialog(null); setVersion((value) => value + 1); onReload(); };
  const moveTab = (event) => {
    if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    const next = tab === "info" ? "accounts" : "info";
    setTab(next);
    tabs.current.querySelector(`[data-tab="${next}"]`).focus();
  };
  const openDialog = (name, props) => setDialog({ name, props });
  const Open = dialog && dialogs[dialog.name];
  const [label, tone] = partnerTag(current.partnerStatus);
  return <>
    <div className="job-detail__head application-head">
      <span className="candidate-mark square" aria-hidden="true">{companyInitials(current.name)}</span>
      <div><h2>{current.name}</h2><p>{[current.code, current.industry].filter(Boolean).join(", ")}</p></div>
      <span className={`application-tag application-status ${tone}`}>{label}</span>
    </div>
    <dl className="partner-facts">
      <div><dt>Tin đang tuyển</dt><dd>{current.recruitingJobCount} tin</dd></div>
      <div><dt>Đối tác từ</dt><dd>{current.verifiedAt ? formatDate(current.verifiedAt) : "Chưa xác minh"}</dd></div>
    </dl>
    <div className="internship-tabs" role="tablist" aria-label="Phần doanh nghiệp" ref={tabs} onKeyDown={moveTab}>{[["info", "Thông tin"], ["accounts", `Tài khoản (${current.recruiterCount})`]].map(([key, text]) =>
      <button key={key} type="button" role="tab" data-tab={key} id={`partner-tab-${key}`} aria-controls="partner-panel" aria-selected={tab === key} tabIndex={tab === key ? 0 : -1} onClick={() => setTab(key)}>{text}</button>)}</div>
    <div className="partner-panel" role="tabpanel" id="partner-panel" aria-labelledby={`partner-tab-${tab}`}>
      {error ? <LoadError onRetry={reload}>{error}</LoadError>
        : !company ? <Loading>Đang tải doanh nghiệp...</Loading>
          : tab === "info" ? <InfoTab company={company} openDialog={openDialog} /> : <AccountsTab company={company} openDialog={openDialog} />}
    </div>
    {Open && <Open company={company} {...dialog.props} onClose={() => setDialog(null)} onReload={reload} onDone={done} />}
  </>;
}

/** Partner companies and their recruiter accounts. `creating` opens the form from the button in the page header. */
export function PartnerCompaniesScreen({ creating, onCreate, onCreateClosed }) {
  const { authorizedRequest } = useAuth();
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false); // only matters on narrow screens
  const [message, setMessage] = useState("");
  const [activation, setActivation] = useState(null);

  useEffect(() => {
    let active = true;
    loadAllPages(authorizedRequest, endpoint)
      .then((data) => { if (active) { setItems(data); setError(""); } })
      .catch((requestError) => { if (active) setError(requestError.message); });
    return () => { active = false; };
  }, [authorizedRequest, version]);

  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => setMessage(""), 6000);
    return () => clearTimeout(timer);
  }, [message]);

  const reload = () => { setError(""); setVersion((value) => value + 1); };
  const update = (next, text = "", link = null) => {
    setItems((current) => current?.map((item) => item.id === next.id ? next : item));
    setSelectedId(next.id);
    setMessage(text);
    setActivation(link);
  };
  const created = ({ company, activation: link }) => {
    onCreateClosed();
    setQuery("");
    setStatus("");
    setItems((current) => current && [company, ...current]);
    setSelectedId(company.id);
    setDetailOpen(true);
    setActivation({ activation: link, person: company.recruiters[0]?.fullName, title: `Đã tạo ${company.name}` });
  };
  const clear = () => { setQuery(""); setStatus(""); };

  const groups = groupCompanies(items || [], query, status);
  const selected = resolveVisibleSelection(groups.flatMap((group) => group.items), selectedId);
  const list = () => {
    if (error) return <LoadError onRetry={reload}>{error}</LoadError>;
    if (!items) return <Loading>Đang tải doanh nghiệp đối tác...</Loading>;
    if (!items.length) return <div className="jobs-card empty-state"><strong>Chưa có doanh nghiệp đối tác</strong><span>Tạo hồ sơ doanh nghiệp, rồi gửi link kích hoạt cho người phụ trách.</span><button type="button" className="secondary-button" onClick={onCreate}>Thêm doanh nghiệp</button></div>;
    return <>
      <div className="jobs-search" role="search"><label><MagnifyingGlass size={20} /><input type="search" aria-label="Tìm doanh nghiệp" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm tên, mã hoặc mã số thuế" /></label>
        <select aria-label="Lọc theo trạng thái" value={status} onChange={(event) => setStatus(event.target.value)}><option value="">Tất cả trạng thái</option>{Object.entries(partnerTags).map(([key, [label]]) => <option key={key} value={key}>{label}</option>)}</select>
      </div>
      {!selected ? <div className="jobs-card empty-state"><strong>Không tìm thấy doanh nghiệp</strong><span>Thử tên, mã hoặc mã số thuế khác, hoặc bỏ lọc theo trạng thái.</span><button type="button" className="secondary-button" onClick={clear}>Xóa bộ lọc</button></div>
        : <div className="jobs-columns">
          <div className="jobs-column">{groups.map((group) => <section className="jobs-card" key={group.key} aria-label={group.label}>
            <header><h2>{group.label}</h2><span>{group.items.length} doanh nghiệp</span></header>
            <ul>{group.items.map((company) => { const active = company.id === selected.id; return <li key={company.id}><button type="button" className={`job-row application-row ${active ? "selected" : ""}`} aria-pressed={active} onClick={() => { setSelectedId(company.id); setDetailOpen(true); }}>
              <span className="candidate-mark square" aria-hidden="true">{companyInitials(company.name)}</span>
              <span className="job-row__main"><strong>{company.name}</strong><small>{company.industry || "Chưa có lĩnh vực"}</small><span className="application-row__meta"><span>{company.recruitingJobCount} tin đang tuyển, {company.recruiterCount} tài khoản</span></span></span>
            </button></li>; })}</ul>
          </section>)}</div>
          <aside className={`job-detail application-detail ${detailOpen ? "open" : ""}`} aria-label="Chi tiết doanh nghiệp" key={selected.id}>
            <button type="button" className="job-detail__close" onClick={() => setDetailOpen(false)}><ArrowLeft size={20} />Danh sách doanh nghiệp</button>
            <CompanyDetail summary={selected} onCompany={update} onReload={reload} />
          </aside>
        </div>}
    </>;
  };
  return <div className="jobs-screen applications candidates internships partner-companies">
    {message && <div className="toast" role="status"><CheckCircle weight="fill" />{message}</div>}
    {list()}
    {creating && <CreateCompanyDialog onClose={onCreateClosed} onReload={() => { onCreateClosed(); reload(); }} onDone={created} />}
    {activation && <ActivationDialog {...activation} onClose={() => setActivation(null)} />}
  </div>;
}
