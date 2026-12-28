import { FileRow } from "../company/CandidatesScreen.jsx";
import { formatInterviewTime as formatDateTime } from "../company/candidate-view.js";
import { userInitials } from "../shared/WorkspaceShell.jsx";
import { documentTypeLabels, formatBytes, formatDate } from "../student/labels.js";
import { ForwardDialog, RejectApplicationDialog, SupplementDialog } from "./ApplicationReviewDialogs.jsx";
import { describeReviewEvent, filterReviews, forwardReadiness, reviewTiming, wasSupplemented } from "./application-review-view.js";
import { ProfileReviewAssist, useProfileReview } from "./ProfileReviewAssist.jsx";
import { ReviewQueue } from "./ReviewQueue.jsx";

function ApplicationDetail({ item: application, openDialog }) {
  const { student, job, documents } = application;
  const review = useProfileReview(application.id);
  const { ready, title, text } = forwardReadiness(application, review.data?.available ? review.data.checks : []);
  const timing = reviewTiming(application.lastTransitionAt);
  const facts = [
    ["Vị trí", job.title],
    ["Doanh nghiệp", job.company.name],
    ["Ngành", [student.major, student.cohort && `khóa ${student.cohort}`].filter(Boolean).join(", ") || "Chưa có"],
    ["GPA", student.gpa == null ? "Chưa có" : `${Number(student.gpa).toFixed(2)} / 4.0`],
    ["Email", student.email],
    ["Ngày nộp", formatDate(application.submittedAt)],
  ];
  return <>
    <div className="job-detail__head application-head">
      <span className="candidate-mark" aria-hidden="true">{userInitials(student.fullName)}</span>
      <div><h2>{student.fullName}</h2><p>{student.studentCode}{student.faculty && `, ${student.faculty}`}</p></div>
      <span className={`application-tag application-status ${timing.late ? "action" : "ended"}`}>{timing.label}</span>
    </div>
    <section className="candidate-next">
      <div><h3>{title}</h3><p>{text}</p></div>
      <footer>
        <button type="button" className="primary-button" disabled={!ready} onClick={() => openDialog("forward")}>Duyệt và chuyển</button>
        <button type="button" className="secondary-button" onClick={() => openDialog("supplement")}>Yêu cầu bổ sung</button>
        <button type="button" className="secondary-button danger" onClick={() => openDialog("reject")}>Từ chối</button>
      </footer>
    </section>
    <dl className="candidate-facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <ProfileReviewAssist applicationId={application.id} {...review} />
    <section><h3>Tài liệu đã nộp</h3>{documents.length
      ? <ul className="application-files candidate-files">{documents.map((document) => <FileRow key={document.id} name={document.fileName} detail={`${documentTypeLabels[document.documentType] || documentTypeLabels.OTHER}, ${formatBytes(document.fileSizeBytes)}`} path={`/uit/applications/${application.id}/documents/${document.id}/download`} />)}</ul>
      : <p>Đơn này không có tài liệu nào.</p>}</section>
    <section><h3>Lịch sử xử lý</h3><ol className="application-history">{application.timeline.slice().reverse().map((event, index) => <li key={`${event.createdAt}-${index}`}><strong>{describeReviewEvent(event)}</strong><small>{formatDateTime(event.createdAt)}</small>{event.note && <p>{event.note}</p>}</li>)}</ol></section>
  </>;
}

const copy = {
  filterLabel: "Lọc theo doanh nghiệp",
  filterAll: "Tất cả doanh nghiệp",
  unit: "hồ sơ",
  search: "Tìm hồ sơ",
  placeholder: "Tìm tên, MSSV hoặc vị trí",
  detail: "Chi tiết hồ sơ",
  back: "Danh sách hồ sơ",
  empty: ["Không có hồ sơ nào chờ duyệt", "Sinh viên nộp đơn hoặc bổ sung hồ sơ thì sẽ hiện ở đây và bạn nhận được thông báo."],
};
const dialogs = { forward: ForwardDialog, supplement: SupplementDialog, reject: RejectApplicationDialog };
const sinceOf = (application) => application.lastTransitionAt;
const filterOf = (application) => application.job.company;
const rowOf = (application) => ({
  mark: userInitials(application.student.fullName),
  title: application.student.fullName,
  text: `${application.job.title}, ${application.job.company.name}`,
  tag: wasSupplemented(application) ? "Đã bổ sung" : "",
});

export function ApplicationReviewScreen({ navigate, targetApplicationId = null }) {
  return <ReviewQueue endpoint="/uit/applications/review-queue" targetId={targetApplicationId} navigate={navigate} copy={copy}
    filter={filterReviews} sinceOf={sinceOf} filterOf={filterOf} rowOf={rowOf} Detail={ApplicationDetail} dialogs={dialogs} />;
}
