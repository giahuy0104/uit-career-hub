import { useEffect, useState } from "react";
import { ArrowLeft, CheckCircle, CircleNotch, MagnifyingGlass, Warning } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { formatDate, opportunityLabels, workModeLabels } from "../student/labels.js";
import { resolveVisibleSelection } from "../student/list-state.js";
import { daysLeft, describeDeadline, filterJobPosts, groupJobPosts, isEditable, jobKind, jobPostLabels } from "./job-post-view.js";
import "../student/jobs.css";
import "../student/applications.css";
import "./job-posts.css";

const waitingStatuses = ["FORWARDED_TO_COMPANY", "COMPANY_REVIEWING"];

function StatusTag({ status, className = "" }) {
  const [label, tone] = jobPostLabels[status] || [status, "ended"];
  return <span className={`application-tag ${tone} ${className}`}>{label}</span>;
}

/** The short date line of a post: what matters depends on its status. */
function dateLine(job) {
  if (job.status === "REVISION_REQUIRED" && job.latestReview) return `UIT phản hồi ${formatDate(job.latestReview.createdAt)}`;
  if (job.status === "RECRUITING") return describeDeadline(job.deadline);
  return `Hạn nộp ${formatDate(job.deadline)}`;
}

function headLine(job) {
  if (job.status === "RECRUITING" && job.reviewedAt) return `Đăng từ ${formatDate(job.reviewedAt)}`;
  if (job.status === "PENDING_UIT_REVIEW" && job.submittedAt) return `Gửi UIT ngày ${formatDate(job.submittedAt)}`;
  if (job.status === "DRAFT") return `Sửa lần cuối ${formatDate(job.updatedAt)}`;
  return dateLine(job);
}

function NextStep({ job, candidates, onEdit, openCandidates }) {
  const { status, latestReview } = job;
  if (status === "REVISION_REQUIRED" || status === "REJECTED") return <section className="application-callout">
    <h3><Warning size={20} />{status === "REJECTED" ? "UIT từ chối tin này" : "UIT cần bạn sửa tin"}</h3>
    <p>{latestReview?.note || "UIT không ghi lý do."}</p>
    {status === "REVISION_REQUIRED" && <footer><button type="button" className="primary-button" onClick={onEdit}>Sửa tin</button></footer>}
  </section>;

  const waiting = candidates.filter((candidate) => waitingStatuses.includes(candidate.status)).length;
  const [title, text] = status === "DRAFT" ? ["Tin chưa gửi UIT", "Hoàn thiện nội dung rồi gửi UIT duyệt."]
    : status === "PENDING_UIT_REVIEW" ? ["UIT đang xem tin này", "Bạn sẽ nhận thông báo khi có kết quả."]
      : status === "RECRUITING" ? [
        waiting ? `${waiting} ứng viên chờ bạn xử lý` : candidates.length ? "Không có ứng viên chờ xử lý" : "Chưa có ứng viên",
        daysLeft(job.deadline) < 0 ? `Đã hết hạn nộp ngày ${formatDate(job.deadline)}.` : `Tin nhận hồ sơ đến hết ${formatDate(job.deadline)}.`,
      ]
        : [status === "PAUSED" ? "Tin đang tạm dừng" : "Tin không còn nhận hồ sơ", candidates.length ? `${candidates.length} ứng viên đã được chuyển đến bạn.` : "Không có ứng viên nào được chuyển đến."];
  return <section className="post-next">
    <div><h3>{title}</h3><p>{text}</p></div>
    {status === "DRAFT" && <button type="button" className="primary-button" onClick={onEdit}>Sửa tin</button>}
    {candidates.length > 0 && <button type="button" className={waiting ? "primary-button" : "secondary-button"} onClick={openCandidates}>Xem ứng viên</button>}
  </section>;
}

function JobPostDetail({ job, performance, ...next }) {
  return <>
    <div className="job-detail__head application-head"><div><h2>{job.title}</h2><p>{headLine(job)}</p></div><StatusTag status={job.status} className="application-status" /></div>
    <NextStep job={job} {...next} />
    {performance && <dl className="post-numbers" aria-label="Hiệu quả tin">
      <div><dt>Ứng tuyển</dt><dd>{performance.applications}</dd></div>
      <div><dt>UIT chuyển đến</dt><dd>{performance.forwarded}</dd></div>
      <div><dt>Phỏng vấn</dt><dd>{performance.interviews}</dd></div>
      <div><dt>Nhận việc</dt><dd>{performance.hires}</dd></div>
    </dl>}
    <dl className="post-facts">
      <div><dt>Loại cơ hội</dt><dd>{opportunityLabels[job.opportunityType]}</dd></div>
      <div><dt>Hình thức</dt><dd>{workModeLabels[job.workMode]}</dd></div>
      <div><dt>Số lượng</dt><dd>{job.positions}</dd></div>
      <div><dt>Hạn nộp</dt><dd>{formatDate(job.deadline)}</dd></div>
      <div><dt>Địa điểm</dt><dd>{job.location}</dd></div>
    </dl>
    <section><h3>Mô tả công việc</h3><p>{job.description}</p></section>
    <section><h3>Yêu cầu</h3><p>{job.requirements}</p></section>
    {job.benefits && <section><h3>Quyền lợi</h3><p>{job.benefits}</p></section>}
    <section><h3>Kỹ năng yêu cầu</h3>{job.skills.length ? <div className="job-tags">{job.skills.map((skill) => <span key={skill.id} className="job-tag">{skill.name}</span>)}</div> : <p>Chưa gắn kỹ năng.</p>}</section>
    {job.categories.length > 0 && <section><h3>Nhóm ngành</h3><p>{job.categories.map((category) => category.name).join(", ")}</p></section>}
  </>;
}

export function JobPostsScreen({ navigate, onEdit, targetJobId = null, notice = "" }) {
  const { authorizedRequest } = useAuth();
  const [jobs, setJobs] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [performance, setPerformance] = useState([]);
  const [selectedId, setSelectedId] = useState(targetJobId);
  const [detailOpen, setDetailOpen] = useState(false); // only matters on narrow screens
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadVersion, setReloadVersion] = useState(0);
  const [message, setMessage] = useState(notice);

  useEffect(() => {
    let active = true;
    setLoading(true);
    // Candidates and numbers are extra; the posts show without them.
    const extra = (path, pick) => authorizedRequest(path).then((response) => pick(response.data)).catch(() => []);
    Promise.all([
      authorizedRequest("/companies/me/jobs?page=1&pageSize=100"),
      extra("/companies/me/candidates?page=1&pageSize=100", (data) => data),
      extra("/companies/me/dashboard", (data) => data.jobPerformance),
    ]).then(([response, candidateItems, performanceItems]) => {
      if (!active) return;
      setJobs(response.data);
      setCandidates(candidateItems);
      setPerformance(performanceItems);
      setError("");
      if (response.data.some((job) => job.id === targetJobId)) {
        setSelectedId(targetJobId);
        setDetailOpen(!notice); // coming back from the form shows the list, a notification opens the post
      }
    }).catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [authorizedRequest, targetJobId, reloadVersion]);

  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => setMessage(""), 6000);
    return () => clearTimeout(timer);
  }, [message]);

  const statuses = Object.keys(jobPostLabels).filter((key) => jobs.some((job) => job.status === key));
  const groups = groupJobPosts(filterJobPosts(jobs, query, status));
  const selected = resolveVisibleSelection(groups.flatMap((group) => group.items), selectedId);

  return <div className="jobs-screen applications company-posts">
    {message && <div className="toast" role="status"><CheckCircle weight="fill" />{message}</div>}
    {loading ? <div className="jobs-card portal-loading" role="status"><CircleNotch className="spin" size={22} />Đang tải tin tuyển dụng...</div>
      : error ? <div className="portal-error" role="alert"><Warning size={21} /><span>{error}</span><button type="button" className="secondary-button" onClick={() => setReloadVersion((value) => value + 1)}>Thử lại</button></div>
        : !jobs.length ? <div className="jobs-card empty-state"><strong>Chưa có tin tuyển dụng</strong><span>Tạo tin đầu tiên và gửi UIT duyệt. Tin được duyệt sẽ hiện cho sinh viên.</span></div>
          : <>
            <div className="jobs-search" role="search">
              <label><MagnifyingGlass size={20} /><input type="search" aria-label="Tìm tin tuyển dụng" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm tên vị trí" /></label>
              <select aria-label="Lọc theo trạng thái" value={status} onChange={(event) => setStatus(event.target.value)}><option value="">Tất cả trạng thái</option>{statuses.map((key) => <option key={key} value={key}>{jobPostLabels[key][0]}</option>)}</select>
            </div>
            {!selected ? <div className="jobs-card empty-state"><strong>Không có tin khớp bộ lọc</strong><span>Đổi từ khóa hoặc trạng thái để xem các tin khác.</span><button type="button" className="secondary-button" onClick={() => { setQuery(""); setStatus(""); }}>Xóa bộ lọc</button></div>
              : <div className="jobs-columns">
                <div className="jobs-column">{groups.map((group) => <section className="jobs-card" key={group.key} aria-label={group.label}>
                  <header><h2>{group.label}</h2><span>{group.items.length} tin</span></header>
                  <ul>{group.items.map((job) => <li key={job.id}><button type="button" className={`job-row application-row ${job.id === selected.id ? "selected" : ""}`} aria-pressed={job.id === selected.id} onClick={() => { setSelectedId(job.id); setDetailOpen(true); }}>
                    <span className="job-row__main"><strong>{job.title}</strong><small>{jobKind(job)}</small><span className="application-row__meta"><StatusTag status={job.status} />{dateLine(job)}</span></span>
                  </button></li>)}</ul>
                </section>)}</div>
                <aside className={`job-detail application-detail ${detailOpen ? "open" : ""}`} aria-label="Chi tiết tin" key={selected.id}>
                  <button type="button" className="job-detail__close" onClick={() => setDetailOpen(false)}><ArrowLeft size={20} />Tin tuyển dụng</button>
                  <JobPostDetail job={selected} performance={performance.find((item) => item.jobId === selected.id)} candidates={candidates.filter((candidate) => candidate.job.id === selected.id)}
                    onEdit={() => { if (isEditable(selected)) onEdit(selected); }} openCandidates={() => navigate("company-candidates", { jobId: selected.id })} />
                </aside>
              </div>}
          </>}
  </div>;
}
