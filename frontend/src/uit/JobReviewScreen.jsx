import { formatInterviewTime as formatDateTime } from "../company/candidate-view.js";
import { companyInitials } from "../shared/company-initials.js";
import { opportunityLabels } from "../student/labels.js";
import { reviewTiming } from "./application-review-view.js";
import { approvalReadiness, filterJobReviews, jobFacts } from "./job-review-view.js";
import { JobReviewAssist, useJobChecks } from "./JobReviewAssist.jsx";
import { ApproveJobDialog, RejectJobDialog, ReviseJobDialog } from "./JobReviewDialogs.jsx";
import { ReviewQueue } from "./ReviewQueue.jsx";

function JobDetail({ item: job, openDialog }) {
  const checks = useJobChecks(job.id);
  const { ready, title, text } = approvalReadiness(job, checks.items);
  const timing = reviewTiming(job.submittedAt);
  return <>
    <div className="job-detail__head application-head">
      <span className="candidate-mark square" aria-hidden="true">{companyInitials(job.company.name)}</span>
      <div><h2>{job.title}</h2><p>{job.company.name}</p></div>
      <span className={`application-tag application-status ${timing.late ? "action" : "ended"}`}>{timing.label}</span>
    </div>
    <section className="candidate-next">
      <div><h3>{title}</h3><p>{text}</p></div>
      <footer>
        <button type="button" className="primary-button" disabled={!ready} onClick={() => openDialog("approve")}>Duyệt và đăng tin</button>
        <button type="button" className="secondary-button" onClick={() => openDialog("revise")}>Yêu cầu chỉnh sửa</button>
        <button type="button" className="secondary-button danger" onClick={() => openDialog("reject")}>Từ chối</button>
      </footer>
    </section>
    {job.latestReview && <section className="review-last"><h3>Lần trước UIT yêu cầu sửa</h3><p>{job.latestReview.note}</p><small>{formatDateTime(job.latestReview.createdAt)}</small></section>}
    <dl className="candidate-facts">{jobFacts(job).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <JobReviewAssist jobId={job.id} {...checks} />
    <section><h3>Mô tả công việc</h3><p>{job.description}</p></section>
    <section><h3>Yêu cầu</h3><p>{job.requirements}</p></section>
    {job.benefits && <section><h3>Quyền lợi</h3><p>{job.benefits}</p></section>}
    <section><h3>Kỹ năng yêu cầu</h3>{job.skills.length ? <div className="job-tags">{job.skills.map((skill) => <span key={skill.id} className="job-tag">{skill.name}</span>)}</div> : <p>Chưa gắn kỹ năng.</p>}</section>
    <section><h3>Nhóm ngành</h3><p>{job.categories.map((category) => category.name).join(", ") || "Chưa chọn nhóm ngành."}</p></section>
  </>;
}

const copy = {
  filterLabel: "Lọc theo doanh nghiệp",
  filterAll: "Tất cả doanh nghiệp",
  unit: "tin",
  squareMark: true,
  search: "Tìm tin tuyển dụng",
  placeholder: "Tìm vị trí hoặc doanh nghiệp",
  detail: "Chi tiết tin",
  back: "Danh sách tin",
  empty: ["Không có tin nào chờ duyệt", "Doanh nghiệp gửi tin mới hoặc sửa tin thì sẽ hiện ở đây và bạn nhận được thông báo."],
};
const dialogs = { approve: ApproveJobDialog, revise: ReviseJobDialog, reject: RejectJobDialog };
const sinceOf = (job) => job.submittedAt;
const filterOf = (job) => job.company;
const rowOf = (job) => ({
  mark: companyInitials(job.company.name),
  title: job.title,
  text: `${job.company.name}, ${opportunityLabels[job.opportunityType] || job.opportunityType}`,
  tag: job.latestReview ? "Đã sửa lại" : "",
});

export function JobReviewScreen({ navigate, targetJobId = null }) {
  return <ReviewQueue endpoint="/uit/jobs/review-queue" targetId={targetJobId} navigate={navigate} copy={copy}
    filter={filterJobReviews} sinceOf={sinceOf} filterOf={filterOf} rowOf={rowOf} Detail={JobDetail} dialogs={dialogs} />;
}
