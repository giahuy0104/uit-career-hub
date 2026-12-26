import { useEffect, useState } from "react";
import { Check, CheckCircle, CircleNotch, MapPin, Phone, User, VideoCamera, Warning } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { InterviewCancelDialog } from "./ApplicationDialogs.jsx";
import { SaveError, Tag } from "./InternshipParts.jsx";
import { hasStarted, interviewPlace, pastTag, splitInterviews, timeLeft, upcomingTag } from "./interview-view.js";
import { formatDate } from "./labels.js";
import "./jobs.css";
import "./applications.css";
import "./interviews.css";

const weekdayFormatter = new Intl.DateTimeFormat("vi-VN", { weekday: "long" });
const timeFormatter = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const placeIcons = { ONLINE: VideoCamera, PHONE: Phone, ONSITE: MapPin };

const tips = [
  ["Đọc lại mô tả công việc", "Chọn sẵn một, hai dự án để kể."],
  ["Kiểm tra đường đi, thiết bị", "Với buổi trực tuyến, thử micro và camera."],
  ["Có mặt trước giờ hẹn 10 phút", "Họp trực tuyến: dùng email UIT."],
];

function UpcomingInterview({ interview, onConfirmed, onCancel, onReload }) {
  const { authorizedRequest } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const { job, scheduledAt, status, meetingUrl } = interview;
  const date = new Date(scheduledAt);
  const [placeLabel, place, mode] = interviewPlace(interview);
  const PlaceIcon = placeIcons[mode];
  const pending = status === "PENDING_STUDENT_CONFIRMATION";
  const started = hasStarted(interview);

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      const { data } = await authorizedRequest(`/students/me/interviews/${interview.id}/confirm`, { method: "POST" });
      onConfirmed(data);
    } catch (requestError) {
      setError(requestError);
    } finally {
      setBusy(false);
    }
  };

  return <li><article className="interview" aria-label={`${job.title}, ${job.company.name}`}>
    <time className="interview__when" dateTime={scheduledAt}>
      <span>{weekdayFormatter.format(date)}</span><strong>{timeFormatter.format(date)}</strong><b>{formatDate(scheduledAt)}</b><small>{timeLeft(interview)}</small>
    </time>
    <div className="interview__body">
      <div className="interview__head"><div><h3>{job.title}</h3><p>{job.company.name}</p></div><Tag tag={upcomingTag(interview)} /></div>
      <dl>
        <div><PlaceIcon size={20} /><span><dt>{placeLabel}</dt><dd>{place}</dd></span></div>
        <div><User size={20} /><span><dt>Người phỏng vấn</dt><dd>{interview.interviewerName || "Nhà tuyển dụng"}</dd></span></div>
      </dl>
      <SaveError error={error} onReload={onReload} />
      <footer>
        {pending && !started && <button type="button" className="primary-button" disabled={busy} onClick={() => void confirm()}>{busy && <CircleNotch className="spin" size={18} />}Xác nhận tham gia</button>}
        {(!pending || started) && meetingUrl && <a className="primary-button" href={meetingUrl} target="_blank" rel="noreferrer">Mở liên kết họp</a>}
        {!started && <button type="button" className="secondary-button" disabled={busy} onClick={onCancel}>Không thể tham gia</button>}
      </footer>
    </div>
  </article></li>;
}

export function InterviewsScreen({ navigate }) {
  const { authorizedRequest } = useAuth();
  const [interviews, setInterviews] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [cancelling, setCancelling] = useState(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    setError("");
    authorizedRequest("/students/me/interviews?page=1&pageSize=100&scope=all")
      .then(({ data }) => { if (active) setInterviews(data); })
      .catch((requestError) => { if (active) setError(requestError.message); });
    return () => { active = false; };
  }, [authorizedRequest, reload]);
  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => setMessage(""), 6000);
    return () => clearTimeout(timer);
  }, [message]);

  const retry = () => setReload((value) => value + 1);
  const toast = message && <div className="toast" role="status"><CheckCircle weight="fill" />{message}</div>;
  if (error) return <div className="jobs-screen">{toast}<div className="portal-error" role="alert"><Warning size={20} /><span>{error}</span><button type="button" className="secondary-button" onClick={retry}>Thử lại</button></div></div>;
  if (!interviews) return <div className="portal-loading" role="status"><CircleNotch className="spin" size={20} />Đang tải lịch phỏng vấn...</div>;

  const { upcoming, past } = splitInterviews(interviews);
  const onConfirmed = (next) => {
    setInterviews((current) => current.map((item) => item.id === next.id ? next : item));
    setMessage("Đã xác nhận tham gia và báo cho doanh nghiệp.");
  };

  return <div className="jobs-screen interviews">
    {toast}
    <div className="jobs-columns">
      <div className="jobs-column">
        <section className="jobs-card" aria-labelledby="interviews-upcoming">
          <header><div><h2 id="interviews-upcoming">Sắp tới</h2>{upcoming.length > 0 && <p>{upcoming.length} buổi{upcoming.length > 1 && ", buổi gần nhất ở trên cùng"}</p>}</div></header>
          {upcoming.length
            ? <ul>{upcoming.map((interview) => <UpcomingInterview key={interview.id} interview={interview} onConfirmed={onConfirmed} onCancel={() => setCancelling(interview)} onReload={retry} />)}</ul>
            : <div className="empty-state"><strong>{past.length ? "Chưa có lịch phỏng vấn mới" : "Chưa có lịch phỏng vấn"}</strong><span>Khi doanh nghiệp mời bạn, lịch hẹn sẽ hiện ở đây.</span><button type="button" className="secondary-button" onClick={() => navigate("applications")}>Xem đơn ứng tuyển</button></div>}
        </section>
        {past.length > 0 && <section className="jobs-card" aria-labelledby="interviews-past">
          <header><div><h2 id="interviews-past">Đã qua</h2><p>{past.length} buổi</p></div></header>
          <ul>{past.map((interview) => <li key={interview.id} className="interview-past">
            <div><strong>{interview.job.title}</strong><small>{interview.job.company.name}</small></div>
            <time dateTime={interview.scheduledAt}>{timeFormatter.format(new Date(interview.scheduledAt))}, {formatDate(interview.scheduledAt)}</time>
            <span><Tag tag={pastTag(interview)} /></span>
          </li>)}</ul>
        </section>}
      </div>
      <aside className="jobs-card interview-tips" aria-labelledby="interview-tips"><h2 id="interview-tips">Trước buổi phỏng vấn</h2><ul>{tips.map(([title, text]) => <li key={title}><Check size={20} /><div><strong>{title}</strong><span>{text}</span></div></li>)}</ul></aside>
    </div>
    {cancelling && <InterviewCancelDialog interview={cancelling} onClose={() => setCancelling(null)} onDone={(_, text) => { setCancelling(null); setMessage(text); retry(); }} />}
  </div>;
}
