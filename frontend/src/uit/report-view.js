import { formatDate, opportunityLabels } from "../student/labels.js";

export const reportStatuses = {
  UIT_REVIEWING: "Chờ UIT duyệt",
  NEEDS_SUPPLEMENT: "Cần bổ sung hồ sơ",
  FORWARDED_TO_COMPANY: "Đã chuyển doanh nghiệp",
  COMPANY_REVIEWING: "Doanh nghiệp đang xem",
  INTERVIEW_INVITED: "Đã mời phỏng vấn",
  OFFER_PENDING_STUDENT: "Chờ sinh viên trả lời",
  ACCEPTED_PENDING_UIT_CONFIRMATION: "Chờ UIT xác nhận",
  HIRED: "Đã được nhận",
  NOT_SUITABLE: "Không phù hợp",
  INTERVIEW_FAILED: "Chưa đạt phỏng vấn",
  OFFER_DECLINED: "Đã từ chối lời mời",
  UIT_REJECTED: "UIT không duyệt",
  WITHDRAWN: "Đã rút đơn",
};
const waitingUit = new Set(["UIT_REVIEWING", "NEEDS_SUPPLEMENT", "ACCEPTED_PENDING_UIT_CONFIRMATION"]);
const ended = new Set(["NOT_SUITABLE", "INTERVIEW_FAILED", "OFFER_DECLINED", "UIT_REJECTED", "WITHDRAWN"]);
export const reportStatusTag = (status) => [reportStatuses[status] || status, status === "HIRED" ? "good" : waitingUit.has(status) ? "action" : ended.has(status) ? "ended" : "active"];

export const emptyFilters = { fromDate: "", toDate: "", faculty: "", major: "", cohort: "", companyId: "", status: "", opportunityType: "" };
export const usedFilters = (filters) => Object.fromEntries(Object.entries(filters).filter(([, value]) => value));

/** One removable chip per filter in use. */
export function filterChips(filters, companies) {
  const text = {
    fromDate: (value) => `Nộp từ: ${formatDate(value)}`,
    toDate: (value) => `Nộp đến: ${formatDate(value)}`,
    faculty: (value) => `Khoa: ${value}`,
    major: (value) => `Ngành: ${value}`,
    cohort: (value) => `Khóa: ${value}`,
    companyId: (value) => `Doanh nghiệp: ${companies.find(({ id }) => id === value)?.name || "đã chọn"}`,
    status: (value) => `Trạng thái: ${reportStatuses[value] || value}`,
    opportunityType: (value) => `Loại cơ hội: ${opportunityLabels[value] || value}`,
  };
  return Object.entries(usedFilters(filters)).map(([key, value]) => ({ key, label: text[key](value) }));
}

export const filterErrors = ({ fromDate, toDate }) => fromDate && toDate && fromDate > toDate ? { toDate: "Chọn ngày sau ngày bắt đầu." } : {};

export const percent = (share) => `${Math.round(share * 100)}%`;
const precise = (share) => `${(share * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`;

export function reportFacts({ totalApplications, uniqueStudents, companyCount, hiredCount, hiredRate }) {
  const number = (value) => value.toLocaleString("vi-VN");
  return [["Hồ sơ đã nộp", number(totalApplications)], ["Sinh viên", number(uniqueStudents)], ["Doanh nghiệp", number(companyCount)], ["Hồ sơ được nhận", `${number(hiredCount)} (${precise(hiredRate)})`]];
}

/** Longest bar first; `share` is the bar length against the longest one. */
export function statusBars(counts) {
  const most = Math.max(...counts.map(({ count }) => count), 1);
  return [...counts].sort((a, b) => b.count - a.count).map(({ status, count }) => ({ status, count, label: reportStatuses[status] || status, share: count / most }));
}

const whole = Math.round;
const forecastCopy = {
  applications: (v) => `${whole(v)} hồ sơ đã nộp`,
  active_applications: (v) => `${whole(v)} hồ sơ còn đang xét`,
  interviews: (v) => `${whole(v)} hồ sơ đã tới phỏng vấn`,
  offers: (v) => `${whole(v)} lời mời`,
  rejections: (v) => `${whole(v)} hồ sơ không đạt`,
  best_stage: (v) => ["chưa nộp hồ sơ", "mới nộp hồ sơ", "hồ sơ đã tới doanh nghiệp", "đã phỏng vấn", "đã có lời mời", "đã có chỗ"][whole(v)],
  weeks_left: (v) => `còn ${whole(v)} tuần`,
  skills: (v) => `khai ${whole(v)} kỹ năng`,
  has_verified_cv: (v) => v ? "có CV đã xác minh" : "chưa có CV đã xác minh",
};
export function forecastReasons(factors) {
  const text = factors.map(({ feature, value }) => forecastCopy[feature]?.(value)).filter(Boolean).join(", ");
  return text && `${text[0].toUpperCase()}${text.slice(1)}.`;
}

export const stalledTag = ({ level, probability }) => level === "HIGH" ? [`Dễ bị bỏ quên ${percent(probability)}`, "bad"] : [`Cần nhắc ${percent(probability)}`, "action"];
export const needsReminder = (items) => items.filter(({ level }) => level !== "LOW");

/** Local calendar day, `days` from now, as a date input wants it. */
export function dayFromNow(days, now = new Date()) {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}
