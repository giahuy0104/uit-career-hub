import { useState } from "react";

import { FileRow } from "../company/CandidatesScreen.jsx";
import { formatInterviewTime as formatDateTime } from "../company/candidate-view.js";
import { userInitials } from "../shared/WorkspaceShell.jsx";
import { documentTypeLabels, formatBytes, formatDate } from "../student/labels.js";
import { reviewTiming } from "./application-review-view.js";
import { documentHeading, documentTabs, filterDocuments, groupDocuments } from "./document-review-view.js";
import { RejectDocumentDialog, VerifyDocumentDialog } from "./DocumentReviewDialogs.jsx";
import { CheckSection, useAutoCheck } from "./ProfileReviewAssist.jsx";
import { ReviewQueue } from "./ReviewQueue.jsx";

const typeLabel = (type) => documentTypeLabels[type] || documentTypeLabels.OTHER;

function DocumentDetail({ item: document, openDialog }) {
  const { student, verificationStatus: status } = document;
  const check = useAutoCheck(`/uit/student-documents/${document.id}/check`, "Chưa kiểm tra tự động được tài liệu này.");
  const { title, text } = documentHeading(status, check.data?.checks);
  const pending = status === "PENDING";
  const timing = reviewTiming(document.createdAt);
  const [tag, tone] = pending ? [timing.label, timing.late ? "action" : "ended"] : status === "VERIFIED" ? ["Đã xác minh", "good"] : ["Đã từ chối", "bad"];
  return <>
    <div className="job-detail__head application-head">
      <span className="candidate-mark" aria-hidden="true">{userInitials(student.fullName)}</span>
      <div><h2>{student.fullName}</h2><p>{typeLabel(document.documentType)}, MSSV {student.studentCode}</p></div>
      <span className={`application-tag application-status ${tone}`}>{tag}</span>
    </div>
    <section className="candidate-next">
      <div><h3>{title}</h3><p>{text}</p></div>
      {pending && <footer>
        <button type="button" className="primary-button" onClick={() => openDialog("verify")}>Xác minh hợp lệ</button>
        <button type="button" className="secondary-button danger" onClick={() => openDialog("reject")}>Từ chối</button>
      </footer>}
    </section>
    <section><h3>{pending ? "Tệp cần xem" : "Tệp đã xem"}</h3><ul className="application-files candidate-files"><FileRow name={document.fileName} detail={`PDF, ${formatBytes(document.fileSizeBytes)}`} path={`/uit/student-documents/${document.id}/download`} /></ul></section>
    <CheckSection {...check} loadingText="Đang đọc tài liệu..." okText="Đúng loại tài liệu và có tên sinh viên." privacy="Tệp"
      feature="DOCUMENT_CHECK" subjectId={document.id} question="Kiểm tra này có đúng?" />
    <dl className="candidate-facts">
      <div><dt>Khoa</dt><dd>{student.faculty || "Chưa khai"}</dd></div>
      <div><dt>Ngành</dt><dd>{student.major || "Chưa khai"}</dd></div>
      <div className="wide"><dt>Email</dt><dd>{student.email}</dd></div>
      <div><dt>Ngày tải lên</dt><dd>{formatDateTime(document.createdAt)}</dd></div>
    </dl>
  </>;
}

const copy = {
  unit: "tài liệu",
  search: "Tìm tài liệu",
  placeholder: "Tìm tên, MSSV hoặc tên tệp",
  filterLabel: "Lọc theo loại tài liệu",
  filterAll: "Tất cả loại tài liệu",
  detail: "Chi tiết tài liệu",
  back: "Danh sách tài liệu",
};
const dialogs = { verify: VerifyDocumentDialog, reject: RejectDocumentDialog };
const sinceOf = (document) => document.createdAt;
const filterOf = ({ documentType }) => ({ id: documentType, name: typeLabel(documentType) });
const rowOf = ({ student, documentType, verificationStatus, createdAt }) => ({
  mark: userInitials(student.fullName),
  title: student.fullName,
  text: `${typeLabel(documentType)}, MSSV ${student.studentCode}`,
  note: verificationStatus === "PENDING" ? "" : `Tải lên ${formatDate(createdAt)}`,
});

export function DocumentReviewScreen({ navigate, targetDocumentId = null }) {
  const [status, setStatus] = useState("PENDING");
  const empty = documentTabs.find(([value]) => value === status)[2];
  return <div className="jobs-screen application-review">
    <div className="review-tabs" role="group" aria-label="Trạng thái tài liệu">{documentTabs.map(([value, label]) =>
      <button key={value} type="button" className="secondary-button" aria-pressed={value === status} onClick={() => setStatus(value)}>{label}</button>)}</div>
    <ReviewQueue key={status} endpoint={`/uit/student-documents?status=${status}`} targetId={targetDocumentId} navigate={navigate} copy={{ ...copy, empty }}
      filter={filterDocuments} sinceOf={sinceOf} filterOf={filterOf} groupsOf={(items) => groupDocuments(items, status)} rowOf={rowOf} Detail={DocumentDetail} dialogs={dialogs} />
  </div>;
}
