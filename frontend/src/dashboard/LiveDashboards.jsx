import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  CalendarCheck,
  Check,
  CheckCircle,
  CircleNotch,
  FileText,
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
