const HOUR = 3_600_000;

export const candidateStatus = {
  FORWARDED_TO_COMPANY: { label: "Hồ sơ mới", tone: "new" },
  COMPANY_REVIEWING: { label: "Đang xem xét", tone: "neutral" },
  INTERVIEW_INVITED: { label: "Đã mời phỏng vấn", tone: "success" },
};

/** How long a candidate has waited since the last change; late after 48 hours, like the dashboard API. */
export function waitingTime(since, now = Date.now()) {
  const hours = Math.max(0, Math.floor((now - new Date(since).getTime()) / HOUR));
  const label = hours < 1 ? "Vừa cập nhật" : hours < 48 ? `Chờ ${hours} giờ` : `Chờ ${Math.floor(hours / 24)} ngày`;
  return { label, late: hours >= 48 };
}
