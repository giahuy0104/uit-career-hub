import { waitingTime } from "./dashboard-view.js";

/** Label and tag colour of every status a company can see. The colours are those of `.application-tag`. */
export const candidateLabels = {
  FORWARDED_TO_COMPANY: ["Hồ sơ mới", "active"],
  COMPANY_REVIEWING: ["Đang xem xét", "ended"],
  INTERVIEW_INVITED: ["Đã mời phỏng vấn", "good"],
  NOT_SUITABLE: ["Không phù hợp", "ended"],
  INTERVIEW_FAILED: ["Chưa đạt phỏng vấn", "ended"],
  OFFER_PENDING_STUDENT: ["Chờ sinh viên trả lời", "active"],
  ACCEPTED_PENDING_UIT_CONFIRMATION: ["Chờ UIT xác nhận", "active"],
  HIRED: ["Đã nhận việc", "good"],
  OFFER_DECLINED: ["Sinh viên từ chối offer", "ended"],
  WITHDRAWN: ["Sinh viên đã rút", "ended"],
};

const eventLabels = {
  NEEDS_SUPPLEMENT: "UIT yêu cầu bổ sung hồ sơ",
  FORWARDED_TO_COMPANY: "UIT chuyển hồ sơ đến",
  COMPANY_REVIEWING: "Bạn bắt đầu xem hồ sơ",
  INTERVIEW_INVITED: "Bạn mời phỏng vấn",
  NOT_SUITABLE: "Bạn chọn không phù hợp",
  INTERVIEW_FAILED: "Bạn ghi nhận chưa đạt phỏng vấn",
  OFFER_PENDING_STUDENT: "Bạn gửi offer",
  ACCEPTED_PENDING_UIT_CONFIRMATION: "Sinh viên nhận offer",
  HIRED: "UIT xác nhận nơi thực tập",
  OFFER_DECLINED: "Sinh viên từ chối offer",
};

export function describeCandidateEvent({ fromStatus, toStatus, actorType }) {
  if (toStatus === "UIT_REVIEWING") return fromStatus ? "Sinh viên nộp bổ sung" : "Sinh viên nộp đơn";
  if (toStatus === "WITHDRAWN") return actorType === "STUDENT" ? "Sinh viên rút đơn" : "Đơn được đóng lại";
  return eventLabels[toStatus] || toStatus;
}

const time = (value) => new Date(value).getTime();
const stageOf = (status) => ["FORWARDED_TO_COMPANY", "COMPANY_REVIEWING"].includes(status) ? "pending"
  : status === "INTERVIEW_INVITED" ? "interview" : "result";

/** Longest wait first while the company has to act; newest result first after that. `ranks` (application id → rank) wins when given. */
export function groupCandidates(items, ranks = new Map()) {
  const rank = (item) => ranks.get(item.id) ?? Number.MAX_SAFE_INTEGER;
  return [
    { key: "pending", label: "Chờ bạn xử lý", direction: 1 },
    { key: "interview", label: "Phỏng vấn", direction: 1 },
    { key: "result", label: "Đã có kết quả", direction: -1 },
  ].map(({ key, label, direction }) => ({
    key,
    label,
    items: items.filter((item) => stageOf(item.status) === key)
      .sort((left, right) => rank(left) - rank(right) || direction * (time(left.lastTransitionAt) - time(right.lastTransitionAt))),
  })).filter((group) => group.items.length);
}

export function filterCandidates(items, query, jobId) {
  const keyword = query.trim().toLocaleLowerCase("vi-VN");
  return items.filter(({ student, job }) => (!jobId || job.id === jobId)
    && `${student.fullName} ${student.studentCode} ${job.title}`.toLocaleLowerCase("vi-VN").includes(keyword));
}

export const interviewModes = { ONLINE: "trực tuyến", ONSITE: "tại văn phòng", PHONE: "qua điện thoại" };

export function formatInterviewTime(value) {
  const date = new Date(value);
  const clock = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date);
  return `${clock}, ${new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }).format(date)}`;
}

/** The short line under a candidate's name: how long they waited, when the interview is, or when it ended. */
export function candidateTiming(application, interview, now = Date.now()) {
  const stage = stageOf(application.status);
  if (stage === "pending") return waitingTime(application.lastTransitionAt, now);
  if (stage === "result") return { label: formatInterviewTime(application.lastTransitionAt).split(", ")[1], late: false };
  if (!interview) return { label: "", late: false };
  return time(interview.scheduledAt) <= now ? { label: "Chờ bạn ghi kết quả", late: true } : { label: formatInterviewTime(interview.scheduledAt), late: false };
}

/** Local calendar day as yyyy-mm-dd; toISOString() would give yesterday before 07:00 in Vietnam. */
export function localDay(offset = 0, now = new Date()) {
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
  return [day.getFullYear(), String(day.getMonth() + 1).padStart(2, "0"), String(day.getDate()).padStart(2, "0")].join("-");
}

export function offerFileError(file) {
  if (file.type !== "application/pdf" || !file.name.toLowerCase().endsWith(".pdf")) return "Chỉ nhận tệp PDF.";
  return file.size <= 0 || file.size > 10 * 1024 * 1024 ? "Tệp phải có dung lượng từ 1 byte đến 10 MB." : "";
}
