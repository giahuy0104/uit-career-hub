import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, CheckCircle, CircleNotch, FileText, MagnifyingGlass, Warning } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { InternshipEvaluationPanel } from "../placements/InternshipEvaluationPanel.jsx";
import { userInitials } from "../shared/WorkspaceShell.jsx";
import { documentTypeLabels, formatBytes, formatDate } from "../student/labels.js";
import { resolveVisibleSelection } from "../student/list-state.js";
import { ApplicantFitDetail, ApplicantFitNote, useApplicantRanking } from "./ApplicantFit.jsx";
import { CompanyOfferDialog, InterviewDialog, RejectDialog } from "./CandidateDialogs.jsx";
import { candidateLabels, candidateTiming, describeCandidateEvent, filterCandidates, formatInterviewTime, groupCandidates, interviewModes } from "./candidate-view.js";
import { InterviewQuestions } from "./InterviewQuestions.jsx";
import "../student/jobs.css";
import "../student/applications.css";
import "../student/internship.css";
import "./candidates.css";

function StatusTag({ status, className = "" }) {
  const [label, tone] = candidateLabels[status] || [status, "ended"];
  return <span className={`application-tag ${tone} ${className}`}>{label}</span>;
}

/** A private file: the API hands out a short-lived link for each click. */
export function FileRow({ name, detail, path }) {
  const { authorizedRequest } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const open = async () => {
    setBusy(true);
    setError("");
    try {
      const response = await authorizedRequest(path, { method: "POST" });
      window.location.assign(response.data.downloadUrl);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };
  return <li>
    <FileText size={20} />
    <div><strong>{name}</strong><small>{detail}</small>{error && <small className="candidate-file-error" role="alert">{error}</small>}</div>
    <button type="button" className="link-button" aria-label={`Mở ${name}`} disabled={busy} onClick={() => void open()}>{busy ? <CircleNotch className="spin" size={18} /> : "Mở"}</button>
  </li>;
}

/** What the company has to do next, with the buttons for it. */
function NextStep({ application, interview, busy, onStart, openDialog }) {
  const { status } = application;
  if (status === "FORWARDED_TO_COMPANY" || status === "COMPANY_REVIEWING") {
    const { label, late } = candidateTiming(application);
    const isNew = status === "FORWARDED_TO_COMPANY";
    return <section className="candidate-next">
      <div><h3>{isNew ? "Hồ sơ mới từ UIT" : "Sinh viên đang chờ phản hồi"}</h3><p>{isNew ? "Bắt đầu xem để sinh viên biết hồ sơ đang được xử lý." : late ? `Đã ${label.replace("Chờ ", "")} kể từ lần cập nhật cuối.` : "Mời phỏng vấn hoặc báo kết quả cho sinh viên."}</p></div>
      <footer>{isNew
        ? <button type="button" className="primary-button" disabled={busy} onClick={onStart}>{busy && <CircleNotch className="spin" size={18} />}Bắt đầu xem</button>
        : <><button type="button" className="primary-button" onClick={() => openDialog("interview")}>Mời phỏng vấn</button><button type="button" className="secondary-button danger" onClick={() => openDialog("reject")}>Không phù hợp</button></>}</footer>
    </section>;
  }
  if (status === "INTERVIEW_INVITED") {
    const past = interview && new Date(interview.scheduledAt).getTime() <= Date.now();
    return <section className="candidate-next">
      <div><h3>{past ? "Đã qua giờ phỏng vấn" : "Đã hẹn phỏng vấn"}</h3><p>{interview ? `${formatInterviewTime(interview.scheduledAt)}, ${interviewModes[interview.mode] || interview.mode} với ${interview.interviewerName}.` : "Ghi kết quả sau buổi phỏng vấn."}</p></div>
      <footer><button type="button" className="primary-button" onClick={() => openDialog("offer")}>Đạt, gửi offer</button><button type="button" className="secondary-button danger" onClick={() => openDialog("fail")}>Chưa đạt</button></footer>
    </section>;
  }
  return null;
}

function CandidateDetail({ application, interview, fit, modelVersion, busy, onStart, openDialog }) {
  const { student, job, status, documents, recruitmentResult } = application;
  const offer = recruitmentResult?.outcome === "PASS" ? recruitmentResult : null;
  const base = `/companies/me/applications/${application.id}`;
  return <>
    <div className="job-detail__head application-head">
      <span className="candidate-mark" aria-hidden="true">{userInitials(student.fullName)}</span>
      <div><h2>{student.fullName}</h2><p>{student.studentCode}{student.major && `, ${student.major}`}</p></div>
      <StatusTag status={status} className="application-status" />
    </div>
    <NextStep application={application} interview={interview} busy={busy} onStart={onStart} openDialog={openDialog} />
    {fit && <ApplicantFitDetail fit={fit} modelVersion={modelVersion} />}
    <dl className="candidate-facts">
      <div><dt>Vị trí</dt><dd>{job.title}</dd></div>
      <div><dt>GPA</dt><dd>{student.gpa == null ? "Chưa có" : `${Number(student.gpa).toFixed(2)} / 4.0`}</dd></div>
      <div><dt>Email</dt><dd>{student.email}</dd></div>
      <div><dt>Ngày nộp</dt><dd>{formatDate(application.submittedAt)}</dd></div>
    </dl>
    {offer && <section><h3>Offer đã gửi</h3><p>Bắt đầu dự kiến {formatDate(offer.startDate)}{offer.offerDocument ? "." : ", không kèm tệp."}</p>
      {offer.offerDocument && <ul className="application-files candidate-files"><FileRow name={offer.offerDocument.fileName} detail={`Tệp offer, ${formatBytes(offer.offerDocument.fileSizeBytes)}`} path={`${base}/offer-document/download`} /></ul>}</section>}
    {status === "HIRED" && <InternshipEvaluationPanel role="company" applicationId={application.id} />}
    <section><h3>Hồ sơ UIT đã kiểm tra</h3>{documents.length
      ? <ul className="application-files candidate-files">{documents.map((document) => <FileRow key={document.id} name={document.fileName} detail={`${documentTypeLabels[document.documentType] || documentTypeLabels.OTHER}, ${formatBytes(document.fileSizeBytes)}`} path={`${base}/documents/${document.id}/download`} />)}</ul>
      : <p>Đơn này không có tài liệu nào.</p>}</section>
    {["COMPANY_REVIEWING", "INTERVIEW_INVITED"].includes(status) && <InterviewQuestions applicationId={application.id} />}
    <section><h3>Lịch sử xử lý</h3><ol className="application-history">{application.timeline.slice().reverse().map((event, index) => <li key={`${event.createdAt}-${index}`}><strong>{describeCandidateEvent(event)}</strong><small>{formatDate(event.createdAt)}</small>{event.note && <p>{event.note}</p>}</li>)}</ol></section>
  </>;
}

export function CandidatesScreen({ navigate, targetApplicationId = null, initialJobId = "" }) {
  const { authorizedRequest, user } = useAuth();
  const [items, setItems] = useState([]);
  const [interviews, setInterviews] = useState(new Map());
  const [selectedId, setSelectedId] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false); // only matters on narrow screens
  const [query, setQuery] = useState("");
  const [jobId, setJobId] = useState(initialJobId);
  const [fitOn, setFitOn] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadVersion, setReloadVersion] = useState(0);
  const [dialog, setDialog] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const fit = useApplicantRanking(jobId, fitOn);

  const fetchAll = async () => {
    const [candidates, schedule] = await Promise.all([
      authorizedRequest("/companies/me/candidates?page=1&pageSize=100"),
      authorizedRequest("/companies/me/interviews?page=1&pageSize=100&scope=all").catch(() => ({ data: [] })), // the times are extra; the list works without them
    ]);
    const latest = new Map();
    for (const interview of schedule.data) {
      const known = latest.get(interview.applicationId);
      if (interview.status !== "CANCELLED" && (!known || known.scheduledAt < interview.scheduledAt)) latest.set(interview.applicationId, interview);
    }
    return { candidates: candidates.data, latest };
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchAll().then(({ candidates, latest }) => {
      if (!active) return;
      setItems(candidates);
      setInterviews(latest);
      setLoadError("");
      if (candidates.some((application) => application.id === targetApplicationId)) {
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

  const jobs = useMemo(() => [...new Map(items.map((item) => [item.job.id, item.job.title]))].sort((left, right) => left[1].localeCompare(right[1], "vi")), [items]);
  const groups = groupCandidates(filterCandidates(items, query, jobId), new Map([...fit.byApplication].map(([id, { rank }]) => [id, rank])));
  const selected = resolveVisibleSelection(groups.flatMap((group) => group.items), selectedId);

  const select = (id) => {
    setSelectedId(id);
    setDetailOpen(true);
    setActionError("");
  };
  const finish = (updated, text) => {
    setItems((current) => current.map((application) => application.id === updated.id ? updated : application));
    setSelectedId(updated.id); // the application may move to another group
    setDialog("");
    setMessage(text);
  };
  const startReview = async () => {
    setBusy(true);
    setActionError("");
    try {
      const response = await authorizedRequest(`/companies/me/applications/${selected.id}/start-review`, { method: "POST", headers: { "Idempotency-Key": crypto.randomUUID() } });
      finish(response.data, "Đã bắt đầu xem hồ sơ.");
    } catch (error) {
      setActionError(error.message);
    } finally {
      setBusy(false);
    }
  };
  // Inviting answers with the interview, not the application, so the list is read again.
  const invited = async (text) => {
    const id = selected.id;
    try {
      const { candidates, latest } = await fetchAll();
      setItems(candidates);
      setInterviews(latest);
    } catch {
      setReloadVersion((value) => value + 1); // the invitation is already sent: show the load error, not a failed dialog
    }
    setSelectedId(id);
    setDialog("");
    setMessage(text);
  };
  const dialogProps = { application: selected, onClose: () => setDialog(""), onDone: finish };

  return <div className="jobs-screen applications candidates">
    {message && <div className="toast" role="status"><CheckCircle weight="fill" />{message}</div>}
    {loading ? <div className="jobs-card portal-loading" role="status"><CircleNotch className="spin" size={22} />Đang tải ứng viên...</div>
      : loadError ? <div className="portal-error" role="alert"><Warning size={21} /><span>{loadError}</span><button type="button" className="secondary-button" onClick={() => setReloadVersion((value) => value + 1)}>Thử lại</button></div>
        : !items.length ? <div className="jobs-card empty-state"><strong>Chưa có ứng viên nào</strong><span>UIT kiểm tra hồ sơ trước. Hồ sơ đạt sẽ được chuyển đến đây và bạn nhận được thông báo.</span><button type="button" className="secondary-button" onClick={() => navigate("company-jobs")}>Xem tin tuyển dụng</button></div>
          : <>
            <div className="jobs-search" role="search">
              <label><MagnifyingGlass size={20} /><input type="search" aria-label="Tìm ứng viên" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm tên, MSSV hoặc vị trí" /></label>
              <select aria-label="Lọc theo vị trí" value={jobId} onChange={(event) => setJobId(event.target.value)}><option value="">Tất cả vị trí</option>{jobs.map(([id, title]) => <option key={id} value={id}>{title}</option>)}</select>
              {jobId && <label className="candidate-sort"><input type="checkbox" checked={fitOn} onChange={(event) => setFitOn(event.target.checked)} />Xếp theo mức phù hợp</label>}
            </div>
            {jobId && fitOn && <ApplicantFitNote {...fit} />}
            {!selected ? <div className="jobs-card empty-state"><strong>Không có ứng viên khớp bộ lọc</strong><span>Đổi từ khóa hoặc vị trí để xem các hồ sơ khác.</span><button type="button" className="secondary-button" onClick={() => { setQuery(""); setJobId(""); }}>Xóa bộ lọc</button></div>
              : <div className="jobs-columns">
                <div className="jobs-column">{groups.map((group) => <section className="jobs-card" key={group.key} aria-label={group.label}>
                  <header><h2>{group.label}</h2><span>{group.items.length} hồ sơ</span></header>
                  <ul>{group.items.map((application) => {
                    const timing = candidateTiming(application, interviews.get(application.id));
                    const score = fit.byApplication.get(application.id);
                    return <li key={application.id}><button type="button" className={`job-row application-row ${application.id === selected.id ? "selected" : ""}`} aria-pressed={application.id === selected.id} onClick={() => select(application.id)}>
                      <span className="candidate-mark" aria-hidden="true">{userInitials(application.student.fullName)}</span>
                      <span className="job-row__main">
                        <strong>{application.student.fullName}</strong>
                        <small>{application.job.title}{application.student.gpa != null && <>, <span className="nowrap">GPA {Number(application.student.gpa).toFixed(2)}</span></>}</small>
                        {score && <span className="candidate-score">{score.needsSkills ? "Chưa khai kỹ năng" : `Phù hợp ${score.score}%`}</span>}
                        <span className="application-row__meta"><StatusTag status={application.status} />{timing.label && <span className={timing.late ? "candidate-late" : ""}>{timing.label}</span>}</span>
                      </span>
                    </button></li>;
                  })}</ul>
                </section>)}</div>
                <aside className={`job-detail application-detail ${detailOpen ? "open" : ""}`} aria-label="Chi tiết ứng viên" key={selected.id}>
                  <button type="button" className="job-detail__close" onClick={() => setDetailOpen(false)}><ArrowLeft size={20} />Danh sách ứng viên</button>
                  {actionError && <p className="student-alert" role="alert"><Warning size={20} /><span>{actionError}</span></p>}
                  <CandidateDetail application={selected} interview={interviews.get(selected.id)} fit={fit.byApplication.get(selected.id)} modelVersion={fit.data?.model?.version} busy={busy} onStart={() => void startReview()} openDialog={(name) => { setMessage(""); setDialog(name); }} />
                </aside>
              </div>}
          </>}
    {selected && dialog === "interview" && <InterviewDialog {...dialogProps} interviewerName={user?.displayName} onInvited={invited} />}
    {selected && dialog === "reject" && <RejectDialog {...dialogProps} />}
    {selected && dialog === "fail" && <RejectDialog {...dialogProps} afterInterview />}
    {selected && dialog === "offer" && <CompanyOfferDialog {...dialogProps} />}
  </div>;
}
