import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpenText,
  Briefcase,
  CalendarBlank,
  CaretDown,
  CaretRight,
  Check,
  CheckCircle,
  CircleNotch,
  DownloadSimple,
  FilePdf,
  FileText,
  Info,
  ListChecks,
  MagnifyingGlass,
  MapPin,
  SealCheck,
  ShieldCheck,
  Trash,
  UploadSimple,
  User,
  UserCircle,
  X,
  Warning,
} from "@phosphor-icons/react";
import { useAuth } from "./auth/AuthContext.jsx";
import { CompanyActivationScreen } from "./auth/CompanyActivationScreen.jsx";
import { LoginScreen, SessionLoadingScreen } from "./auth/LoginScreen.jsx";
import { InternshipEvaluationPanel } from "./placements/InternshipEvaluationPanel.jsx";
import { logJobEvent } from "./student/job-events.js";
import { JobMatchReason, JobRecommendations } from "./student/JobRecommendations.jsx";
import "./student/jobs.css";
import { companyInitials } from "./shared/company-initials.js";
import { WorkspaceShell } from "./shared/WorkspaceShell.jsx";
import {
  activeAppliedJobIds,
  filterStudentApplications,
  filterStudentJobs,
  resolveVisibleSelection,
} from "./student/list-state.js";

const AdminPortal = lazy(() => import("./RolePortals.jsx").then((module) => ({ default: module.AdminPortal })));
const CompanyPortal = lazy(() => import("./RolePortals.jsx").then((module) => ({ default: module.CompanyPortal })));
const StudentExtraScreen = lazy(() => import("./RolePortals.jsx").then((module) => ({ default: module.StudentExtraScreen })));

const opportunityLabels = {
  INTERNSHIP: "Thực tập",
  PART_TIME: "Bán thời gian",
  FULL_TIME: "Toàn thời gian",
  FRESHER: "Fresher",
};

const workModeLabels = { ONSITE: "Tại văn phòng", REMOTE: "Từ xa", HYBRID: "Kết hợp" };

const applicationStatusLabels = {
  UIT_REVIEWING: "UIT đang kiểm duyệt",
  NEEDS_SUPPLEMENT: "Cần bổ sung hồ sơ",
  FORWARDED_TO_COMPANY: "Đã chuyển doanh nghiệp",
  COMPANY_REVIEWING: "Doanh nghiệp đang xem",
  INTERVIEW_INVITED: "Mời phỏng vấn",
  NOT_SUITABLE: "Không phù hợp",
  INTERVIEW_FAILED: "Chưa đạt phỏng vấn",
  OFFER_PENDING_STUDENT: "Chờ phản hồi offer",
  ACCEPTED_PENDING_UIT_CONFIRMATION: "Chờ UIT xác nhận",
  HIRED: "Đã nhận việc",
  OFFER_DECLINED: "Đã từ chối offer",
  UIT_REJECTED: "UIT từ chối",
  WITHDRAWN: "Đã rút đơn",
};

const applicationDocumentTypeLabels = {
  CV: "CV ứng tuyển",
  TRANSCRIPT: "Bảng điểm",
  STUDENT_CONFIRMATION: "Giấy xác nhận sinh viên",
  OTHER: "Tài liệu khác",
};

function formatDate(value) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(value));
}

function formatBytes(value) {
  if (value < 1024 * 1024) return `${Math.max(1, Math.round(value / 1024))} KB`;
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}

function LiveCompanyMark({ company, size = "md" }) {
  return <span className={`company-mark ${size}`}>{(company?.code || company?.name || "DN").slice(0, 3).toUpperCase()}</span>;
}

function LiveJobsScreen({ navigate, user, onLogout, initialCompanyId = null, initialCompanyName = "" }) {
  const { authorizedRequest } = useAuth();
  const [items, setItems] = useState([]);
  const [applications, setApplications] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [query, setQuery] = useState("");
  const [internOnly, setInternOnly] = useState(false);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadVersion, setReloadVersion] = useState(0);
  const [detailOpen, setDetailOpen] = useState(false); // only matters on narrow screens
  const [recommended, setRecommended] = useState({ data: null, error: "" });
  const [recommendedReload, setRecommendedReload] = useState(0);
  const [mySkillIds, setMySkillIds] = useState(null);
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

  // Only colours the skill tags, so a failure just leaves them neutral.
  useEffect(() => {
    let active = true;
    authorizedRequest("/students/me/job-preferences")
      .then(({ data }) => { if (active && data.skills.length) setMySkillIds(new Set(data.skills.map((skill) => skill.id))); })
      .catch(() => {});
    return () => { active = false; };
  }, [authorizedRequest]);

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
                  <section><h3>Kỹ năng</h3>{selected.skills.length
                    ? <><div className="job-tags">{selected.skills.map((skill) => <span key={skill.id} className={`job-tag ${mySkillIds ? mySkillIds.has(skill.id) ? "have" : "miss" : ""}`}>{skill.name}</span>)}</div>{mySkillIds && <p className="job-detail__hint">Xanh là kỹ năng bạn đã có, cam là kỹ năng còn thiếu.</p>}</>
                    : <p>Doanh nghiệp chưa gắn kỹ năng.</p>}</section>
                </>}
          </aside>
        </div>
      </div>
    </WorkspaceShell>
  );
}

function applicationStage(status) {
  if (["UIT_REVIEWING", "NEEDS_SUPPLEMENT", "UIT_REJECTED"].includes(status)) return 1;
  if (["FORWARDED_TO_COMPANY", "COMPANY_REVIEWING", "NOT_SUITABLE"].includes(status)) return 2;
  if (["INTERVIEW_INVITED", "INTERVIEW_FAILED"].includes(status)) return 3;
  if (["OFFER_PENDING_STUDENT", "ACCEPTED_PENDING_UIT_CONFIRMATION", "HIRED", "OFFER_DECLINED"].includes(status)) return 4;
  return 0;
}

function LiveApplicationsScreen({ navigate, user, onLogout, targetApplicationId = null }) {
  const { authorizedRequest } = useAuth();
  const [items, setItems] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loadingApplications, setLoadingApplications] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadVersion, setReloadVersion] = useState(0);
  const [documentsOpen, setDocumentsOpen] = useState(false);
  const [offerDecision, setOfferDecision] = useState("");
  const [offerNote, setOfferNote] = useState("");
  const [offerBusy, setOfferBusy] = useState(false);
  const [offerError, setOfferError] = useState("");
  const [offerDocumentBusy, setOfferDocumentBusy] = useState(false);
  const [withdrawalAction, setWithdrawalAction] = useState("");
  const [withdrawalReasonCode, setWithdrawalReasonCode] = useState("STUDENT_CHANGED_PLAN");
  const [withdrawalNote, setWithdrawalNote] = useState("");
  const [withdrawalBusy, setWithdrawalBusy] = useState(false);
  const [withdrawalError, setWithdrawalError] = useState("");
  const [supplementOpen, setSupplementOpen] = useState(false);
  const [supplementDocuments, setSupplementDocuments] = useState([]);
  const [selectedSupplementIds, setSelectedSupplementIds] = useState([]);
  const [supplementLoading, setSupplementLoading] = useState(false);
  const [supplementBusy, setSupplementBusy] = useState(false);
  const [supplementError, setSupplementError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    setLoadingApplications(true);
    authorizedRequest("/applications?page=1&pageSize=100").then((response) => {
      if (!active) return;
      setItems(response.data);
      setSelectedId((current) => response.data.some((application) => application.id === targetApplicationId)
        ? targetApplicationId
        : current || response.data[0]?.id || null);
      setLoadError("");
    }).catch((error) => { if (active) setLoadError(error.message); })
      .finally(() => { if (active) setLoadingApplications(false); });
    return () => { active = false; };
  }, [authorizedRequest, targetApplicationId, reloadVersion]);

  const filtered = useMemo(() => filterStudentApplications(items, query, statusFilter), [items, query, statusFilter]);
  const selected = resolveVisibleSelection(filtered, selectedId);
  const filtersActive = Boolean(query.trim() || statusFilter);
  const clearFilters = () => {
    setQuery("");
    setStatusFilter("");
  };
  const stage = selected ? applicationStage(selected.status) : 0;
  const terminal = selected && ["NOT_SUITABLE", "INTERVIEW_FAILED", "OFFER_DECLINED", "UIT_REJECTED", "WITHDRAWN", "HIRED"].includes(selected.status);
  const supplementRequest = selected?.timeline.slice().reverse().find((event) => event.toStatus === "NEEDS_SUPPLEMENT");
  const requiredSupplementTypes = supplementRequest?.metadata?.requiredDocumentTypes || [];
  const journeyLabels = ["Đã nộp", "UIT kiểm duyệt", "Doanh nghiệp xử lý", "Phỏng vấn", "Kết quả"];
  const openOfferDecision = (decision) => {
    setOfferDecision(decision);
    setOfferNote("");
    setOfferError("");
  };
  const openWithdrawal = (action) => {
    setWithdrawalAction(action);
    setWithdrawalReasonCode(action === "CANCEL_INTERVIEW" ? "STUDENT_SCHEDULE_CONFLICT" : "STUDENT_CHANGED_PLAN");
    setWithdrawalNote("");
    setWithdrawalError("");
  };
  const submitWithdrawal = async () => {
    if (!selected || !withdrawalAction) return;
    setWithdrawalBusy(true);
    setWithdrawalError("");
    try {
      const endpoint = withdrawalAction === "CANCEL_INTERVIEW" ? "cancel-interview" : "withdraw";
      const response = await authorizedRequest(`/applications/${selected.id}/${endpoint}`, {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ reasonCode: withdrawalReasonCode, note: withdrawalNote.trim() }),
      });
      setItems(current => current.map(application => application.id === response.data.id ? response.data : application));
      setMessage(withdrawalAction === "CANCEL_INTERVIEW"
        ? "Đã hủy tham gia phỏng vấn, lưu lý do và thông báo cho UIT cùng doanh nghiệp."
        : "Đã rút đơn, lưu lý do và thông báo cho đơn vị đang xử lý.");
      setWithdrawalAction("");
      setWithdrawalNote("");
    } catch (error) {
      setWithdrawalError(error.message);
    } finally {
      setWithdrawalBusy(false);
    }
  };
  const openSupplement = async () => {
    if (!selected) return;
    setSupplementOpen(true);
    setSupplementLoading(true);
    setSupplementError("");
    setSupplementDocuments([]);
    setSelectedSupplementIds([]);
    try {
      const response = await authorizedRequest("/students/me/documents");
      const submittedIds = new Set(selected.documents.map((document) => document.sourceDocumentId).filter(Boolean));
      const available = response.data.filter((document) =>
        document.verificationStatus === "VERIFIED" && !submittedIds.has(document.id));
      setSupplementDocuments(available);
      setSelectedSupplementIds(available
        .filter((document) => requiredSupplementTypes.includes(document.documentType))
        .map((document) => document.id));
    } catch (error) {
      setSupplementError(error.message);
    } finally {
      setSupplementLoading(false);
    }
  };
  const selectedSupplementTypes = new Set(supplementDocuments
    .filter((document) => selectedSupplementIds.includes(document.id))
    .map((document) => document.documentType));
  const missingSupplementTypes = requiredSupplementTypes.filter((documentType) =>
    !selectedSupplementTypes.has(documentType));
  const submitSupplement = async () => {
    if (!selected || !selectedSupplementIds.length || missingSupplementTypes.length) return;
    setSupplementBusy(true);
    setSupplementError("");
    try {
      const response = await authorizedRequest(`/applications/${selected.id}/resubmit`, {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({
          documents: selectedSupplementIds.map((documentId) => ({ documentId })),
          consentToShare: true,
        }),
      });
      setItems(current => current.map(application => application.id === response.data.id ? response.data : application));
      setSupplementOpen(false);
      setMessage("Đã gửi tài liệu bổ sung. Hồ sơ đã quay lại hàng đợi kiểm duyệt của UIT.");
    } catch (error) {
      setSupplementError(error.message);
    } finally {
      setSupplementBusy(false);
    }
  };
  const respondToOffer = async () => {
    if (!selected || !offerDecision) return;
    setOfferBusy(true);
    setOfferError("");
    try {
      const response = await authorizedRequest(`/applications/${selected.id}/offer/${offerDecision}`, {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
        ...(offerDecision === "decline" ? { body: JSON.stringify({ reasonCode: "STUDENT_DECLINED_OFFER", note: offerNote.trim() }) } : {}),
      });
      setItems(current => current.map(application => application.id === response.data.id ? response.data : application));
      setMessage(offerDecision === "accept" ? "Bạn đã nhận offer. UIT sẽ xác nhận nơi thực tập ở bước tiếp theo." : "Đã ghi nhận từ chối offer và lưu lý do trong lịch sử.");
      setOfferDecision("");
      setOfferNote("");
    } catch (error) {
      setOfferError(error.message);
    } finally {
      setOfferBusy(false);
    }
  };
  const openOfferDocument = async () => {
    if (!selected || offerDocumentBusy) return;
    setOfferDocumentBusy(true);
    setOfferError("");
    try {
      const response = await authorizedRequest(`/applications/${selected.id}/offer-document/download`, {
        method: "POST",
      });
      window.location.assign(response.data.downloadUrl);
    } catch (error) {
      setOfferError(error.message);
    } finally {
      setOfferDocumentBusy(false);
    }
  };

  return (
    <WorkspaceShell
      role="student"
      route="applications"
      navigate={navigate}
      title="Đơn ứng tuyển"
      description="Theo dõi người đang xử lý, trạng thái hồ sơ và lịch sử của từng đơn."
      actions={<div className="applications-tools"><label className="search-field compact"><MagnifyingGlass size={20} /><input aria-label="Tìm đơn ứng tuyển" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm vị trí, công ty..." /></label><label className="select-control"><select aria-label="Lọc theo trạng thái" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="">Tất cả trạng thái</option>{Object.entries(applicationStatusLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select><CaretDown size={15} /></label></div>}
      user={user}
      onLogout={onLogout}
    >
      <div className="applications-content workspace-applications-content">
        {message && <div className="toast" role="status"><CheckCircle weight="fill" />{message}</div>}
        {loadingApplications ? <div className="portal-loading" role="status"><CircleNotch className="spin" size={22} />Đang tải đơn ứng tuyển...</div> : loadError ? <div className="portal-error" role="alert"><Warning size={21} /><span>{loadError}</span><button className="secondary-button small" onClick={() => setReloadVersion((value) => value + 1)}>Thử lại</button></div> : !items.length ? <div className="active-application empty-state"><FileText size={36} /><strong>Bạn chưa có đơn ứng tuyển</strong><span>Hãy chọn một cơ hội phù hợp để bắt đầu.</span><button className="primary-button" onClick={() => navigate("jobs")}>Xem việc làm</button></div> : !filtered.length ? <div className="active-application empty-state"><MagnifyingGlass size={36} /><strong>Không có đơn khớp bộ lọc</strong><span>Hãy đổi từ khóa hoặc trạng thái để xem các đơn khác.</span><button className="secondary-button" onClick={clearFilters}>Xóa bộ lọc</button></div> : selected && <>
          <section className="active-application">
            <div className="application-title"><LiveCompanyMark company={selected.job.company} size="lg" /><span><h2>{selected.job.title}</h2><p>{selected.job.company.name}</p><small><CalendarBlank size={15} />Đã nộp: {formatDate(selected.submittedAt)}</small></span><span className={`status-pill ${terminal ? "neutral" : "pending"}`}>{applicationStatusLabels[selected.status]}</span></div>
            <div className="journey">{journeyLabels.map((label, index) => {
              const completed = index < stage || (terminal && index === stage);
              const current = !terminal && index === stage;
              const helper = index === 0
                ? formatDate(selected.submittedAt)
                : current
                  ? "Đang thực hiện"
                  : completed
                    ? selected.status === "HIRED" && index === stage ? "Đã hoàn tất" : index === stage ? "Đã kết thúc" : "Đã hoàn tất"
                    : "Chưa bắt đầu";
              return <div className={`journey-step ${completed ? "done" : current ? "current" : ""}`} key={label}><span>{completed ? <Check size={18} /> : index + 1}</span><strong>{label}</strong><small>{helper}</small></div>;
            })}</div>
            <div className="owner-action"><div className="owner-block"><span className="owner-icon"><UserCircle size={31} /></span><span><strong>{applicationStatusLabels[selected.status]}</strong><p>{selected.status === "UIT_REVIEWING" ? "Bộ phận phụ trách UIT đang kiểm tra tư cách và tài liệu đã nộp." : selected.status === "NEEDS_SUPPLEMENT" ? "UIT đã ghi rõ tài liệu còn thiếu. Hãy bổ sung trước hạn để hồ sơ được kiểm duyệt lại." : selected.status === "OFFER_PENDING_STUDENT" ? "Doanh nghiệp đang chờ quyết định của bạn. Hãy kiểm tra ngày bắt đầu trước khi phản hồi." : selected.status === "ACCEPTED_PENDING_UIT_CONFIRMATION" ? "Bạn đã nhận offer. UIT đang đối chiếu thông tin trước khi xác nhận nơi thực tập." : selected.status === "HIRED" ? "UIT đã xác nhận nơi thực tập. Các đơn khác còn hoạt động đã được hệ thống đóng và lưu lịch sử." : terminal ? "Quy trình của đơn này đã dừng. Lịch sử vẫn được lưu trong hệ thống." : "Đơn đang được xử lý theo quy trình tuyển dụng của nhà trường."}</p></span></div><div className="owner-buttons"><button className="secondary-button" onClick={() => setDocumentsOpen(true)}><FileText size={19} />Xem hồ sơ</button>{selected.availableActions.includes("WITHDRAW") && <button className="secondary-button danger" onClick={() => openWithdrawal("WITHDRAW")}><Trash size={18} />Rút đơn</button>}{selected.availableActions.includes("CANCEL_INTERVIEW") && <button className="secondary-button danger" onClick={() => openWithdrawal("CANCEL_INTERVIEW")}><X size={18} />Hủy tham gia PV</button>}{selected.availableActions.includes("RESUBMIT") && <button className="primary-button" onClick={() => void openSupplement()}><UploadSimple size={18} />Bổ sung hồ sơ</button>}{selected.status === "OFFER_PENDING_STUDENT" && <><button className="secondary-button danger" onClick={() => openOfferDecision("decline")}><X size={18} />Từ chối</button><button className="primary-button" onClick={() => openOfferDecision("accept")}><CheckCircle size={19} />Nhận offer</button></>}</div></div>
            {selected.recruitmentResult?.outcome === "PASS" && <div className="offer-summary"><span className="offer-summary-icon"><Briefcase size={25} /></span><span><small>LỜI MỜI NHẬN VIỆC</small><strong>Ngày bắt đầu dự kiến: {formatDate(selected.recruitmentResult.startDate)}</strong><p>{selected.recruitmentResult.offerDocument ? `Đính kèm: ${selected.recruitmentResult.offerDocument.fileName}` : "Offer được xác nhận trực tiếp trên hệ thống."}</p></span>{selected.recruitmentResult.offerDocument && <button className="secondary-button offer-download-button" disabled={offerDocumentBusy} onClick={() => void openOfferDocument()}>{offerDocumentBusy ? <CircleNotch className="spin" size={17} /> : <DownloadSimple size={17} />}Mở PDF</button>}<i className="status-tag pending">{selected.status === "OFFER_PENDING_STUDENT" ? "Chờ bạn phản hồi" : applicationStatusLabels[selected.status]}</i></div>}
            {offerError && selected.recruitmentResult?.outcome === "PASS" && <p className="form-error offer-document-error"><Warning size={18} />{offerError}</p>}
            {selected.status === "NEEDS_SUPPLEMENT" && supplementRequest && <div className="supplement-request-card"><Warning size={24} /><span><small>YÊU CẦU BỔ SUNG TỪ UIT</small><strong>{supplementRequest.note}</strong><p>Cần nộp: {requiredSupplementTypes.map((type) => applicationDocumentTypeLabels[type] || type).join(", ")} · Hạn {formatDate(supplementRequest.metadata.dueAt)}</p></span><button className="primary-button" onClick={() => void openSupplement()}><UploadSimple size={18} />Chọn tài liệu</button></div>}
            {selected.status === "UIT_REVIEWING" && <p className="info-banner"><Info size={22} />Doanh nghiệp chưa thể xem CV cho đến khi UIT phê duyệt và chuyển hồ sơ.</p>}
            {selected.status === "HIRED" && <InternshipEvaluationPanel role="student" applicationId={selected.id} />}
            <section className="student-application-history"><h3>Lịch sử xử lý</h3><div>{selected.timeline.slice().reverse().slice(0, 6).map((event, index) => <article key={`${event.createdAt}-${index}`}><span className="history-dot"><Check size={12} /></span><div><strong>{applicationStatusLabels[event.toStatus] || event.toStatus}</strong><small>{formatDate(event.createdAt)} · {event.actorType}</small>{event.note && <p>{event.note}</p>}</div></article>)}</div></section>
          </section>
          <section className="application-table-section live-applications-table"><h3>Tất cả đơn ứng tuyển ({filtered.length})</h3><div className="application-table"><div className="application-table-head"><span>Vị trí ứng tuyển</span><span>Công ty</span><span>Ngày nộp</span><span>Trạng thái hiện tại</span><span>Bước tiếp theo</span></div>{filtered.map((application) => <button className={`application-row ${application.id === selected.id ? "selected" : ""}`} key={application.id} onClick={() => setSelectedId(application.id)}><strong>{application.job.title}</strong><span>{application.job.company.name}</span><span>{formatDate(application.submittedAt)}</span><span><i className="status-tag pending">{applicationStatusLabels[application.status]}</i></span><span>Xem chi tiết <CaretRight size={15} /></span></button>)}</div></section>
        </>}
      </div>
      {documentsOpen && selected && <div className="modal-backdrop" onMouseDown={() => setDocumentsOpen(false)}><div className="modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}><button className="modal-close" aria-label="Đóng" onClick={() => setDocumentsOpen(false)}><X size={20} /></button><span className="modal-icon"><FileText size={26} /></span><h2>Hồ sơ đã nộp</h2><p>Đây là bản chụp tài liệu tại thời điểm gửi đơn.</p><div className="modal-list">{selected.documents.map((document) => <span key={document.id}><CheckCircle size={18} />{document.fileName} · {formatBytes(document.fileSizeBytes)}</span>)}</div><button className="primary-button full" onClick={() => setDocumentsOpen(false)}>Đóng</button></div></div>}
      {supplementOpen && selected && <div className="modal-backdrop" onMouseDown={() => !supplementBusy && setSupplementOpen(false)}><div className="modal supplement-modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}><button className="modal-close" aria-label="Đóng" disabled={supplementBusy} onClick={() => setSupplementOpen(false)}><X size={20} /></button><span className="modal-icon"><UploadSimple size={26} /></span><h2>Bổ sung hồ sơ</h2><p>Chọn phiên bản tài liệu mới đã được xác minh. Tài liệu cũ vẫn được giữ lại trong snapshot để UIT đối chiếu.</p><div className="supplement-requirements"><strong>UIT yêu cầu</strong><span>{requiredSupplementTypes.map((type) => applicationDocumentTypeLabels[type] || type).join(", ")}</span><small>Hạn nộp: {formatDate(supplementRequest?.metadata?.dueAt)}</small></div>{supplementLoading ? <div className="portal-loading" role="status"><CircleNotch className="spin" />Đang tải tài liệu...</div> : <div className="supplement-document-list">{supplementDocuments.length ? supplementDocuments.map((document) => { const checked = selectedSupplementIds.includes(document.id); const requested = requiredSupplementTypes.includes(document.documentType); return <label className={`supplement-document ${checked ? "selected" : ""}`} key={document.id}><input type="checkbox" checked={checked} onChange={() => setSelectedSupplementIds((current) => checked ? current.filter((id) => id !== document.id) : [...current, document.id])} /><FileText size={21} /><span><strong>{document.fileName}</strong><small>{applicationDocumentTypeLabels[document.documentType] || document.documentType} · Phiên bản {document.version} · {formatBytes(document.fileSizeBytes)}</small></span>{requested && <i>Bắt buộc</i>}</label>; }) : <div className="supplement-empty"><Warning size={24} /><strong>Chưa có tài liệu mới phù hợp</strong><span>Hãy cập nhật và xác minh tài liệu trong hồ sơ sinh viên trước khi nộp lại.</span></div>}</div>}{missingSupplementTypes.length > 0 && !supplementLoading && <p className="form-error" role="alert"><Warning size={18} />Còn thiếu: {missingSupplementTypes.map((type) => applicationDocumentTypeLabels[type] || type).join(", ")}.</p>}{supplementError && <p className="form-error" role="alert"><Warning size={18} />{supplementError}</p>}<p className="supplement-consent"><ShieldCheck size={18} />Khi nộp lại, bạn đồng ý chia sẻ các tài liệu đã chọn với UIT và doanh nghiệp sau khi hồ sơ được duyệt.</p><div className="modal-actions"><button className="secondary-button" disabled={supplementBusy} onClick={() => setSupplementOpen(false)}>Để sau</button><button className="primary-button" disabled={supplementLoading || supplementBusy || !selectedSupplementIds.length || missingSupplementTypes.length > 0} onClick={() => void submitSupplement()}>{supplementBusy ? <CircleNotch className="spin" size={18} /> : <UploadSimple size={18} />}Nộp hồ sơ bổ sung</button></div></div></div>}
      {withdrawalAction && selected && <div className="modal-backdrop" onMouseDown={() => !withdrawalBusy && setWithdrawalAction("")}><div className="modal withdrawal-modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}><button className="modal-close" aria-label="Đóng" disabled={withdrawalBusy} onClick={() => setWithdrawalAction("")}><X size={20} /></button><span className="modal-icon danger"><Warning size={26} /></span><h2>{withdrawalAction === "CANCEL_INTERVIEW" ? "Hủy tham gia phỏng vấn?" : "Rút đơn ứng tuyển?"}</h2><p>{withdrawalAction === "CANCEL_INTERVIEW" ? <>Lịch phỏng vấn với <strong>{selected.job.company.name}</strong> sẽ được hủy và đơn chuyển sang Đã rút.</> : <>UIT và doanh nghiệp sẽ dừng xử lý đơn vị trí <strong>{selected.job.title}</strong>.</>} Lý do và thao tác được lưu trong lịch sử.</p><div className="withdrawal-form"><label><span>Nhóm lý do *</span><select value={withdrawalReasonCode} onChange={(event) => setWithdrawalReasonCode(event.target.value)}>{withdrawalAction === "CANCEL_INTERVIEW" && <option value="STUDENT_SCHEDULE_CONFLICT">Trùng lịch học hoặc lịch cá nhân</option>}<option value="STUDENT_CHANGED_PLAN">Thay đổi kế hoạch cá nhân</option><option value="STUDENT_ACCEPTED_OTHER_OPPORTUNITY">Đã chọn cơ hội khác</option><option value="STUDENT_OTHER_REASON">Lý do khác</option></select></label><label><span>Lý do chi tiết *</span><textarea value={withdrawalNote} onChange={(event) => setWithdrawalNote(event.target.value)} placeholder="Mô tả ngắn gọn để UIT và doanh nghiệp nắm được lý do..." maxLength={2000} /></label></div>{withdrawalError && <p className="form-error" role="alert"><Warning size={18} />{withdrawalError}</p>}<div className="modal-actions"><button className="secondary-button" disabled={withdrawalBusy} onClick={() => setWithdrawalAction("")}>Giữ lại đơn</button><button className="primary-button danger-fill" disabled={withdrawalBusy || withdrawalNote.trim().length < 5} onClick={() => void submitWithdrawal()}>{withdrawalBusy ? <CircleNotch className="spin" size={18} /> : <Trash size={18} />}{withdrawalAction === "CANCEL_INTERVIEW" ? "Xác nhận hủy tham gia" : "Xác nhận rút đơn"}</button></div></div></div>}
      {offerDecision && selected && <div className="modal-backdrop" onMouseDown={() => !offerBusy && setOfferDecision("")}><div className="modal offer-decision-modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}><button className="modal-close" aria-label="Đóng" disabled={offerBusy} onClick={() => setOfferDecision("")}><X size={20} /></button><span className={`modal-icon ${offerDecision === "decline" ? "danger" : ""}`}>{offerDecision === "accept" ? <CheckCircle size={26} /> : <Warning size={26} />}</span><h2>{offerDecision === "accept" ? "Xác nhận nhận offer" : "Từ chối offer"}</h2><p>{offerDecision === "accept" ? <>Bạn chọn <strong>{selected.job.company.name}</strong> cho vị trí <strong>{selected.job.title}</strong>. UIT sẽ xác nhận trước khi đóng các đơn còn lại.</> : <>Lý do từ chối sẽ được lưu trong lịch sử và gửi đến doanh nghiệp.</>}</p>{offerDecision === "decline" && <label className="offer-decline-note"><span>Lý do *</span><textarea value={offerNote} onChange={(event) => setOfferNote(event.target.value)} placeholder="Ví dụ: Tôi đã chọn một cơ hội phù hợp hơn..." maxLength={2000} /></label>}{offerError && <p className="form-error" role="alert"><Warning size={18} />{offerError}</p>}<div className="modal-actions"><button className="secondary-button" disabled={offerBusy} onClick={() => setOfferDecision("")}>Hủy</button><button className={offerDecision === "accept" ? "primary-button" : "secondary-button danger"} disabled={offerBusy || (offerDecision === "decline" && offerNote.trim().length < 5)} onClick={() => void respondToOffer()}>{offerBusy ? <CircleNotch className="spin" size={18} /> : offerDecision === "accept" ? <CheckCircle size={18} /> : <X size={18} />}{offerDecision === "accept" ? "Xác nhận nhận offer" : "Xác nhận từ chối"}</button></div></div></div>}
    </WorkspaceShell>
  );
}

function LiveApplyScreen({ job, navigate, user, onLogout }) {
  const { authorizedRequest } = useAuth();
  const [step, setStep] = useState(1);
  const [profile, setProfile] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [selectedCv, setSelectedCv] = useState("");
  const [selectedSupport, setSelectedSupport] = useState([]);
  const [consent, setConsent] = useState(false);
  const [loadingForm, setLoadingForm] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [commandId] = useState(() => globalThis.crypto?.randomUUID?.() || `${Date.now()}-0000-4000-8000-000000000000`);

  useEffect(() => {
    if (!job) { setLoadingForm(false); return undefined; }
    let active = true;
    Promise.all([authorizedRequest("/students/me"), authorizedRequest("/students/me/documents")])
      .then(([profileResponse, documentResponse]) => {
        if (!active) return;
        setProfile(profileResponse.data);
        setDocuments(documentResponse.data);
        const verified = documentResponse.data.filter((document) => document.verificationStatus === "VERIFIED");
        const defaultCv = verified.find((document) => document.documentType === "CV" && document.isDefault) || verified.find((document) => document.documentType === "CV");
        setSelectedCv(defaultCv?.id || "");
        setSelectedSupport(verified.filter((document) => document.documentType !== "CV").map((document) => document.id));
      }).catch((error) => setFormError(error.message)).finally(() => { if (active) setLoadingForm(false); });
    return () => { active = false; };
  }, [authorizedRequest, job]);

  if (!job) return <WorkspaceShell role="student" route="jobs" navigate={navigate} title="Ứng tuyển" description="Chuẩn bị hồ sơ và tài liệu cho cơ hội bạn đã chọn." user={user} onLogout={onLogout}><div className="empty-state apply-empty"><Briefcase size={38} /><strong>Chưa chọn tin tuyển dụng</strong><span>Quay lại danh sách và chọn “Ứng tuyển” tại một tin còn hạn.</span><button className="primary-button" onClick={() => navigate("jobs")}>Quay lại việc làm</button></div></WorkspaceShell>;

  const verifiedCvs = documents.filter((document) => document.documentType === "CV" && document.verificationStatus === "VERIFIED");
  const supportDocuments = documents.filter((document) => document.documentType !== "CV");
  const ready = Boolean(profile && selectedCv && consent);
  const submitApplication = async () => {
    setSubmitting(true);
    setFormError("");
    try {
      await authorizedRequest("/applications", {
        method: "POST",
        headers: { "Idempotency-Key": commandId },
        body: JSON.stringify({ jobId: job.id, documents: [selectedCv, ...selectedSupport].map((documentId) => ({ documentId })), consentToShare: true }),
      });
      navigate("applications");
    } catch (error) {
      setFormError(error.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <WorkspaceShell
      role="student"
      route="jobs"
      navigate={navigate}
      title={`Ứng tuyển ${job.title}`}
      description={`${job.company.name} · Hoàn thiện hai bước trước khi gửi hồ sơ cho UIT kiểm duyệt.`}
      user={user}
      onLogout={onLogout}
    >
      <div className="apply-breadcrumb workspace-apply-breadcrumb"><button onClick={() => navigate("jobs")}><ArrowLeft size={17} />Việc làm</button><CaretRight size={14} /><span>{job.company.code}</span><CaretRight size={14} /><span>Ứng tuyển</span></div>
      <div className="apply-layout workspace-apply-layout">
        <section className="apply-main">
          <div className="apply-steps">{["Hồ sơ & tài liệu", "Kiểm tra & xác nhận"].map((label, index) => <button key={label} className={`${step === index + 1 ? "current" : ""} ${step > index + 1 ? "done" : ""}`} onClick={() => index + 1 < step && setStep(index + 1)}><span>{step > index + 1 ? <Check size={17} /> : index + 1}</span>{label}</button>)}</div>
          {loadingForm ? <div className="portal-loading" role="status"><CircleNotch className="spin" size={22} />Đang tải hồ sơ...</div> : step === 1 ? <div className="form-content">
            <p className="info-banner slim"><Info size={20} />Thông tin bên dưới được lấy từ hồ sơ UIT. Chỉ tài liệu đã xác minh mới có thể gửi.</p>
            {profile && <section className="form-section"><h2>Thông tin sinh viên <small>được lấy từ hệ thống UIT</small></h2><div className="identity-grid"><span><UserCircle size={27} /><span><small>Họ và tên</small><strong>{profile.fullName}</strong><em>MSSV {profile.studentCode}</em></span></span><span><BookOpenText size={27} /><span><small>Khoa / Ngành</small><strong>{profile.faculty}</strong><em>{profile.major} · Khóa {profile.cohort}</em></span></span><span><FileText size={27} /><span><small>Email UIT</small><strong>{profile.email}</strong><em>Trạng thái: {profile.academicStatus}</em></span></span></div></section>}
            <section className="form-section"><h2>Chọn CV ứng tuyển</h2><p>Phải chọn một CV đã được UIT xác minh.</p><div className="cv-list">{verifiedCvs.length ? verifiedCvs.map((document) => <label className={selectedCv === document.id ? "selected" : ""} key={document.id}><input type="radio" name="cv" checked={selectedCv === document.id} onChange={() => setSelectedCv(document.id)} /><FilePdf size={24} weight="fill" /><span><strong>{document.fileName}</strong><small>Phiên bản {document.version} · {formatBytes(document.fileSizeBytes)}</small></span>{selectedCv === document.id && <i>Đã chọn</i>}</label>) : <div className="portal-error" role="alert"><Warning size={20} />Chưa có CV đã xác minh. Vui lòng liên hệ UIT để cập nhật hồ sơ.</div>}</div></section>
            <section className="form-section"><h2>Tài liệu hỗ trợ <small>không bắt buộc</small></h2><div className="document-list">{supportDocuments.map((document) => { const verified = document.verificationStatus === "VERIFIED"; const checked = selectedSupport.includes(document.id); return <label className={!verified ? "missing document-choice" : "document-choice"} key={document.id}><input type="checkbox" disabled={!verified} checked={checked} onChange={() => setSelectedSupport((current) => checked ? current.filter((id) => id !== document.id) : [...current, document.id])} />{verified ? <CheckCircle size={22} weight="fill" /> : <Warning size={22} weight="fill" />}<FileText size={20} /><span><strong>{document.fileName}</strong><small>{verified ? `Đã xác minh · ${formatBytes(document.fileSizeBytes)}` : "Chưa được xác minh"}</small></span></label>; })}</div></section>
            <label className="consent"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /><ShieldCheck size={25} /><span>Tôi đồng ý để UIT kiểm tra hồ sơ và chuyển các tài liệu đã chọn cho {job.company.name} nếu hồ sơ đủ điều kiện.</span></label>
          </div> : <div className="form-content confirmation-step"><button className="back-link" onClick={() => setStep(1)}><ArrowLeft size={16} />Quay lại hồ sơ</button><span className="confirmation-icon"><ListChecks size={36} /></span><h2>Kiểm tra trước khi gửi</h2><p>Đơn sẽ chuyển sang trạng thái “UIT đang kiểm duyệt”. Doanh nghiệp chưa nhận CV ở bước này.</p><div className="confirm-list"><span><CheckCircle size={20} />Tài khoản {profile?.studentCode} đang hoạt động</span><span><CheckCircle size={20} />Đã chọn {documents.find((document) => document.id === selectedCv)?.fileName}</span><span><CheckCircle size={20} />Có {selectedSupport.length} tài liệu hỗ trợ</span><span><CheckCircle size={20} />Đã đồng ý phạm vi chia sẻ dữ liệu</span></div></div>}
          {formError && <p className="form-error" role="alert"><Warning size={18} />{formError}</p>}
          <footer className="apply-footer"><button className="secondary-button" onClick={() => navigate("jobs")}><ArrowLeft size={18} />Hủy</button><button className="primary-button" disabled={submitting || (step === 1 && !ready)} onClick={() => step === 1 ? setStep(2) : void submitApplication()}>{submitting ? <><CircleNotch className="spin" size={18} />Đang gửi...</> : <>{step === 2 ? "Gửi đơn ứng tuyển" : "Tiếp tục"}<ArrowRight size={18} /></>}</button></footer>
        </section>
        <aside className="apply-summary"><div className="summary-company"><LiveCompanyMark company={job.company} size="lg" /><span><strong>{job.company.name}</strong><small><SealCheck size={15} weight="fill" />Đối tác đã xác thực</small></span></div><h2>{job.title}</h2><div className="summary-meta"><span><MapPin size={18} />{workModeLabels[job.workMode]} · {job.location}</span><span><CalendarBlank size={18} />Hạn ứng tuyển: {formatDate(job.deadline)}</span><span><User size={18} />Số lượng tuyển: {job.positions}</span></div><section><h3>Yêu cầu kỹ năng</h3><div className="skill-list">{job.skills.map((skill) => <span key={skill.id}>{skill.name}</span>)}</div></section><p className="privacy-note boxed"><Info size={20} />UIT kiểm tra hồ sơ trước; chỉ hồ sơ đạt mới được chuyển cho doanh nghiệp.</p></aside>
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
  else if (route === "applications") content = <LiveApplicationsScreen navigate={navigate} targetApplicationId={navigationPayload?.notification?.resourceId} user={user} onLogout={logout} />;
  else if (route === "apply") content = <LiveApplyScreen job={selectedJob} navigate={navigate} user={user} onLogout={logout} />;
  else if (["dashboard", "companies", "profile", "interviews", "internships", "notifications"].includes(route)) content = <StudentExtraScreen route={route} navigate={navigate} navigationPayload={navigationPayload} user={user} onLogout={logout} />;
  else content = <LiveJobsScreen navigate={navigate} user={user} onLogout={logout} initialCompanyId={navigationPayload?.companyId} initialCompanyName={navigationPayload?.companyName} />;
  return (
    <Suspense fallback={<div className="portal-route-loading" role="status"><CircleNotch className="spin" size={24} />Đang tải không gian làm việc...</div>}>
      {content}
    </Suspense>
  );
}
