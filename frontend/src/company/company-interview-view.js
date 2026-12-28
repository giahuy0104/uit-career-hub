import { hasStarted, pastTag, splitInterviews } from "../student/interview-view.js";

/**
 * `awaiting`: over, but the company has not recorded a result; oldest first.
 * `upcoming` keeps a started interview for one hour, like the student screen, so its meeting link stays at hand.
 */
export function groupCompanyInterviews(interviews, now = Date.now()) {
  const isOpen = (interview) => interview.applicationStatus === "INTERVIEW_INVITED" && !interview.recruitmentResult && interview.status !== "CANCELLED";
  const open = interviews.filter(isOpen);
  const { upcoming } = splitInterviews(open, now);
  const byTime = (left, right) => new Date(left.scheduledAt) - new Date(right.scheduledAt);
  return {
    awaiting: open.filter((interview) => hasStarted(interview, now) && !upcoming.includes(interview)).sort(byTime),
    upcoming,
    past: interviews.filter((interview) => !isOpen(interview)).sort((left, right) => byTime(right, left)),
  };
}

export function companyUpcomingTag({ status }) {
  if (status === "CONFIRMED") return ["Sinh viên đã xác nhận", "good"];
  return status === "RESCHEDULE_REQUESTED" ? ["Sinh viên xin đổi lịch", "action"] : ["Chờ sinh viên xác nhận", "ended"];
}

export function companyPastTag(interview) {
  const [label, tone] = pastTag(interview);
  return [label === "Không đạt" ? "Chưa đạt" : label, tone];
}

/** [label, value, icon key] for where the interview happens, as the company reads it. */
export function companyInterviewPlace({ mode, meetingUrl, location }) {
  if (mode === "ONLINE") return ["Trực tuyến", meetingUrl ? "Họp qua liên kết" : "Chưa có liên kết họp", "ONLINE"];
  if (mode === "PHONE") return ["Qua điện thoại", "Bạn gọi cho sinh viên", "PHONE"];
  return ["Tại văn phòng", location || "Chưa có địa điểm", "ONSITE"];
}
