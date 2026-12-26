import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { ArrowLeft, CircleNotch, FileText, MagnifyingGlass, ShieldCheck, Warning } from "@phosphor-icons/react";
import { useAuth } from "./auth/AuthContext.jsx";
import { CompanyActivationScreen } from "./auth/CompanyActivationScreen.jsx";
import { LoginScreen, SessionLoadingScreen } from "./auth/LoginScreen.jsx";
import { ApplicationsScreen } from "./student/ApplicationsScreen.jsx";
import { ApplyScreen } from "./student/ApplyScreen.jsx";
import { logJobEvent } from "./student/job-events.js";
import { formatDate, opportunityLabels, workModeLabels } from "./student/labels.js";
import { SkillTags, useMySkillIds } from "./student/SkillTags.jsx";
import { JobMatchReason, JobRecommendations } from "./student/JobRecommendations.jsx";
import "./student/jobs.css";
import { companyInitials } from "./shared/company-initials.js";
import { WorkspaceShell } from "./shared/WorkspaceShell.jsx";
import { activeAppliedJobIds, filterStudentJobs, resolveVisibleSelection } from "./student/list-state.js";

const AdminPortal = lazy(() => import("./RolePortals.jsx").then((module) => ({ default: module.AdminPortal })));
const CompanyPortal = lazy(() => import("./RolePortals.jsx").then((module) => ({ default: module.CompanyPortal })));
const StudentExtraScreen = lazy(() => import("./RolePortals.jsx").then((module) => ({ default: module.StudentExtraScreen })));

function LiveJobsScreen({ navigate, user, onLogout, initialCompanyId = null, initialCompanyName = "", initialJobId = null }) {
  const { authorizedRequest } = useAuth();
  const [items, setItems] = useState([]);
  const [applications, setApplications] = useState([]);
  const [selectedId, setSelectedId] = useState(initialJobId);
  const [query, setQuery] = useState("");
  const [internOnly, setInternOnly] = useState(false);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadVersion, setReloadVersion] = useState(0);
  const [detailOpen, setDetailOpen] = useState(Boolean(initialJobId)); // only matters on narrow screens
  const [recommended, setRecommended] = useState({ data: null, error: "" });
  const [recommendedReload, setRecommendedReload] = useState(0);
  const mySkillIds = useMySkillIds();
  const [semantic, setSemantic] = useState(null);
  const [semanticBusy, setSemanticBusy] = useState(false);
  const runSemanticSearch = async () => {
    if (!query.trim() || semanticBusy) return;
    setSemanticBusy(true);
    try {
      const response = await authorizedRequest("/students/me/job-search", { method: "POST", body: JSON.stringify({ query: query.trim() }) });
      setSemantic({ query: query.trim(), ...response.data });
    } catch (error) {
      setSemantic({ query: query.trim(), available: false, message: error.message });
    } finally {
      setSemanticBusy(false);
    }
  };

  useEffect(() => {
    let active = true;
    setLoadingJobs(true);
    Promise.all([
      authorizedRequest(`/jobs?page=1&pageSize=100${initialCompanyId ? `&companyId=${encodeURIComponent(initialCompanyId)}` : ""}`),
      authorizedRequest("/applications?page=1&pageSize=100"),
    ]).then(([jobResponse, applicationResponse]) => {
      if (!active) return;
      setItems(jobResponse.data);
      setApplications(applicationResponse.data);
      setLoadError("");
    }).catch((error) => {
      if (active) setLoadError(error.message);
    }).finally(() => {
      if (active) setLoadingJobs(false);
    });
    return () => { active = false; };
  }, [authorizedRequest, initialCompanyId, reloadVersion]);

  useEffect(() => {
    if (initialCompanyId) return undefined;
    let active = true;
    setRecommended({ data: null, error: "" });
    authorizedRequest("/students/me/job-recommendations").then(({ data }) => {
      if (!active) return;
      setRecommended({ data, error: "" });
      data.items.forEach((item, position) => logJobEvent(authorizedRequest,
        { jobId: item.job.id, type: "IMPRESSION", source: "RECOMMENDATIONS", position, modelVersion: data.model?.version }));
    }).catch((error) => {
      if (active) setRecommended({ data: null, error: error?.message || "Không thể tải gợi ý việc làm." });
    });
    return () => { active = false; };
  }, [authorizedRequest, initialCompanyId, recommendedReload]);

  const appliedJobIds = useMemo(() => activeAppliedJobIds(applications), [applications]);
  const semanticActive = Boolean(semantic?.available && semantic.query === query.trim());
  // By meaning: every open job, in the order of the hybrid score, instead of the keyword filter.
  const filtered = useMemo(() => {
    if (!semanticActive) return filterStudentJobs(items, query, internOnly);
    const byId = new Map(items.map((job) => [job.id, job]));
    return semantic.items.map((hit) => byId.get(hit.jobId)).filter(Boolean)
      .filter((job) => !internOnly || job.opportunityType === "INTERNSHIP");
  }, [items, query, internOnly, semantic, semanticActive]);
  const selected = resolveVisibleSelection(filtered, selectedId ?? recommended.data?.items[0]?.job.id);
  const match = recommended.data?.items.find((item) => item.job.id === selected?.id);
  const applied = Boolean(selected) && appliedJobIds.has(selected.id);
  const filtersActive = Boolean(query.trim() || internOnly);
  const clearFilters = () => {
    setQuery("");
    setInternOnly(false);
  };
  const openJob = (jobId, event) => {
    setSelectedId(jobId);
    setDetailOpen(true);
    logJobEvent(authorizedRequest, { jobId, ...event });
  };
  const openRecommendation = (jobId, position) => openJob(jobId,
    { type: "RECOMMENDATION_CLICK", source: "RECOMMENDATIONS", position, modelVersion: recommended.data?.model?.version });

  return (
    <WorkspaceShell
      role="student"
      route="jobs"
      navigate={navigate}
      title="Việc làm"
      description="Các tin đã được UIT kiểm duyệt từ doanh nghiệp đối tác."
      user={user}
      onLogout={onLogout}
      actions={<button className="secondary-button" onClick={() => navigate("applications")}><FileText size={18} />Đơn đã nộp ({applications.length})</button>}
    >
      <div className="jobs-screen">
        <div className="jobs-search" role="search">
          <label><MagnifyingGlass size={20} /><input type="search" aria-label="Tìm việc làm" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Vị trí, công ty hoặc kỹ năng" /></label>
          <div>
            <button type="button" className="secondary-button" aria-pressed={semanticActive} disabled={!query.trim() || semanticBusy} onClick={() => semanticActive ? setSemantic(null) : void runSemanticSearch()} title="Tìm cả những tin cùng ý nghĩa dù không chứa đúng từ bạn gõ">{semanticBusy && <CircleNotch className="spin" size={18} />}Tìm theo nghĩa</button>
            <button type="button" className="secondary-button" aria-pressed={internOnly} onClick={() => setInternOnly(!internOnly)}>Chỉ thực tập</button>
          </div>
        </div>
        {semantic && semantic.query === query.trim() && <p className="jobs-note" role="status">{semantic.available
          ? <>Xếp theo nghĩa của “{semantic.query}”, tin hợp nhất ở trên cùng.</>
          : <>{semantic.message} Đang tìm theo từ khóa.</>}</p>}
        {initialCompanyId && <p className="jobs-note"><span>Doanh nghiệp: <strong>{initialCompanyName || "Đối tác đã chọn"}</strong></span><button type="button" className="link-button" onClick={() => navigate("jobs")}>Xem tất cả doanh nghiệp</button></p>}
        <div className="jobs-columns">
          <div className="jobs-column">
            {!initialCompanyId && <div hidden={filtersActive}><JobRecommendations data={recommended.data} error={recommended.error} onRetry={() => setRecommendedReload((value) => value + 1)}
              selectedId={selected?.id} onSelect={openRecommendation} onEditSkills={() => navigate("profile")} /></div>}
            <section className="jobs-card" aria-label="Danh sách việc làm">
              <header><h2>{filtersActive ? "Kết quả tìm" : "Tất cả việc làm"}</h2>{!loadingJobs && !loadError && <span>{filtersActive ? `${filtered.length} trong ${items.length} tin` : `${items.length} tin đang tuyển`}</span>}</header>
              {loadingJobs
                ? <div className="portal-loading" role="status"><CircleNotch className="spin" size={22} />Đang tải tin tuyển dụng...</div>
                : loadError
                  ? <div className="portal-error" role="alert"><Warning size={21} /><span>{loadError}</span><button className="secondary-button" onClick={() => setReloadVersion((value) => value + 1)}>Thử lại</button></div>
                  : filtered.length
                    ? <ul>{filtered.map((job) => <li key={job.id}>
                      <button type="button" className={`job-row has-side ${selected?.id === job.id ? "selected" : ""}`} aria-pressed={selected?.id === job.id} onClick={() => openJob(job.id, { type: "VIEW", source: "JOB_LIST" })}>
                        <span className="job-mark" aria-hidden="true">{companyInitials(job.company.name)}</span>
                        <span className="job-row__main"><strong>{job.title}</strong><small>{job.company.name}</small><small>{job.workMode === "REMOTE" ? job.location : `${job.location} · ${workModeLabels[job.workMode]}`}</small></span>
                        <span className="job-row__side"><time dateTime={job.deadline}>Hạn {formatDate(job.deadline)}</time>{appliedJobIds.has(job.id) ? <span className="job-tag have">Đã ứng tuyển</span> : <span>{job.positions} vị trí</span>}</span>
                      </button>
                    </li>)}</ul>
                    : <div className="empty-state"><strong>{items.length ? "Không tìm thấy cơ hội phù hợp" : "Chưa có cơ hội đang tuyển"}</strong><span>{items.length ? "Hãy thử từ khóa khác hoặc bỏ lọc." : "Tin đã được UIT duyệt và còn hạn sẽ xuất hiện tại đây."}</span>{filtersActive && <button className="secondary-button" onClick={clearFilters}>Xóa bộ lọc</button>}</div>}
            </section>
          </div>
          <aside className={`job-detail ${detailOpen ? "open" : ""}`} aria-label="Chi tiết việc làm">
            <button type="button" className="job-detail__close" onClick={() => setDetailOpen(false)}><ArrowLeft size={20} />Danh sách việc làm</button>
            {loadingJobs
              ? <div className="portal-loading" role="status"><CircleNotch className="spin" size={22} />Đang tải chi tiết tin...</div>
              : !selected
                ? <div className="empty-state"><strong>Chưa có tin để xem</strong><span>{loadError ? "Bấm “Thử lại” ở danh sách việc làm để tải lại." : "Chọn một tin trong danh sách để xem chi tiết."}</span></div>
                : <>
                  <div className="job-detail__head"><span className="job-mark" aria-hidden="true">{companyInitials(selected.company.name)}</span><div><h2>{selected.title}</h2><p>{selected.company.name}</p></div></div>
                  <dl className="job-detail__facts">
                    <div><dt>Địa điểm</dt><dd>{selected.location}</dd></div>
                    <div><dt>Hình thức</dt><dd>{workModeLabels[selected.workMode]}</dd></div>
                    <div><dt>Loại việc</dt><dd>{opportunityLabels[selected.opportunityType]}, {selected.positions} vị trí</dd></div>
                    <div><dt>Hạn nộp</dt><dd>{formatDate(selected.deadline)}</dd></div>
                  </dl>
                  <div className="job-detail__apply"><button type="button" className="primary-button" disabled={applied} onClick={() => navigate("apply", { job: selected })}>{applied ? "Đã ứng tuyển" : "Ứng tuyển"}</button></div>
                  <p className="job-detail__note"><ShieldCheck size={18} /><span>UIT đã kiểm duyệt tin này. CV của bạn chỉ được gửi cho doanh nghiệp sau khi UIT kiểm tra.</span></p>
                  {match && <JobMatchReason item={match} model={recommended.data.ranking === "MODEL" ? recommended.data.model : null} />}
                  <section><h3>Mô tả công việc</h3><p>{selected.description}</p></section>
                  <section><h3>Yêu cầu</h3><p>{selected.requirements}</p></section>
                  {selected.benefits && <section><h3>Quyền lợi</h3><p>{selected.benefits}</p></section>}
                  <section><h3>Kỹ năng</h3><SkillTags skills={selected.skills} mySkillIds={mySkillIds} /></section>
                </>}
          </aside>
        </div>
      </div>
    </WorkspaceShell>
  );
}

export function App() {
  const { user, loading, login, registerStudent, logout, activateCompanyAccount } = useAuth();
  const [route, setRoute] = useState("dashboard");
  const [selectedJob, setSelectedJob] = useState(null);
  const [navigationPayload, setNavigationPayload] = useState(null);
  const role = user?.role === "UIT_ADMIN" ? "admin" : user?.role === "COMPANY" ? "company" : "student";
  const navigate = (destination, payload = null) => { if (payload?.job) setSelectedJob(payload.job); setNavigationPayload(payload); setRoute(destination); window.scrollTo({ top: 0, behavior: "smooth" }); };

  useEffect(() => {
    if (!user) return;
    setNavigationPayload(null);
    setRoute(role === "admin" ? "admin-dashboard" : role === "company" ? "company-dashboard" : "dashboard");
  }, [user?.id, role]);

  if (loading) return <SessionLoadingScreen />;
  const activationToken = new URLSearchParams(window.location.search).get("activationToken");
  if (activationToken) return <CompanyActivationScreen token={activationToken} activate={activateCompanyAccount} onDone={() => { const url = new URL(window.location.href); url.searchParams.delete("activationToken"); window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`); window.location.reload(); }} />;
  if (!user) return <LoginScreen onLogin={login} onRegister={registerStudent} />;

  let content;
  if (role === "admin") content = <AdminPortal route={route} navigate={navigate} navigationPayload={navigationPayload} user={user} onLogout={logout} />;
  else if (role === "company") content = <CompanyPortal route={route} navigate={navigate} navigationPayload={navigationPayload} user={user} onLogout={logout} />;
  else if (route === "applications") content = <ApplicationsScreen navigate={navigate} targetApplicationId={navigationPayload?.notification?.resourceId} user={user} onLogout={logout} />;
  else if (route === "apply") content = <ApplyScreen job={selectedJob} navigate={navigate} user={user} onLogout={logout} />;
  else if (["dashboard", "companies", "profile", "interviews", "internships", "notifications"].includes(route)) content = <StudentExtraScreen route={route} navigate={navigate} navigationPayload={navigationPayload} user={user} onLogout={logout} />;
  else content = <LiveJobsScreen navigate={navigate} user={user} onLogout={logout} initialCompanyId={navigationPayload?.companyId} initialCompanyName={navigationPayload?.companyName} initialJobId={navigationPayload?.jobId} />;
  return (
    <Suspense fallback={<div className="portal-route-loading" role="status"><CircleNotch className="spin" size={24} />Đang tải không gian làm việc...</div>}>
      {content}
    </Suspense>
  );
}
