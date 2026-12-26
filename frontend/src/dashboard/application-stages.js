const nextLabels = ["Nộp hồ sơ", "UIT kiểm duyệt", "Doanh nghiệp xử lý", "Kết quả"];
const doneLabels = ["Đã nộp hồ sơ", "UIT đã duyệt", "Doanh nghiệp đã đồng ý"];

// Step each status sits on: 1 = UIT, 2 = company, 3 = result.
const stepOf = {
  UIT_REVIEWING: 1, NEEDS_SUPPLEMENT: 1, UIT_REJECTED: 1,
  FORWARDED_TO_COMPANY: 2, COMPANY_REVIEWING: 2, INTERVIEW_INVITED: 2, NOT_SUITABLE: 2, INTERVIEW_FAILED: 2,
  OFFER_PENDING_STUDENT: 3, ACCEPTED_PENDING_UIT_CONFIRMATION: 3, HIRED: 3, OFFER_DECLINED: 3,
};
const stoppedStatuses = new Set(["UIT_REJECTED", "NOT_SUITABLE", "INTERVIEW_FAILED", "OFFER_DECLINED", "WITHDRAWN"]);

/** Steps for the "Tiến trình gần nhất" card. A stopped application shows nothing after the step it stopped on. */
export function applicationStages(status, statusLabel) {
  const step = stepOf[status] ?? 1; // a withdrawn application does not say how far it got
  const stopped = stoppedStatuses.has(status);
  const state = stopped ? "stopped" : status === "HIRED" ? "finished" : "current";
  return [
    ...doneLabels.slice(0, step).map((label) => ({ label, state: "done" })),
    { label: statusLabel, state },
    ...(stopped ? [] : nextLabels.slice(step + 1).map((label) => ({ label, state: "next" }))),
  ];
}
