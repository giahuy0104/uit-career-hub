import { useRef, useState } from "react";
import { Plus } from "@phosphor-icons/react";
import { NotificationInbox } from "./notifications/NotificationInbox.jsx";
import { CompaniesScreen } from "./student/CompaniesScreen.jsx";
import { InternshipScreen } from "./student/InternshipScreen.jsx";
import { InterviewsScreen } from "./student/InterviewsScreen.jsx";
import { NotificationsScreen } from "./student/NotificationsScreen.jsx";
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
import { PartnerCompaniesScreen } from "./uit/PartnerCompaniesScreen.jsx";
import { PlacementScreen } from "./uit/PlacementScreen.jsx";
import { ReportsScreen } from "./uit/ReportsScreen.jsx";
import { TaxonomyScreen } from "./uit/TaxonomyScreen.jsx";
import { taxonomyKinds } from "./uit/taxonomy-view.js";
import { UitInternshipsScreen } from "./uit/UitInternshipsScreen.jsx";
import { UitDashboard } from "./uit/UitDashboard.jsx";
import { ProfileScreen } from "./student/ProfileScreen.jsx";
import { Dialog, DialogActions } from "./student/Dialog.jsx";
import { LiveStudentDashboard } from "./dashboard/LiveDashboards.jsx";
import { CompanyDashboard } from "./company/CompanyDashboard.jsx";
import { WorkspaceShell } from "./shared/WorkspaceShell.jsx";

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
  const [creating, setCreating] = useState(false); // the form behind the page header's button
  const [reportActions, setReportActions] = useState(null); // header slot the report screen fills with its export buttons
  const [taxonomyKind, setTaxonomyKind] = useState("categories");
  const titles = {
    "admin-dashboard": ["Tổng quan vận hành", ""],
    "admin-companies": ["Doanh nghiệp đối tác", "Quản lý hồ sơ đối tác và tài khoản tuyển dụng."],
    "admin-taxonomy": ["Danh mục & kỹ năng", "Nhóm ngành và kỹ năng dùng chung cho tin tuyển dụng và hồ sơ sinh viên."],
    "admin-reports": ["Báo cáo tuyển dụng", "Số liệu hồ sơ ứng tuyển, nhu cầu kỹ năng và dự báo thực tập."],
    "admin-jobs": ["Duyệt tin tuyển dụng", "Kiểm tra nội dung trước khi sinh viên nhìn thấy tin."],
    "admin-documents": ["Xác minh tài liệu", "Sinh viên chỉ nộp đơn được bằng tài liệu đã xác minh."],
    "admin-applications": ["Duyệt hồ sơ sinh viên", "Kiểm tra hồ sơ trước khi chuyển đến doanh nghiệp."],
    "admin-placements": ["Kết quả tuyển dụng", "Xác nhận nơi thực tập và theo dõi đến khi hoàn thành."],
    "admin-internships": ["Quản lý thực tập", "Duyệt kế hoạch và theo dõi nhật ký hằng tuần của sinh viên."],
    "admin-ai": ["Trợ lý AI", "Bật/tắt trợ lý AI và theo dõi số lượt dùng, độ trễ của các chức năng góp ý và tóm tắt."],
    "admin-notifications": ["Thông báo", "Các yêu cầu mới và thay đổi trạng thái cần bộ phận UIT theo dõi."],
  };
  const activeRoute = titles[route] ? route : "admin-dashboard";
  const [title, description] = titles[activeRoute];
  const adds = { "admin-companies": "doanh nghiệp", "admin-taxonomy": taxonomyKinds[taxonomyKind].noun }[activeRoute];
  const action = adds ? <button type="button" className="primary-button" onClick={() => setCreating(true)}><Plus size={18} />Thêm {adds}</button> : activeRoute === "admin-reports" ? <div className="report-actions" ref={setReportActions} /> : null;
  const form = { creating, onCreate: () => setCreating(true), onCreateClosed: () => setCreating(false) };
  return <WorkspaceShell role="admin" route={activeRoute} navigate={navigate} title={title} description={description} actions={action} user={user} onLogout={onLogout}>
    {activeRoute === "admin-dashboard" && <UitDashboard navigate={navigate} />}
    {activeRoute === "admin-companies" && <PartnerCompaniesScreen {...form} />}
    {activeRoute === "admin-taxonomy" && <TaxonomyScreen kind={taxonomyKind} onKind={setTaxonomyKind} {...form} />}
    {activeRoute === "admin-reports" && <ReportsScreen actions={reportActions} />}
    {activeRoute === "admin-jobs" && <JobReviewScreen navigate={navigate} targetJobId={navigationPayload?.notification?.resourceId} />}
    {activeRoute === "admin-documents" && <DocumentReviewScreen navigate={navigate} targetDocumentId={navigationPayload?.notification?.resourceId} />}
    {activeRoute === "admin-applications" && <ApplicationReviewScreen navigate={navigate} targetApplicationId={navigationPayload?.notification?.resourceId} />}
    {activeRoute === "admin-placements" && <PlacementScreen navigate={navigate} targetApplicationId={navigationPayload?.notification?.resourceId} />}
    {activeRoute === "admin-internships" && <UitInternshipsScreen navigate={navigate} notification={navigationPayload?.notification} />}
    {activeRoute === "admin-ai" && <AiSettingsPanel />}
    {activeRoute === "admin-notifications" && <NotificationInbox role="admin" onOpen={(notification, destination) => navigate(destination, { notification })} />}
  </WorkspaceShell>;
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
