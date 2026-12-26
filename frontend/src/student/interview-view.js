const openStatuses = new Set(["PENDING_STUDENT_CONFIRMATION", "CONFIRMED", "RESCHEDULE_REQUESTED"]);
// The API has no end time. Keep a started interview (and its meeting link) on top for one hour.
const joinWindow = 60 * 60 * 1000;

const startOf = (interview) => new Date(interview.scheduledAt).getTime();

export function hasStarted(interview, now = Date.now()) {
  return startOf(interview) <= now;
}

/** Upcoming: soonest first. Past: latest first. */
export function splitInterviews(interviews, now = Date.now()) {
  const isUpcoming = (interview) => openStatuses.has(interview.status) && startOf(interview) + joinWindow > now;
  return {
    upcoming: interviews.filter(isUpcoming).sort((left, right) => startOf(left) - startOf(right)),
    past: interviews.filter((interview) => !isUpcoming(interview)).sort((left, right) => startOf(right) - startOf(left)),
  };
}

/** Counts calendar days, so 08:00 tomorrow is "Ngày mai" even when it is 10 hours away. */
export function timeLeft(interview, now = Date.now()) {
  if (hasStarted(interview, now)) return "Đã đến giờ";
  const midnight = (value) => new Date(value).setHours(0, 0, 0, 0);
  const days = Math.round((midnight(interview.scheduledAt) - midnight(now)) / 86_400_000);
  return days === 0 ? "Hôm nay" : days === 1 ? "Ngày mai" : `Còn ${days} ngày`;
}

export function upcomingTag({ status }) {
  if (status === "PENDING_STUDENT_CONFIRMATION") return ["Chờ bạn xác nhận", "action"];
  return status === "CONFIRMED" ? ["Đã xác nhận", "good"] : ["Đang đổi lịch", "active"];
}

export function pastTag({ status, applicationStatus, recruitmentResult }) {
  if (recruitmentResult?.outcome === "PASS") return ["Đạt", "good"];
  if (recruitmentResult?.outcome === "FAIL") return ["Không đạt", "ended"];
  if (status === "CANCELLED") return ["Đã hủy", "ended"];
  if (status === "NO_SHOW") return ["Vắng mặt", "ended"];
  return applicationStatus === "INTERVIEW_INVITED" ? ["Chờ kết quả", "active"] : ["Đã kết thúc", "ended"];
}

/** [label, value, icon key] for where the interview happens. */
export function interviewPlace({ mode, meetingUrl, location }) {
  if (mode === "ONLINE") return ["Trực tuyến", meetingUrl ? "Họp qua liên kết" : "Doanh nghiệp sẽ gửi liên kết", "ONLINE"];
  if (mode === "PHONE") return ["Qua điện thoại", "Doanh nghiệp sẽ gọi cho bạn", "PHONE"];
  return ["Tại văn phòng", location || "Doanh nghiệp sẽ báo địa điểm", "ONSITE"];
}
