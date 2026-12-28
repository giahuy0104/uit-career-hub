import { useEffect, useState } from "react";

import { useAuth } from "../auth/AuthContext.jsx";
import { FileRow } from "../company/CandidatesScreen.jsx";
import { formatInterviewTime as formatDateTime } from "../company/candidate-view.js";
import { AiEvaluationSummary } from "../placements/AiEvaluationSummary.jsx";
import { userInitials } from "../shared/WorkspaceShell.jsx";
import { formatBytes, formatDate } from "../student/labels.js";
import { CompletePlacementDialog, ConfirmPlacementDialog, StartPlacementDialog } from "./PlacementDialogs.jsx";
import { ReviewQueue } from "./ReviewQueue.jsx";
import { acceptedTiming, describePlacementEvent, filterPlacements, groupPlacements, placementHeading, placementTabs } from "./placement-view.js";

function DetailHead({ student, tag, tone }) {
  return <div className="job-detail__head application-head">
    <span className="candidate-mark" aria-hidden="true">{userInitials(student.fullName)}</span>
    <div><h2>{student.fullName}</h2><p>MSSV {student.studentCode}</p></div>
    <span className={`application-tag application-status ${tone}`}>{tag}</span>
  </div>;
}

function Facts({ student, job, dates }) {
  return <dl className="candidate-facts">
    <div><dt>Vị trí</dt><dd>{job.title}</dd></div>
    <div><dt>Doanh nghiệp</dt><dd>{job.company.name}</dd></div>
    {dates.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    <div className="wide"><dt>Email</dt><dd>{student.email}</dd></div>
    <div><dt>Ngành</dt><dd>{student.major || "Chưa khai"}</dd></div>
  </dl>;
}

function PendingDetail({ item: application, openDialog }) {
  const { student, job, recruitmentResult, lastTransitionAt } = application;
  const offer = recruitmentResult?.offerDocument;
  const timing = acceptedTiming(lastTransitionAt);
  return <>
    <DetailHead student={student} tag={timing.label} tone={timing.late ? "action" : "ended"} />
    <section className="candidate-next">
      <div><h3>Sinh viên đã nhận lời, chờ UIT xác nhận</h3><p>Xác nhận xong, các đơn khác còn mở của sinh viên sẽ tự đóng.</p></div>
      <footer><button type="button" className="primary-button" onClick={() => openDialog("confirm")}>Xác nhận nơi thực tập</button></footer>
    </section>
    <Facts student={student} job={job} dates={[
      ["Ngày bắt đầu đề xuất", recruitmentResult?.startDate ? formatDate(recruitmentResult.startDate) : "Chưa có"],
      ["Ngày nhận lời", formatDateTime(lastTransitionAt)],
    ]} />
    <section><h3>Thư mời của doanh nghiệp</h3>{offer
      ? <ul className="application-files candidate-files"><FileRow name={offer.fileName} detail={offer.fileSizeBytes ? `PDF, ${formatBytes(offer.fileSizeBytes)}` : "PDF"} path={`/uit/applications/${application.id}/offer-document/download`} /></ul>
      : <p>Doanh nghiệp không đính kèm tệp. Bạn vẫn xác nhận được theo thông tin ở trên.</p>}</section>
  </>;
}

function Evaluation({ title, evaluation, side }) {
  if (!evaluation) return <article className="review-evaluation"><h4>{title}</h4><small>Chưa gửi phiếu</small></article>;
  return <article className="review-evaluation" data-testid={`admin-evaluation-${side}`}>
    <header><h4>{title}</h4><strong>{evaluation.overallRating}/5</strong></header>
    <small>{evaluation.submittedBy.name}, {formatDate(evaluation.submittedAt)}</small>
    <p>{evaluation.strengths}</p>
    {evaluation.improvements && <p><b>Cần cải thiện:</b> {evaluation.improvements}</p>}
    <p>{side === "company" ? "Doanh nghiệp" : "Sinh viên"} {evaluation.recommendation ? "" : "không "}khuyến nghị {side === "company" ? "sinh viên này" : "nơi thực tập này"}.</p>
  </article>;
}

const statusTags = { HIRED: ["Chờ bắt đầu", "ended"], STARTED: ["Đang thực tập", "good"], COMPLETED: ["Đã hoàn thành", "good"] };
const actions = { START: ["start", "Ghi nhận bắt đầu"], COMPLETE: ["complete", "Ghi nhận hoàn thành"] };

function PlacementDetail({ item: placement, openDialog }) {
  const { student, job, status, evaluations } = placement;
  const { title, text } = placementHeading(placement);
  const [tag, tone] = statusTags[status] || [status, "ended"];
  const available = placement.availableActions.filter((action) => actions[action]);
  return <>
    <DetailHead student={student} tag={tag} tone={tone} />
    <section className="candidate-next">
      <div><h3>{title}</h3><p>{text}</p></div>
      {available.length > 0 && <footer>{available.map((action) => <button key={action} type="button" className="primary-button" onClick={() => openDialog(actions[action][0])}>{actions[action][1]}</button>)}</footer>}
    </section>
    <Facts student={student} job={job} dates={status === "HIRED"
      ? [["Dự kiến bắt đầu", formatDate(placement.expectedStartDate)], ["Ngày UIT xác nhận", formatDate(placement.hiredAt)]]
      : [["Ngày bắt đầu", formatDate(placement.actualStartDate || placement.expectedStartDate)], ["Ngày hoàn thành", placement.completedDate ? formatDate(placement.completedDate) : "Chưa có"]]} />
    {status === "COMPLETED" && <section><h3>Phiếu đánh giá cuối kỳ</h3>
      <div className="review-evaluations">
        <Evaluation title="Doanh nghiệp đánh giá sinh viên" evaluation={evaluations?.company} side="company" />
        <Evaluation title="Sinh viên đánh giá kỳ thực tập" evaluation={evaluations?.student} side="student" />
      </div>
      {(evaluations?.company || evaluations?.student) && <AiEvaluationSummary placementId={placement.id} evaluationsKey={`${evaluations.company?.id || ""}:${evaluations.student?.id || ""}`} />}
    </section>}
    <section><h3>Lịch sử</h3><ol className="application-history">{placement.history.slice().reverse().map((event) => {
      const { label, date, actor } = describePlacementEvent(event);
      return <li key={event.toStatus}><strong>{label}</strong><small>{formatDate(date)}, {actor} ghi nhận</small>{event.note && <p>{event.note}</p>}</li>;
    })}</ol></section>
  </>;
}

const copy = {
  unit: "sinh viên",
  search: "Tìm sinh viên",
  placeholder: "Tìm tên, MSSV hoặc vị trí",
  filterLabel: "Lọc theo doanh nghiệp",
  filterAll: "Tất cả doanh nghiệp",
  detail: "Chi tiết sinh viên",
  back: "Danh sách sinh viên",
};
const dialogs = { confirm: ConfirmPlacementDialog, start: StartPlacementDialog, complete: CompletePlacementDialog };
const sinceOf = (item) => item.lastTransitionAt;
const filterOf = ({ job }) => job.company;
const rowNote = (item) => {
  if (item.lastTransitionAt) return acceptedTiming(item.lastTransitionAt);
  if (item.status === "HIRED") return { label: `Dự kiến bắt đầu ${formatDate(item.expectedStartDate)}` };
  return { label: item.status === "COMPLETED" ? `Hoàn thành ${formatDate(item.completedDate)}` : `Bắt đầu ${formatDate(item.actualStartDate)}` };
};
const rowOf = (item) => ({ mark: userInitials(item.student.fullName), title: item.student.fullName, text: `${item.job.title}, ${item.job.company.name}`, timing: rowNote(item) });

/** From the student's yes to the end of the internship, one tab per stage. */
export function PlacementScreen({ navigate, targetApplicationId = null }) {
  const { authorizedRequest } = useAuth();
  const [stage, setStage] = useState("PENDING");
  const [counts, setCounts] = useState({});
  const [decided, setDecided] = useState(0);
  const pending = stage === "PENDING";

  useEffect(() => {
    let active = true;
    Promise.all([authorizedRequest("/uit/applications/placement-queue?page=1&pageSize=1"), authorizedRequest("/uit/placements?page=1&pageSize=1")])
      .then(([queue, { summary }]) => { if (active) setCounts({ PENDING: queue.meta.totalItems, HIRED: summary.HIRED, STARTED: summary.STARTED }); })
      .catch(() => {}); // the tabs work without their numbers
    return () => { active = false; };
  }, [authorizedRequest, decided]);

  return <div className="jobs-screen application-review">
    <div className="review-tabs" role="group" aria-label="Giai đoạn">{placementTabs.map(([value, label]) =>
      <button key={value} type="button" className="secondary-button" aria-pressed={value === stage} onClick={() => setStage(value)}>{label}{counts[value] ? ` (${counts[value]})` : ""}</button>)}</div>
    <ReviewQueue key={stage} endpoint={pending ? "/uit/applications/placement-queue" : `/uit/placements?status=${stage}`} targetId={pending ? targetApplicationId : null} navigate={navigate}
      copy={{ ...copy, empty: placementTabs.find(([value]) => value === stage)[2] }} filter={filterPlacements} sinceOf={sinceOf} filterOf={filterOf}
      groupsOf={(items) => groupPlacements(items, stage)} rowOf={rowOf} Detail={pending ? PendingDetail : PlacementDetail} dialogs={dialogs} onDecided={() => setDecided((value) => value + 1)} />
  </div>;
}
