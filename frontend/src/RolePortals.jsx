import { useEffect, useRef, useState } from "react";
import {
  Buildings,
  CalendarCheck,
  CheckCircle,
  CircleNotch,
  GraduationCap,
  Info,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Warning,
  X,
} from "@phosphor-icons/react";
import { useAuth } from "./auth/AuthContext.jsx";
import {
  AdminCompanyManagement,
  CompanyCreatePartnerModal,
} from "./companies/CompanyManagement.jsx";
import { NotificationInbox } from "./notifications/NotificationInbox.jsx";
import { InternshipPlanWorkspace } from "./internships/InternshipPlanWorkspace.jsx";
import { CompaniesScreen } from "./student/CompaniesScreen.jsx";
import { InternshipScreen } from "./student/InternshipScreen.jsx";
import { InterviewsScreen } from "./student/InterviewsScreen.jsx";
import { NotificationsScreen } from "./student/NotificationsScreen.jsx";
import { AdminReports } from "./reports/AdminReports.jsx";
import { AiSettingsPanel } from "./internships/AiAssistant.jsx";
import { CandidatesScreen } from "./company/CandidatesScreen.jsx";
import { JobReviewScreen } from "./uit/JobReviewScreen.jsx";
import { ApplicationReviewScreen } from "./uit/ApplicationReviewScreen.jsx";
import { DocumentReviewScreen } from "./uit/DocumentReviewScreen.jsx";
import { CompanyInternshipsScreen } from "./company/CompanyInternshipsScreen.jsx";
import { CompanyInterviewsScreen } from "./company/CompanyInterviewsScreen.jsx";
import { CompanyProfileScreen } from "./company/CompanyProfileScreen.jsx";
import { JobPostEditor } from "./company/JobPostEditor.jsx";
import { JobPostsScreen } from "./company/JobPostsScreen.jsx";
import { AdminPlacementLifecycle } from "./placements/AdminPlacementLifecycle.jsx";
import { UitDashboard } from "./uit/UitDashboard.jsx";
import { AdminTaxonomyManagement } from "./taxonomy/TaxonomyManagement.jsx";
import { ProfileScreen } from "./student/ProfileScreen.jsx";
import { Dialog, DialogActions } from "./student/Dialog.jsx";
import { LiveStudentDashboard } from "./dashboard/LiveDashboards.jsx";
import { CompanyDashboard } from "./company/CompanyDashboard.jsx";
import {
  EmptyHint,
  MetricCard,
  Panel,
  Status,
  userInitials,
  WorkspaceShell,
} from "./shared/WorkspaceShell.jsx";

const dateFormatter = new Intl.DateTimeFormat("vi-VN");

function formatDate(value) {
  if (!value) return "—";
  return dateFormatter.format(new Date(`${value.slice(0, 10)}T00:00:00`));
}

function formatSubmitted(value) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(new Date(value));
}

function getApiError(error) {
  return error?.message || "Không thể kết nối đến hệ thống. Vui lòng thử lại.";
}

export function StudentExtraScreen({ route, navigate, navigationPayload, user, onLogout }) {
  const titles = {
    dashboard: ["Tổng quan", "Thông tin quan trọng và bước tiếp theo trong hành trình nghề nghiệp của bạn."],
    companies: ["Doanh nghiệp đối tác", "Các doanh nghiệp UIT đã xác minh và đang hợp tác tuyển dụng."],
    profile: ["Hồ sơ & CV", "CV, giấy tờ và kỹ năng bạn dùng khi ứng tuyển."],
    interviews: ["Lịch phỏng vấn", "Xác nhận lịch hẹn, xem giờ, địa điểm và kết quả."],
    internships: ["Quá trình thực tập", "Nhật ký hằng tuần và kế hoạch thực tập của bạn."],
    notifications: ["Thông báo", "Cập nhật từ UIT và doanh nghiệp về hồ sơ, đơn và thực tập của bạn."],
  };
  const [title, description] = titles[route] || titles.dashboard;
  return (
    <WorkspaceShell role="student" route={route} navigate={navigate} title={title} description={description} user={user} onLogout={onLogout}>
      {route === "dashboard" && <LiveStudentDashboard navigate={navigate} user={user} />}
      {route === "companies" && <CompaniesScreen navigate={navigate} />}
      {route === "profile" && <ProfileScreen />}
      {route === "interviews" && <InterviewsScreen navigate={navigate} />}
      {route === "internships" && <InternshipScreen notification={navigationPayload?.notification} navigate={navigate} />}
      {route === "notifications" && <NotificationsScreen role="student" navigate={navigate} />}
    </WorkspaceShell>
  );
}

export function AdminPortal({ route, navigate, navigationPayload, user, onLogout }) {
  const [modal, setModal] = useState(null);
  const [companiesVersion, setCompaniesVersion] = useState(0);
  const titles = {
    "admin-dashboard": ["Tổng quan vận hành", ""],
    "admin-companies": ["Doanh nghiệp đối tác", "Tạo hồ sơ, cấp tài khoản và quản lý trạng thái hợp tác với UIT."],
    "admin-taxonomy": ["Danh mục ngành nghề & kỹ năng", "Chuẩn hóa dữ liệu dùng cho tin tuyển dụng và giữ nguyên liên kết với dữ liệu lịch sử."],
    "admin-reports": ["Báo cáo tuyển dụng", "Lọc, đối chiếu và xuất dữ liệu hồ sơ theo khoa, ngành, doanh nghiệp và kỳ tuyển dụng."],
    "admin-jobs": ["Duyệt tin tuyển dụng", "Kiểm tra nội dung trước khi sinh viên nhìn thấy tin."],
    "admin-documents": ["Xác minh tài liệu", "Sinh viên chỉ nộp đơn được bằng tài liệu đã xác minh."],
    "admin-applications": ["Duyệt hồ sơ sinh viên", "Kiểm tra hồ sơ trước khi chuyển đến doanh nghiệp."],
    "admin-placements": ["Kết quả tuyển dụng", "Theo dõi từ phỏng vấn đến nhận việc, thực tập và hoàn thành."],
    "admin-internships": ["Quản lý thực tập", "Phê duyệt kế hoạch, theo dõi nhật ký hằng tuần và phát hiện trường hợp quá hạn."],
    "admin-ai": ["Trợ lý AI", "Bật/tắt trợ lý AI và theo dõi số lượt dùng, độ trễ của các chức năng góp ý và tóm tắt."],
    "admin-notifications": ["Thông báo", "Các yêu cầu mới và thay đổi trạng thái cần bộ phận UIT theo dõi."],
  };
  const activeRoute = titles[route] ? route : "admin-dashboard";
  const [title, description] = titles[activeRoute];
  const action = activeRoute === "admin-companies" ? <button className="primary-button" onClick={() => setModal("company")}><UserPlus size={18} />Thêm doanh nghiệp</button> : null;
  return <WorkspaceShell role="admin" route={activeRoute} navigate={navigate} title={title} description={description} actions={action} user={user} onLogout={onLogout}>
    {activeRoute === "admin-dashboard" && <UitDashboard navigate={navigate} />}
    {activeRoute === "admin-companies" && <AdminCompanyManagement refreshKey={companiesVersion} onCreate={() => setModal("company")} />}
    {activeRoute === "admin-taxonomy" && <AdminTaxonomyManagement />}
    {activeRoute === "admin-reports" && <AdminReports />}
    {activeRoute === "admin-jobs" && <JobReviewScreen navigate={navigate} targetJobId={navigationPayload?.notification?.resourceId} />}
    {activeRoute === "admin-documents" && <DocumentReviewScreen navigate={navigate} targetDocumentId={navigationPayload?.notification?.resourceId} />}
    {activeRoute === "admin-applications" && <ApplicationReviewScreen navigate={navigate} targetApplicationId={navigationPayload?.notification?.resourceId} />}
    {activeRoute === "admin-placements" && <><AdminPlacements targetApplicationId={navigationPayload?.notification?.resourceId} /><AdminPlacementLifecycle /></>}
    {activeRoute === "admin-internships" && <InternshipPlanWorkspace role="admin" targetPlacementId={navigationPayload?.notification?.payload?.placementId} />}
    {activeRoute === "admin-ai" && <AiSettingsPanel />}
    {activeRoute === "admin-notifications" && <NotificationInbox role="admin" onOpen={(notification, destination) => navigate(destination, { notification })} />}
    {modal === "company" && <CompanyCreatePartnerModal close={() => setModal(null)} onComplete={() => setCompaniesVersion(value => value + 1)} />}
  </WorkspaceShell>;
}

function PlacementConfirmationModal({ application, busy, error, close, submit }) {
  const [startDate, setStartDate] = useState(application.recruitmentResult?.startDate || "");
  const [note, setNote] = useState("");
  return <div className="modal-backdrop" onMouseDown={() => !busy && close()}><div className="modal portal-modal placement-confirm-modal" role="dialog" aria-modal="true" onMouseDown={event => event.stopPropagation()}><button className="modal-close" aria-label="Đóng" disabled={busy} onClick={close}><X /></button><span className="modal-icon"><GraduationCap /></span><h2>Xác nhận nơi thực tập</h2><p>Xác nhận <strong>{application.student.fullName}</strong> nhận vị trí <strong>{application.job.title}</strong> tại {application.job.company.name}.</p><div className="placement-impact"><Warning /><span><strong>Thao tác ảnh hưởng nhiều đơn</strong><small>Các đơn khác còn hoạt động của sinh viên sẽ tự chuyển sang Đã rút với lý do “Đã chọn nơi thực tập khác”. Lịch phỏng vấn liên quan cũng được hủy.</small></span></div><div className="modal-form"><label><span>Ngày bắt đầu chính thức *</span><input type="date" value={startDate} onChange={event => setStartDate(event.target.value)} /></label><label><span>Ghi chú xác nhận</span><textarea value={note} onChange={event => setNote(event.target.value)} placeholder="Ví dụ: Đã đối chiếu offer và xác nhận với sinh viên..." maxLength={500} /></label></div>{error && <p className="form-error" role="alert"><Warning />{error}</p>}<div className="modal-actions"><button className="secondary-button" disabled={busy} onClick={close}>Hủy</button><button className="primary-button" disabled={busy || !startDate} onClick={() => submit({ startDate, ...(note.trim() ? { note: note.trim() } : {}) })}>{busy ? <CircleNotch className="spin" /> : <CheckCircle />}Xác nhận & đóng đơn khác</button></div></div></div>;
}

function AdminPlacements({ targetApplicationId = null }) {
  const { authorizedRequest } = useAuth();
  const [items, setItems] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [offerDocumentBusy, setOfferDocumentBusy] = useState(false);
  const [offerDocumentError, setOfferDocumentError] = useState("");
  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await authorizedRequest("/uit/applications/placement-queue?page=1&pageSize=100");
      setItems(response.data);
      setSelectedId(current => response.data.some(item => item.id === targetApplicationId)
        ? targetApplicationId
        : response.data.some(item => item.id === current) ? current : response.data[0]?.id || "");
    } catch (requestError) {
      setError(getApiError(requestError));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { void load(); }, [authorizedRequest, targetApplicationId]);
  const selected = items.find(item => item.id === selectedId) || items[0];
  const startSoon = items.filter(item => {
    const date = item.recruitmentResult?.startDate;
    if (!date) return false;
    const days = (new Date(`${date}T00:00:00`).getTime() - Date.now()) / 86_400_000;
    return days >= 0 && days <= 30;
  }).length;
  const overdue = items.filter(item => Date.now() - new Date(item.lastTransitionAt).getTime() > 3 * 86_400_000).length;
  const companies = new Set(items.map(item => item.job.company.id)).size;
  const confirm = async payload => {
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      const response = await authorizedRequest(`/uit/applications/${selected.id}/confirm-placement`, { method: "POST", headers: { "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify(payload) });
      const closedCount = response.data.autoWithdrawnApplicationIds.length;
      setItems(current => current.filter(item => item.id !== selected.id));
      setConfirming(false);
      setMessage(`Đã xác nhận ${selected.student.fullName} nhận việc${closedCount ? ` và tự đóng ${closedCount} đơn khác` : ""}.`);
      window.dispatchEvent(new CustomEvent("uit:placement-updated"));
      window.setTimeout(() => setMessage(""), 4500);
    } catch (requestError) {
      setError(getApiError(requestError));
    } finally {
      setBusy(false);
    }
  };

  const openOfferDocument = async () => {
    if (!selected || offerDocumentBusy) return;
    setOfferDocumentBusy(true);
    setOfferDocumentError("");
    try {
      const response = await authorizedRequest(
        `/uit/applications/${selected.id}/offer-document/download`,
        { method: "POST" },
      );
      window.location.assign(response.data.downloadUrl);
    } catch (requestError) {
      setOfferDocumentError(getApiError(requestError));
    } finally {
      setOfferDocumentBusy(false);
    }
  };

  return <>{message && <div className="toast" role="status"><CheckCircle weight="fill" />{message}</div>}<div className="metric-grid four"><MetricCard label="Chờ UIT xác nhận" value={items.length} helper="Sinh viên đã nhận offer" Icon={UserCheck} tone="green"/><MetricCard label="Bắt đầu trong 30 ngày" value={startSoon} helper="Cần hoàn tất đối chiếu" Icon={CalendarCheck}/><MetricCard label="Doanh nghiệp liên quan" value={companies} helper="Đối tác đang chờ phản hồi" Icon={Buildings} tone="purple"/><MetricCard label="Chờ quá 3 ngày" value={overdue} helper="Cần ưu tiên xử lý" Icon={Warning} tone="amber"/></div>{loading ? <Panel title="Xác nhận nơi thực tập"><div className="portal-loading" role="status"><CircleNotch className="spin" />Đang tải hàng đợi xác nhận...</div></Panel> : error && !selected ? <Panel title="Xác nhận nơi thực tập"><div className="portal-error" role="alert"><Warning />{error}<button className="secondary-button small" onClick={() => void load()}>Thử lại</button></div></Panel> : !selected ? <Panel title="Xác nhận nơi thực tập" action={<Status tone="success">0 cần xử lý</Status>}><EmptyHint title="Đã xử lý hết hàng đợi" text="Hiện không có sinh viên đã nhận offer đang chờ UIT xác nhận." /></Panel> : <div className="review-workspace placement-workspace"><Panel title="Chờ xác nhận" action={<Status tone="warning">{items.length} sinh viên</Status>} className="review-list-panel"><div className="review-filter"><button className="active">Chờ lâu nhất</button><button onClick={() => void load()}>Làm mới</button></div><div className="review-list application-review-list">{items.map(item => <button key={item.id} className={selected.id === item.id ? "selected" : ""} onClick={() => { setSelectedId(item.id); setError(""); setOfferDocumentError(""); }}><div className="candidate-initials">{userInitials(item.student.fullName)}</div><div><strong>{item.student.fullName}</strong><small>{item.student.studentCode} · {item.job.title}</small><p>{item.job.company.name} · Nhận offer {formatSubmitted(item.lastTransitionAt)}</p></div><Status tone="success">Đã nhận offer</Status></button>)}</div></Panel><Panel title="Đối chiếu placement" action={<Status tone="success">Chờ UIT xác nhận</Status>} className="review-detail-panel"><div className="student-review-heading"><div className="large-avatar small">{userInitials(selected.student.fullName)}</div><div><h2>{selected.student.fullName}</h2><p>MSSV {selected.student.studentCode} · {selected.student.faculty}</p><span>Đã nhận offer <strong>{selected.job.title}</strong> tại {selected.job.company.name}</span></div><span className="version-label">Phiên bản {selected.version}</span></div><div className="eligibility-grid placement-offer-grid"><article><small>Quyết định sinh viên</small><strong><CheckCircle />Đã nhận offer</strong></article><article><small>Ngày bắt đầu đề xuất</small><strong>{formatDate(selected.recruitmentResult?.startDate)}</strong></article><article><small>Doanh nghiệp</small><strong>{selected.job.company.name}</strong></article><article><small>Email sinh viên</small><strong>{selected.student.email}</strong></article></div>{selected.recruitmentResult?.offerDocument ? <div className="placement-offer-document"><OfferDocumentCard document={selected.recruitmentResult.offerDocument} startDate={selected.recruitmentResult.startDate} busy={offerDocumentBusy} error={offerDocumentError} onOpen={() => void openOfferDocument()} /></div> : <div className="placement-offer-missing"><Info /><span><strong>Offer không có tệp PDF</strong><small>Doanh nghiệp đã ghi nhận kết quả trực tiếp trên hệ thống. UIT vẫn có thể tiếp tục đối chiếu thông tin.</small></span></div>}<div className="placement-confirmation-card"><ShieldCheck /><span><strong>Đủ điều kiện xác nhận</strong><small>Offer có kết quả PASS và sinh viên đã phản hồi ACCEPTED. Sau khi xác nhận, đơn này thành Đã nhận việc.</small></span></div><div className="placement-impact inline"><Info /><span><strong>Quy tắc nhiều đơn</strong><small>Chỉ bước xác nhận của UIT mới đóng các đơn khác. Mỗi đơn tự đóng đều có history, lý do và thông báo đến doanh nghiệp liên quan.</small></span></div>{error && <p className="review-error" role="alert"><Warning />{error}</p>}<div className="review-actions"><button className="secondary-button" onClick={() => void load()} disabled={busy}>Làm mới dữ liệu</button><button className="primary-button" onClick={() => setConfirming(true)} disabled={busy}><GraduationCap />Xác nhận nơi thực tập</button></div></Panel></div>}{confirming && selected && <PlacementConfirmationModal application={selected} busy={busy} error={error} close={() => { if (!busy) { setConfirming(false); setError(""); } }} submit={payload => void confirm(payload)} />}</>;
}

export function CompanyPortal({ route, navigate, navigationPayload, user, onLogout }) {
  const [editor, setEditor] = useState(null); // { job } while a post is being written
  const [savedPost, setSavedPost] = useState(null); // { id, message } right after a save
  const [leaving, setLeaving] = useState(null); // the navigation waiting for "discard the text?"
  const dirtyRef = useRef(false);
  // Every way out of the form goes through here, so unsaved text is never dropped silently.
  const go = (destination, payload) => {
    if (dirtyRef.current && (editor || destination !== route)) { setLeaving({ destination, payload }); return; }
    setEditor(null);
    setSavedPost(null);
    navigate(destination, payload);
  };
  const openEditor = (job = null) => { navigate("company-jobs"); setEditor({ job }); };
  const titles = {
    "company-dashboard": ["Tổng quan tuyển dụng", "Theo dõi tin tuyển dụng, ứng viên UIT chuyển đến và việc cần xử lý."],
    "company-profile": ["Hồ sơ doanh nghiệp", "Thông tin sinh viên xem trước khi ứng tuyển."],
    "company-jobs": ["Tin tuyển dụng", "Soạn tin, gửi UIT duyệt và theo dõi kết quả."],
    "company-candidates": ["Ứng viên", "Hồ sơ UIT đã kiểm tra và chuyển đến bạn."],
    "company-interviews": ["Lịch phỏng vấn", "Xem lịch hẹn, ghi kết quả và mời ứng viên tiếp theo."],
    "company-internships": ["Sinh viên thực tập", "Xác nhận kế hoạch và nhật ký hằng tuần của sinh viên."],
    "company-notifications": ["Thông báo", "Cập nhật từ UIT và sinh viên về tin tuyển dụng, ứng viên và thực tập."],
  };
  const activeRoute = titles[route] ? route : 'company-dashboard';
  const [title,description]=titles[activeRoute];
  const leaveDialog = leaving && <Dialog title="Bỏ nội dung chưa lưu?" onClose={() => setLeaving(null)}>
    <p>Những gì bạn vừa nhập sẽ mất nếu rời trang này.</p>
    <DialogActions cancel="Ở lại" confirm="Bỏ nội dung" danger onCancel={() => setLeaving(null)} onConfirm={() => { setLeaving(null); setEditor(null); navigate(leaving.destination, leaving.payload); }} />
  </Dialog>;
  if (activeRoute === "company-jobs" && editor) return <WorkspaceShell role="company" route={activeRoute} navigate={go} title={editor.job ? "Sửa tin tuyển dụng" : "Tạo tin tuyển dụng"} back={{ label: "Tin tuyển dụng", onClick: () => go("company-jobs") }} user={user} onLogout={onLogout}>
    <JobPostEditor job={editor.job} dirtyRef={dirtyRef} onDone={(id, message) => { setSavedPost({ id, message }); setEditor(null); window.scrollTo({ top: 0 }); }} />
    {leaveDialog}
  </WorkspaceShell>;
  const action = activeRoute === "company-jobs" ? <button type="button" className="primary-button" onClick={() => openEditor()}>Tạo tin tuyển dụng</button> : null;
  return <WorkspaceShell role="company" route={activeRoute} navigate={go} title={title} description={description} actions={action} user={user} onLogout={onLogout}>
    {activeRoute==='company-dashboard'&&<CompanyDashboard navigate={navigate} onCreateJob={() => openEditor()} />} {activeRoute==='company-profile'&&<CompanyProfileScreen dirtyRef={dirtyRef} />} {activeRoute==='company-jobs'&&<JobPostsScreen navigate={go} onEdit={openEditor} targetJobId={savedPost?.id || navigationPayload?.notification?.resourceId} notice={savedPost?.message}/>} {activeRoute==='company-candidates'&&<CandidatesScreen navigate={navigate} targetApplicationId={navigationPayload?.notification?.resourceId} initialJobId={navigationPayload?.jobId}/>} {activeRoute==='company-interviews'&&<CompanyInterviewsScreen navigate={navigate}/>} {activeRoute==='company-internships'&&<CompanyInternshipsScreen navigate={navigate} notification={navigationPayload?.notification}/>} {activeRoute==='company-notifications'&&<NotificationsScreen role="company" navigate={go}/>}
    {leaveDialog}
  </WorkspaceShell>;
}
