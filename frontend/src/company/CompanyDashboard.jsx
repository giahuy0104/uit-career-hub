import { ArrowRight } from "@phosphor-icons/react";

import { DashboardState, Empty, Panel, useLiveDashboard } from "../dashboard/LiveDashboards.jsx";
import { userInitials } from "../shared/WorkspaceShell.jsx";
import { candidateStatus, waitingTime } from "./dashboard-view.js";
import "./company-dashboard.css";

function Header({ overdue = 0, onCreateJob }) {
  return <header className="student-dashboard__header">
    <div>
      <h1>{overdue ? `Bạn có ${overdue} hồ sơ chờ quá 48 giờ` : "Tổng quan tuyển dụng"}</h1>
      <p>{overdue ? "Phản hồi sớm để sinh viên không phải đợi lâu." : "Theo dõi tin tuyển dụng và ứng viên UIT chuyển đến."}</p>
    </div>
    <button type="button" className="primary-button" onClick={onCreateJob}>Tạo tin tuyển dụng</button>
  </header>;
}

export function CompanyDashboard({ navigate, onCreateJob }) {
  const state = useLiveDashboard("/companies/me/dashboard");
  const data = state.data;
  if (!data) return <div className="student-dashboard company-overview"><Header onCreateJob={onCreateJob} /><DashboardState {...state} /></div>;

  const { metrics, actionQueue, recentCandidates, jobPerformance } = data;
  const revisions = actionQueue.revisionRequiredJobs;

  return <div className="student-dashboard company-overview">
    <Header overdue={actionQueue.overdueCandidates} onCreateJob={onCreateJob} />
    {revisions > 0 && <section className="company-revision" aria-label="Tin cần sửa">
      <div><strong>UIT yêu cầu sửa {revisions} tin tuyển dụng</strong><span>Sửa và gửi lại để tin được duyệt.</span></div>
      <button type="button" className="secondary-button" onClick={() => navigate("company-jobs")}>Xem tin</button>
    </section>}
    <dl className="student-metrics" aria-label="Chỉ số tuyển dụng">
      <div><dt>Hồ sơ mới từ UIT</dt><dd>{metrics.newCandidates}</dd><dd>{metrics.newCandidates ? "Bạn chưa mở xem" : "Không có hồ sơ mới"}</dd></div>
      <div><dt>Tin đang tuyển</dt><dd>{metrics.recruitingJobs}</dd><dd>{metrics.pendingJobReviews ? `${metrics.pendingJobReviews} tin chờ UIT duyệt` : "Không có tin chờ duyệt"}</dd></div>
      <div><dt>Phỏng vấn tuần này</dt><dd>{metrics.interviewsThisWeek}</dd><dd>Từ thứ 2 đến chủ nhật</dd></div>
      <div><dt>Sinh viên nhận việc</dt><dd>{metrics.hiresThisMonth}</dd><dd>Trong tháng này</dd></div>
    </dl>
    <Panel title="Ứng viên chờ bạn xử lý" action={recentCandidates.length > 0 && <button type="button" className="link-button" onClick={() => navigate("company-candidates")}>Xem tất cả</button>}>
      {recentCandidates.length ? <ul className="company-waiting">{recentCandidates.map((candidate) => {
        const status = candidateStatus[candidate.status];
        const waiting = waitingTime(candidate.lastTransitionAt);
        return <li key={candidate.applicationId}><button type="button" onClick={() => navigate("company-candidates", { notification: { resourceId: candidate.applicationId } })}>
          <span className="company-waiting__mark" aria-hidden="true">{userInitials(candidate.studentName)}</span>
          <span className="company-waiting__name"><strong>{candidate.studentName}</strong><small>{candidate.jobTitle}{candidate.gpa != null && `, GPA ${Number(candidate.gpa).toFixed(2)}`}</small></span>
          <span className={`company-waiting__time ${waiting.late ? "late" : ""}`}>{waiting.label}</span>
          <span className="company-waiting__status"><b className={status?.tone}>{status?.label || candidate.status}</b></span>
          <ArrowRight size={18} aria-hidden="true" />
        </button></li>;
      })}</ul> : <Empty title="Không có ứng viên chờ xử lý" text="UIT kiểm tra hồ sơ trước khi chuyển đến bạn." />}
    </Panel>
    <Panel title="Tin đang tuyển" action={jobPerformance.length > 0 && <button type="button" className="link-button" onClick={() => navigate("company-jobs")}>Quản lý tin</button>}>
      {jobPerformance.length ? <table className="company-performance">
        <thead><tr><th scope="col">Vị trí</th><th scope="col">Ứng tuyển</th><th scope="col">UIT chuyển đến</th><th scope="col">Phỏng vấn</th><th scope="col">Nhận việc</th></tr></thead>
        <tbody>{jobPerformance.map((job) => <tr key={job.jobId}>
          <th scope="row">{job.title}</th>
          <td data-label="Ứng tuyển">{job.applications}</td><td data-label="UIT chuyển đến">{job.forwarded}</td><td data-label="Phỏng vấn">{job.interviews}</td><td data-label="Nhận việc">{job.hires}</td>
        </tr>)}</tbody>
      </table> : <Empty title="Chưa có tin đang tuyển" text="Tin được UIT duyệt sẽ có số liệu ở đây." />}
    </Panel>
  </div>;
}
