import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Briefcase,
  CalendarCheck,
  Check,
  CheckCircle,
  CircleNotch,
  Clock,
  FileText,
  TrendUp,
  UploadSimple,
  UserCheck,
  Warning,
  X,
} from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { companyInitials } from "../shared/company-initials.js";
import { applicationStatusLabels } from "../student/application-view.js";
import { applicationStages } from "./application-stages.js";
import "./student-dashboard.css";

const applicationStatusCopy = {
  UIT_REVIEWING: "UIT đang kiểm duyệt",
  NEEDS_SUPPLEMENT: "Cần bổ sung hồ sơ",
  FORWARDED_TO_COMPANY: "Đã chuyển doanh nghiệp",
  COMPANY_REVIEWING: "Doanh nghiệp đang xem",
  INTERVIEW_INVITED: "Đã mời phỏng vấn",
  OFFER_PENDING_STUDENT: "Chờ phản hồi offer",
  ACCEPTED_PENDING_UIT_CONFIRMATION: "Chờ UIT xác nhận",
  HIRED: "Đã nhận việc",
  NOT_SUITABLE: "Không phù hợp",
  INTERVIEW_FAILED: "Phỏng vấn chưa đạt",
  OFFER_DECLINED: "Đã từ chối offer",
  UIT_REJECTED: "UIT từ chối",
  WITHDRAWN: "Đã rút đơn",
};

const workModeCopy = { ONSITE: "Tại văn phòng", REMOTE: "Từ xa", HYBRID: "Kết hợp" };

function formatDate(value, withTime = false) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  }).format(new Date(value));
}

function MetricCard({ label, value, helper, Icon, tone = "blue" }) {
  return <article className={`metric-card ${tone}`}><span className="metric-icon"><Icon size={22} weight="duotone" /></span><div><small>{label}</small><strong>{value}</strong><p>{helper}</p></div></article>;
}

export function Panel({ title, action, children }) {
  return <section className="portal-panel"><header><h2>{title}</h2>{action}</header>{children}</section>;
}

function Status({ tone = "neutral", children }) {
  return <span className={`portal-status ${tone}`}>{children}</span>;
}

export function Empty({ title, text }) {
  return <div className="empty-hint"><CheckCircle size={30} /><strong>{title}</strong><p>{text}</p></div>;
}

export function useLiveDashboard(path) {
  const { authorizedRequest } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await authorizedRequest(path);
      setData(response.data);
    } catch (requestError) {
      setError(requestError.message || "Không thể tải số liệu dashboard.");
    } finally {
      setLoading(false);
    }
  }, [authorizedRequest, path]);

  useEffect(() => { void load(); }, [load]);
  return { data, loading, error, reload: load };
}

export function DashboardState({ loading, error, reload }) {
  if (loading) return <Panel title="Đang tổng hợp dữ liệu"><div className="portal-loading" role="status"><CircleNotch className="spin" />Đang tải số liệu mới nhất...</div></Panel>;
  if (error) return <Panel title="Chưa tải được dashboard"><div className="portal-error" role="alert"><Warning />{error}<button className="secondary-button small" onClick={reload}>Thử lại</button></div></Panel>;
  return null;
}

const studentTaskKinds = {
  UPCOMING_INTERVIEW: { destination: "interviews", action: "Xem lịch", Icon: CalendarCheck, tone: "info" },
  RESPOND_OFFER: { destination: "applications", action: "Phản hồi", tag: "Cần phản hồi", Icon: UserCheck, tone: "success" },
  SUPPLEMENT_DOCUMENTS: { destination: "profile", action: "Bổ sung", tag: "Cần bổ sung", Icon: UploadSimple, tone: "urgent" },
};

function StudentGreeting({ user, title, text, navigate }) {
  const firstName = user?.displayName?.trim().split(/\s+/).at(-1);
  return <header className="student-dashboard__header">
    <div><h1>Chào {firstName || "bạn"}{title ? `, ${title}` : ""}</h1>{text && <p>{text}</p>}</div>
    <button type="button" className="primary-button" onClick={() => navigate("jobs")}>Tìm việc làm</button>
  </header>;
}

export function LiveStudentDashboard({ navigate, user }) {
  const state = useLiveDashboard("/students/me/dashboard");
  const data = state.data;
  if (!data) return <div className="student-dashboard"><StudentGreeting user={user} navigate={navigate} /><DashboardState {...state} /></div>;

  const { tasks, metrics, latestApplication: latest, opportunities } = data;
  const nextInterview = tasks.filter((task) => task.type === "UPCOMING_INTERVIEW" && task.dueAt).map((task) => task.dueAt).sort()[0];
  const profileCompletion = Math.max(0, Math.min(100, Number(metrics.profileCompleteness) || 0));
  const missing = data.profile.missingItems;

  return <div className="student-dashboard">
    <StudentGreeting
      user={user}
      navigate={navigate}
      title={tasks.length ? `bạn có ${tasks.length} việc cần làm` : "bạn chưa có việc cần xử lý"}
      text={nextInterview ? `Lịch phỏng vấn gần nhất: ${formatDate(nextInterview, true)}.` : tasks.length ? "Xử lý sớm để hồ sơ không bị chậm." : "Khi UIT hoặc doanh nghiệp cần bạn phản hồi, việc đó sẽ hiện ở đây."}
    />
    <div className="student-dashboard__layout">
      <div className="student-dashboard__column">
        {tasks.length > 0 && <Panel title="Việc bạn cần làm">
          <ul className="student-tasks">{tasks.map((task) => {
            const { destination, action, tag, Icon, tone } = studentTaskKinds[task.type] || studentTaskKinds.SUPPLEMENT_DOCUMENTS;
            return <li key={`${task.type}-${task.applicationId}-${task.dueAt || "none"}`}>
              <span className={`student-tasks__icon ${tone}`} aria-hidden="true"><Icon size={22} /></span>
              <div><strong>{task.title}</strong><small>{task.description}</small></div>
              <Status tone={tone}>{task.dueAt ? formatDate(task.dueAt, true) : tag}</Status>
              <button type="button" className="secondary-button" onClick={() => navigate(destination)}>{action}</button>
            </li>;
          })}</ul>
        </Panel>}
        <dl className="student-metrics" aria-label="Chỉ số tổng quan">
          <div><dt>Đơn đang xử lý</dt><dd>{metrics.activeApplications}</dd></div>
          <div><dt>Phỏng vấn sắp tới</dt><dd>{metrics.upcomingInterviews}</dd></div>
          <div><dt>Offer cần phản hồi</dt><dd>{metrics.pendingOffers}</dd></div>
        </dl>
        <Panel title="Cơ hội bạn chưa ứng tuyển" action={<button type="button" className="link-button" onClick={() => navigate("jobs")}>Xem tất cả</button>}>
          {opportunities.length ? <ul className="student-opportunities">{opportunities.map((job) => <li key={job.jobId}>
            <button type="button" onClick={() => navigate("jobs")}>
              <span className="student-opportunities__mark" aria-hidden="true">{companyInitials(job.companyName)}</span>
              <span className="student-opportunities__job"><strong>{job.title}</strong><small>{job.companyName}</small></span>
              <span className="student-opportunities__mode">{workModeCopy[job.workMode] || job.workMode}</span>
              <time dateTime={job.deadline}>Hạn {formatDate(job.deadline)}</time>
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </li>)}</ul> : <Empty title="Bạn đã xem hết cơ hội hiện tại" text="Quay lại sau khi doanh nghiệp đăng tin mới." />}
        </Panel>
      </div>
      <div className="student-dashboard__column">
        <Panel title="Tiến trình gần nhất" action={latest && <button type="button" className="link-button" onClick={() => navigate("applications")}>Xem đơn</button>}>
          {latest ? <div className="student-progress">
            <p>{latest.jobTitle} · {latest.companyName}</p>
            <ol>{applicationStages(latest.status, applicationStatusLabels[latest.status] || latest.status).map(({ label, state: stage }) => <li key={label} className={stage} aria-current={stage === "current" ? "step" : undefined}>
              <span aria-hidden="true">{stage === "done" && <Check size={14} weight="bold" />}{stage === "stopped" && <X size={14} weight="bold" />}</span>
              <div><strong>{label}</strong>{["current", "stopped", "finished"].includes(stage) && <small>Cập nhật {formatDate(latest.lastTransitionAt, true)}</small>}</div>
            </li>)}</ol>
          </div> : <Empty title="Chưa có đơn ứng tuyển" text="Hãy chọn cơ hội phù hợp để bắt đầu." />}
        </Panel>
        <Panel title="Hồ sơ của bạn">
          <div className="student-profile">
            <p><strong>{profileCompletion}%</strong> đã hoàn thiện</p>
            <div className="student-profile__bar" role="progressbar" aria-label="Mức độ hoàn thiện hồ sơ" aria-valuemin="0" aria-valuemax="100" aria-valuenow={profileCompletion}><span style={{ width: `${profileCompletion}%` }} /></div>
            <small>{missing.length ? `Còn thiếu: ${missing.map((item) => item.toLowerCase()).join(", ")}.` : "Hồ sơ đã đủ thông tin để ứng tuyển."}</small>
            <button type="button" className="link-button" onClick={() => navigate("profile")}>{missing.length ? "Hoàn thiện hồ sơ" : "Xem hồ sơ"}</button>
          </div>
        </Panel>
      </div>
    </div>
  </div>;
}

export function LiveAdminDashboard({ navigate }) {
  const state = useLiveDashboard("/uit/dashboard");
  const data = state.data;
  const funnel = useMemo(() => {
    if (!data) return [];
    const labels = {
      UIT_REVIEW: "UIT kiểm duyệt",
      COMPANY_REVIEW: "Doanh nghiệp xử lý",
      INTERVIEW: "Mời phỏng vấn",
      OFFER_OR_HIRED: "Offer / nhận việc",
      CLOSED: "Đã kết thúc",
    };
    const maximum = Math.max(1, ...data.applicationFunnel.map((item) => item.count));
    return data.applicationFunnel.map((item) => ({ ...item, label: labels[item.status] || item.status, width: Math.max(4, Math.round((item.count / maximum) * 100)) }));
  }, [data]);
  if (!data) return <DashboardState {...state} />;

  const queue = data.queues;
  return <>
    <div className="metric-grid four">
      <MetricCard label="Tin chờ duyệt" value={data.metrics.pendingJobReviews} helper={`${queue.jobReviews.overdue} tin quá 24 giờ`} Icon={Briefcase} tone="amber" />
      <MetricCard label="Hồ sơ chờ UIT" value={data.metrics.pendingUitApplications} helper={`${queue.uitApplications.overdue} hồ sơ quá 24 giờ`} Icon={UserCheck} tone="red" />
      <MetricCard label="Chờ doanh nghiệp" value={data.metrics.awaitingCompany} helper="Đang sàng lọc hoặc phỏng vấn" Icon={Clock} tone="purple" />
      <MetricCard label="Đã nhận việc tháng này" value={data.metrics.hiresThisMonth} helper="Đã được UIT xác nhận" Icon={TrendUp} tone="green" />
    </div>
    <div className="portal-two-column wide-left">
      <Panel title="Hàng đợi cần xử lý" action={<button className="link-button" onClick={() => navigate("admin-applications")}>Mở hàng đợi <ArrowRight size={14} /></button>}>
        <div className="admin-queue">
          <button onClick={() => navigate("admin-applications")}><span className="queue-number urgent">{queue.uitApplications.total}</span><div><strong>Hồ sơ sinh viên chờ kiểm duyệt</strong><small>{queue.uitApplications.oldestWaitingHours === null ? "Chưa có hồ sơ chờ" : `Hồ sơ cũ nhất đã chờ ${queue.uitApplications.oldestWaitingHours} giờ`}</small></div><Status tone={queue.uitApplications.overdue ? "urgent" : "success"}>{queue.uitApplications.overdue ? `${queue.uitApplications.overdue} quá hạn` : "Đúng hạn"}</Status><ArrowRight /></button>
          <button onClick={() => navigate("admin-jobs")}><span className="queue-number amber">{queue.jobReviews.total}</span><div><strong>Tin tuyển dụng chờ phê duyệt</strong><small>{queue.jobReviews.companyCount} doanh nghiệp đang chờ phản hồi</small></div><Status tone={queue.jobReviews.overdue ? "warning" : "success"}>{queue.jobReviews.overdue ? `${queue.jobReviews.overdue} quá hạn` : "Đúng hạn"}</Status><ArrowRight /></button>
          <button onClick={() => navigate("admin-placements")}><span className="queue-number blue">{queue.placementConfirmations.total}</span><div><strong>Hồ sơ chờ xác nhận nơi làm việc</strong><small>{queue.placementConfirmations.oldestWaitingHours === null ? "Chưa có hồ sơ chờ" : `Hồ sơ cũ nhất đã chờ ${queue.placementConfirmations.oldestWaitingHours} giờ`}</small></div><Status tone="info">Xác nhận</Status><ArrowRight /></button>
        </div>
      </Panel>
      <Panel title="Mức xử lý hiện tại">
        <div className="donut-summary"><div className="donut" style={{ background: `conic-gradient(var(--blue) 0 ${data.handledToday.completionRate}%, #e5eaf0 ${data.handledToday.completionRate}% 100%)` }}><span>{data.handledToday.completionRate}%</span></div><strong>{data.handledToday.completed} thao tác đã xử lý hôm nay</strong><p>{data.handledToday.incoming} yêu cầu mới phát sinh hôm nay</p></div>
        <div className="mini-bars"><span><i style={{ width: `${Math.min(100, data.handledToday.completionRate)}%` }} />Tiến độ xử lý <b>{data.handledToday.completionRate}%</b></span></div>
      </Panel>
    </div>
    <div className="portal-two-column">
      <Panel title="Ứng tuyển theo trạng thái"><div className="funnel-bars">{funnel.map((item) => <div key={item.status}><span>{item.label}</span><div><i style={{ width: `${item.width}%` }} /></div><strong>{item.count}</strong></div>)}</div></Panel>
      <Panel title="Doanh nghiệp hoạt động"><div className="rank-list">{data.topCompanies.length ? data.topCompanies.map((company, index) => <div key={company.companyId}><span>{index + 1}</span><div><strong>{company.companyName}</strong><small>{company.recruitingJobs} vị trí đang tuyển</small></div><b>{company.applications} hồ sơ</b></div>) : <Empty title="Chưa có dữ liệu" text="Số liệu sẽ xuất hiện khi có tin và đơn ứng tuyển." />}</div></Panel>
    </div>
  </>;
}
