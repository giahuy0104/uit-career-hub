import { useEffect, useState } from "react";
import { CheckCircle, CircleNotch, MapPin, Phone, User, VideoCamera, Warning } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { userInitials } from "../shared/WorkspaceShell.jsx";
import { hasStarted, timeLeft } from "../student/interview-view.js";
import { formatDate } from "../student/labels.js";
import { CompanyOfferDialog, InterviewDialog, RejectDialog } from "./CandidateDialogs.jsx";
import { candidateTiming, formatInterviewTime } from "./candidate-view.js";
import { companyInterviewPlace, companyPastTag, companyUpcomingTag, groupCompanyInterviews } from "./company-interview-view.js";
import "../student/jobs.css";
import "../student/applications.css";
import "../student/internship.css";
import "../student/interviews.css";
import "./candidates.css";
import "./company-interviews.css";

const weekdayFormatter = new Intl.DateTimeFormat("vi-VN", { weekday: "long" });
const timeFormatter = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const placeIcons = { ONLINE: VideoCamera, PHONE: Phone, ONSITE: MapPin };
const inviteLimit = 5;

function Tag({ tag: [label, tone] }) {
  return <span className={`application-tag ${tone}`}>{label}</span>;
}

function Section({ id, title, count, children }) {
  return <section className="jobs-card" aria-labelledby={id}><header><h2 id={id}>{title}</h2><span>{count}</span></header>{children}</section>;
}

function Upcoming({ interview, onOpen, onResult }) {
  const { student, job, scheduledAt, meetingUrl, interviewerName } = interview;
  const date = new Date(scheduledAt);
  const [placeLabel, place, mode] = companyInterviewPlace(interview);
  const PlaceIcon = placeIcons[mode];
  return <li><article className="interview" aria-label={`${student.fullName}, ${job.title}`}>
    <time className="interview__when" dateTime={scheduledAt}>
      <span>{weekdayFormatter.format(date)}</span><strong>{timeFormatter.format(date)}</strong><b>{formatDate(scheduledAt)}</b><small>{timeLeft(interview)}</small>
    </time>
    <div className="interview__body">
      <div className="interview__head"><div><h3>{student.fullName}</h3><p>{job.title}</p></div><Tag tag={companyUpcomingTag(interview)} /></div>
      <dl>
        <div><PlaceIcon size={20} /><span><dt>{placeLabel}</dt><dd>{place}</dd></span></div>
        <div><User size={20} /><span><dt>Người phỏng vấn</dt><dd>{interviewerName || "Chưa ghi"}</dd></span></div>
      </dl>
      <footer>
        {meetingUrl && <a className="primary-button" href={meetingUrl} target="_blank" rel="noreferrer">Mở liên kết họp</a>}
        {hasStarted(interview) && <><button type="button" className="secondary-button" onClick={() => onResult("offer")}>Đạt, gửi offer</button><button type="button" className="secondary-button danger" onClick={() => onResult("fail")}>Chưa đạt</button></>}
        <button type="button" className="secondary-button" onClick={onOpen}>Xem hồ sơ</button>
      </footer>
    </div>
  </article></li>;
}

export function CompanyInterviewsScreen({ navigate }) {
  const { authorizedRequest, user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [message, setMessage] = useState("");
  const [dialog, setDialog] = useState(null); // { name: "interview" | "offer" | "fail", application }

  useEffect(() => {
    let active = true;
    setError("");
    Promise.all([
      authorizedRequest("/companies/me/interviews?page=1&pageSize=100&scope=all"),
      authorizedRequest("/companies/me/candidates?page=1&pageSize=100").catch(() => ({ data: [] })), // the schedule works without the invitation list
    ]).then(([interviews, candidates]) => {
      if (active) setData({ interviews: interviews.data, waiting: candidates.data.filter((item) => item.status === "COMPANY_REVIEWING").sort((left, right) => new Date(left.lastTransitionAt) - new Date(right.lastTransitionAt)) });
    }).catch((requestError) => { if (active) setError(requestError.message); });
    return () => { active = false; };
  }, [authorizedRequest, reload]);

  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => setMessage(""), 6000);
    return () => clearTimeout(timer);
  }, [message]);

  const toast = message && <div className="toast" role="status"><CheckCircle weight="fill" />{message}</div>;
  if (error) return <div className="jobs-screen">{toast}<div className="portal-error" role="alert"><Warning size={20} /><span>{error}</span><button type="button" className="secondary-button" onClick={() => setReload((value) => value + 1)}>Thử lại</button></div></div>;
  if (!data) return <div className="jobs-screen"><div className="jobs-card portal-loading" role="status"><CircleNotch className="spin" size={20} />Đang tải lịch phỏng vấn...</div></div>;

  const { awaiting, upcoming, past } = groupCompanyInterviews(data.interviews);
  const { waiting } = data;
  const openProfile = (interview) => navigate("company-candidates", { notification: { resourceId: interview.applicationId } });
  const openDialog = (name, application) => { setMessage(""); setDialog({ name, application }); };
  const recordResult = (name, { applicationId, student, job }) => openDialog(name, { id: applicationId, student, job });
  const finish = (text) => { setDialog(null); setMessage(text); setReload((value) => value + 1); };
  const dialogProps = dialog && { application: dialog.application, onClose: () => setDialog(null), onDone: (_, text) => finish(text) };

  return <div className="jobs-screen interviews candidates company-interviews">
    {toast}
    <div className={`jobs-columns ${waiting.length ? "" : "single"}`}>
      <div className="jobs-column">
        {awaiting.length > 0 && <Section id="interviews-awaiting" title="Cần ghi kết quả" count={`${awaiting.length} buổi`}>
          <ul>{awaiting.map((interview) => <li key={interview.id} className="interview-result">
            <span className="candidate-mark" aria-hidden="true">{userInitials(interview.student.fullName)}</span>
            <div><strong>{interview.student.fullName}</strong><small>{interview.job.title}</small><b>Phỏng vấn lúc {formatInterviewTime(interview.scheduledAt)}</b></div>
            <footer><button type="button" className="primary-button" onClick={() => recordResult("offer", interview)}>Đạt, gửi offer</button><button type="button" className="secondary-button danger" onClick={() => recordResult("fail", interview)}>Chưa đạt</button></footer>
          </li>)}</ul>
        </Section>}
        <Section id="interviews-upcoming" title="Sắp tới" count={upcoming.length ? `${upcoming.length} buổi` : ""}>
          {upcoming.length
            ? <ul>{upcoming.map((interview) => <Upcoming key={interview.id} interview={interview} onOpen={() => openProfile(interview)} onResult={(name) => recordResult(name, interview)} />)}</ul>
            : <div className="empty-state"><strong>{data.interviews.length ? "Chưa có lịch phỏng vấn mới" : "Chưa có lịch phỏng vấn"}</strong><span>Mời ứng viên phỏng vấn từ hồ sơ của họ. Lịch hẹn sẽ hiện ở đây.</span><button type="button" className="secondary-button" onClick={() => navigate("company-candidates")}>Xem ứng viên</button></div>}
        </Section>
      </div>
      {waiting.length > 0 && <aside className="interviews-invite"><Section id="interviews-invite" title="Chờ bạn mời phỏng vấn" count={`${waiting.length} ứng viên`}>
        <ul>{waiting.slice(0, inviteLimit).map((application) => {
          const { label, late } = candidateTiming(application);
          return <li key={application.id}><div><strong>{application.student.fullName}</strong><small>{application.job.title}</small><small className={late ? "candidate-late" : ""}>{label}</small></div><button type="button" className="secondary-button" aria-label={`Mời ${application.student.fullName} phỏng vấn`} onClick={() => openDialog("interview", application)}>Mời</button></li>;
        })}</ul>
        {waiting.length > inviteLimit && <button type="button" className="link-button" onClick={() => navigate("company-candidates")}>Xem tất cả ứng viên</button>}
      </Section></aside>}
      {past.length > 0 && <div className="interviews-history"><Section id="interviews-past" title="Đã qua" count={`${past.length} buổi`}>
        <ul>{past.map((interview) => <li key={interview.id} className="interview-past">
          <div><strong>{interview.student.fullName}</strong><small>{interview.job.title}</small></div>
          <time dateTime={interview.scheduledAt}>{formatInterviewTime(interview.scheduledAt)}</time>
          <span><Tag tag={companyPastTag(interview)} /></span>
        </li>)}</ul>
      </Section></div>}
    </div>
    {dialog?.name === "interview" && <InterviewDialog {...dialogProps} interviewerName={user?.displayName} onInvited={async (text) => finish(text)} />}
    {dialog?.name === "offer" && <CompanyOfferDialog {...dialogProps} />}
    {dialog?.name === "fail" && <RejectDialog {...dialogProps} afterInterview />}
  </div>;
}
