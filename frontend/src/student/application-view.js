export const applicationStatusLabels = {
  UIT_REVIEWING: "UIT đang kiểm tra",
  NEEDS_SUPPLEMENT: "Cần bổ sung hồ sơ",
  FORWARDED_TO_COMPANY: "Đã chuyển doanh nghiệp",
  COMPANY_REVIEWING: "Doanh nghiệp đang xem",
  INTERVIEW_INVITED: "Mời phỏng vấn",
  NOT_SUITABLE: "Không phù hợp",
  INTERVIEW_FAILED: "Chưa đạt phỏng vấn",
  OFFER_PENDING_STUDENT: "Chờ bạn trả lời",
  ACCEPTED_PENDING_UIT_CONFIRMATION: "Chờ UIT xác nhận",
  HIRED: "Đã nhận việc",
  OFFER_DECLINED: "Đã từ chối lời mời",
  UIT_REJECTED: "UIT không duyệt",
  WITHDRAWN: "Đã rút đơn",
};

/** What is happening now, for a status that has no call-to-action of its own. */
export const applicationStatusNotes = {
  UIT_REVIEWING: "UIT đang kiểm tra hồ sơ. Doanh nghiệp chưa xem được CV của bạn ở bước này.",
  FORWARDED_TO_COMPANY: "UIT đã duyệt và chuyển hồ sơ. Doanh nghiệp sẽ xem trong thời gian tới.",
  COMPANY_REVIEWING: "Doanh nghiệp đang xem hồ sơ của bạn. Bạn chưa cần làm gì thêm.",
  INTERVIEW_INVITED: "Doanh nghiệp đã mời bạn phỏng vấn. Xem giờ và địa điểm ở mục Lịch phỏng vấn.",
  ACCEPTED_PENDING_UIT_CONFIRMATION: "Bạn đã nhận lời mời. UIT đang đối chiếu trước khi xác nhận nơi thực tập.",
  HIRED: "UIT đã xác nhận nơi thực tập. Các đơn khác còn đang xử lý đã được đóng lại.",
};

const actionStatuses = new Set(["NEEDS_SUPPLEMENT", "OFFER_PENDING_STUDENT"]);
const stoppedStatuses = new Set(["NOT_SUITABLE", "INTERVIEW_FAILED", "OFFER_DECLINED", "UIT_REJECTED", "WITHDRAWN"]);

export function applicationTone(status) {
  if (actionStatuses.has(status)) return "action";
  if (stoppedStatuses.has(status)) return "ended";
  return status === "HIRED" ? "good" : "active";
}

/** Splits applications into the list's groups, keeping their order and dropping empty groups. */
export function groupApplications(items) {
  const groups = [
    { key: "action", label: "Cần bạn làm", items: [] },
    { key: "active", label: "Đang xử lý", items: [] },
    { key: "ended", label: "Đã kết thúc", items: [] },
  ];
  for (const item of items) {
    const tone = applicationTone(item.status);
    groups[tone === "action" ? 0 : tone === "active" ? 1 : 2].items.push(item);
  }
  return groups.filter((group) => group.items.length);
}

const stepLabels = ["Đã nộp", "UIT kiểm tra", "Doanh nghiệp xem", "Phỏng vấn", "Kết quả"];
const stepOf = {
  UIT_REVIEWING: 1, NEEDS_SUPPLEMENT: 1, UIT_REJECTED: 1,
  FORWARDED_TO_COMPANY: 2, COMPANY_REVIEWING: 2, NOT_SUITABLE: 2,
  INTERVIEW_INVITED: 3, INTERVIEW_FAILED: 3,
  OFFER_PENDING_STUDENT: 4, ACCEPTED_PENDING_UIT_CONFIRMATION: 4, HIRED: 4, OFFER_DECLINED: 4,
};
// The event whose date is shown under each step once it is behind the student.
const stepEvents = [null, "FORWARDED_TO_COMPANY", "COMPANY_REVIEWING", "INTERVIEW_INVITED", null];

/** The five steps of one application: state is done, current, stopped or next; at/note say when or what. */
export function applicationProgress({ status, submittedAt, timeline }) {
  const last = timeline[timeline.length - 1];
  const stopped = stoppedStatuses.has(status);
  // A withdrawn application stopped wherever it was before.
  const step = stepOf[status] ?? stepOf[last?.fromStatus] ?? 1;
  const dateOf = (toStatus) => timeline.findLast((event) => event.toStatus === toStatus)?.createdAt;
  return stepLabels.map((label, index) => {
    if (index === 0) return { label, state: "done", at: submittedAt };
    if (index < step) return { label, state: "done", at: dateOf(stepEvents[index]) };
    if (index > step) return { label, state: "next" };
    if (status === "HIRED") return { label, state: "done", at: dateOf("HIRED") };
    return { label, state: stopped ? "stopped" : "current", note: applicationStatusLabels[status] };
  });
}

const eventLabels = {
  NEEDS_SUPPLEMENT: "UIT yêu cầu bổ sung hồ sơ",
  UIT_REJECTED: "UIT không duyệt hồ sơ",
  FORWARDED_TO_COMPANY: "UIT chuyển hồ sơ cho doanh nghiệp",
  COMPANY_REVIEWING: "Doanh nghiệp bắt đầu xem hồ sơ",
  INTERVIEW_INVITED: "Doanh nghiệp mời phỏng vấn",
  NOT_SUITABLE: "Doanh nghiệp báo không phù hợp",
  INTERVIEW_FAILED: "Kết quả phỏng vấn: chưa đạt",
  OFFER_PENDING_STUDENT: "Doanh nghiệp mời nhận việc",
  ACCEPTED_PENDING_UIT_CONFIRMATION: "Bạn đã nhận lời mời",
  OFFER_DECLINED: "Bạn đã từ chối lời mời",
  HIRED: "UIT xác nhận nơi thực tập",
};

export function describeEvent({ fromStatus, toStatus, actorType }, companyName) {
  const label = toStatus === "UIT_REVIEWING"
    ? fromStatus ? "Bạn đã nộp bổ sung" : "Bạn đã nộp đơn"
    : toStatus === "WITHDRAWN"
      ? actorType === "STUDENT" ? "Bạn đã rút đơn" : "Đơn được đóng lại"
      : eventLabels[toStatus] || applicationStatusLabels[toStatus] || toStatus;
  // The student's own steps already say "Bạn".
  const actor = { UIT_ADMIN: "UIT", COMPANY: companyName, SYSTEM: "Hệ thống" }[actorType] || "";
  return { label, actor };
}
