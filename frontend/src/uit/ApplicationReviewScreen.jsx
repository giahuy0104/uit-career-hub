import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, CheckCircle, CircleNotch, MagnifyingGlass, Warning } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { FileRow } from "../company/CandidatesScreen.jsx";
import { formatInterviewTime as formatDateTime } from "../company/candidate-view.js";
import { userInitials } from "../shared/WorkspaceShell.jsx";
import { documentTypeLabels, formatBytes, formatDate } from "../student/labels.js";
import { resolveVisibleSelection } from "../student/list-state.js";
import { ForwardDialog, RejectApplicationDialog, SupplementDialog } from "./ApplicationReviewDialogs.jsx";
import { describeReviewEvent, filterReviews, forwardReadiness, groupReviews, reviewTiming, wasSupplemented } from "./application-review-view.js";
import { ProfileReviewAssist, useProfileReview } from "./ProfileReviewAssist.jsx";
import "./application-review.css";

function ReviewDetail({ application, openDialog }) {
  const { student, job, documents } = application;
  const review = useProfileReview(application.id);
  const { ready, title, text } = forwardReadiness(application, review.data?.available ? review.data.checks : []);
  const timing = reviewTiming(application);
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

export function ApplicationReviewScreen({ navigate, targetApplicationId = null }) {
  const { authorizedRequest } = useAuth();
  const [items, setItems] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false); // only matters on narrow screens
  const [query, setQuery] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadVersion, setReloadVersion] = useState(0);
  const [dialog, setDialog] = useState("");
  const [message, setMessage] = useState("");
  const reload = () => setReloadVersion((value) => value + 1);

  useEffect(() => {
    let active = true;
    setLoading(true);
    authorizedRequest("/uit/applications/review-queue?page=1&pageSize=100").then(({ data }) => {
      if (!active) return;
      setItems(data);
      setLoadError("");
      if (data.some((application) => application.id === targetApplicationId)) {
        setSelectedId(targetApplicationId);
        setDetailOpen(true);
      }
    }).catch((error) => { if (active) setLoadError(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [authorizedRequest, targetApplicationId, reloadVersion]);

  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => setMessage(""), 6000);
    return () => clearTimeout(timer);
  }, [message]);

  const companies = useMemo(() => [...new Map(items.map(({ job }) => [job.company.id, job.company.name]))].sort((left, right) => left[1].localeCompare(right[1], "vi")), [items]);
  const groups = groupReviews(filterReviews(items, query, companyId));
  const selected = resolveVisibleSelection(groups.flatMap((group) => group.items), selectedId);

  const closeDialog = (failed) => {
    setDialog("");
    if (failed) reload(); // a colleague may have handled it already
  };
  const finish = (id, text) => {
    setItems((current) => current.filter((application) => application.id !== id));
    setSelectedId(null);
    setDetailOpen(false);
    setDialog("");
    setMessage(text);
  };
  const dialogProps = { application: selected, onClose: closeDialog, onDone: finish };

  return <div className="jobs-screen applications candidates application-review">
    {message && <div className="toast" role="status"><CheckCircle weight="fill" />{message}</div>}
    {loading ? <div className="jobs-card portal-loading" role="status"><CircleNotch className="spin" size={22} />Đang tải hồ sơ...</div>
      : loadError ? <div className="portal-error" role="alert"><Warning size={21} /><span>{loadError}</span><button type="button" className="secondary-button" onClick={reload}>Thử lại</button></div>
        : !items.length ? <div className="jobs-card empty-state"><strong>Không có hồ sơ nào chờ duyệt</strong><span>Sinh viên nộp đơn hoặc bổ sung hồ sơ thì sẽ hiện ở đây và bạn nhận được thông báo.</span><button type="button" className="secondary-button" onClick={() => navigate("admin-dashboard")}>Về Tổng quan</button></div>
          : <>
            <div className="jobs-search" role="search">
              <label><MagnifyingGlass size={20} /><input type="search" aria-label="Tìm hồ sơ" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm tên, MSSV hoặc vị trí" /></label>
              <select aria-label="Lọc theo doanh nghiệp" value={companyId} onChange={(event) => setCompanyId(event.target.value)}><option value="">Tất cả doanh nghiệp</option>{companies.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>
            </div>
            {!selected ? <div className="jobs-card empty-state"><strong>Không có hồ sơ khớp bộ lọc</strong><span>Đổi từ khóa hoặc doanh nghiệp để xem các hồ sơ khác.</span><button type="button" className="secondary-button" onClick={() => { setQuery(""); setCompanyId(""); }}>Xóa bộ lọc</button></div>
              : <div className="jobs-columns">
                <div className="jobs-column">{groups.map((group) => <section className="jobs-card" key={group.key} aria-label={group.label}>
                  <header><h2>{group.label}</h2><span>{group.items.length} hồ sơ</span></header>
                  <ul>{group.items.map((application) => {
                    const timing = reviewTiming(application);
                    const active = application.id === selected.id;
                    return <li key={application.id}><button type="button" className={`job-row application-row ${active ? "selected" : ""}`} aria-pressed={active} onClick={() => { setSelectedId(application.id); setDetailOpen(true); }}>
                      <span className="candidate-mark" aria-hidden="true">{userInitials(application.student.fullName)}</span>
                      <span className="job-row__main">
                        <strong>{application.student.fullName}</strong>
                        <small>{application.job.title}, {application.job.company.name}</small>
                        <span className="application-row__meta">{wasSupplemented(application) && <span className="application-tag active">Đã bổ sung</span>}<span className={timing.late ? "candidate-late" : ""}>{timing.label}</span></span>
                      </span>
                    </button></li>;
                  })}</ul>
                </section>)}</div>
                <aside className={`job-detail application-detail ${detailOpen ? "open" : ""}`} aria-label="Chi tiết hồ sơ" key={selected.id}>
                  <button type="button" className="job-detail__close" onClick={() => setDetailOpen(false)}><ArrowLeft size={20} />Danh sách hồ sơ</button>
                  <ReviewDetail application={selected} openDialog={(name) => { setMessage(""); setDialog(name); }} />
                </aside>
              </div>}
          </>}
    {selected && dialog === "forward" && <ForwardDialog {...dialogProps} />}
    {selected && dialog === "supplement" && <SupplementDialog {...dialogProps} />}
    {selected && dialog === "reject" && <RejectApplicationDialog {...dialogProps} />}
  </div>;
}
