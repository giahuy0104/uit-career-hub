const revisionStatuses = new Set(["COMPANY_REVISION_REQUIRED", "UIT_REVISION_REQUIRED"]);
const unsentStatuses = new Set(["NOT_CREATED", "DRAFT"]);

export const planTags = {
  NOT_CREATED: ["Chưa tạo", "action"],
  DRAFT: ["Bản nháp", "action"],
  PENDING_COMPANY_REVIEW: ["Chờ doanh nghiệp duyệt", "active"],
  COMPANY_REVISION_REQUIRED: ["Cần chỉnh sửa", "action"],
  PENDING_UIT_REVIEW: ["Chờ UIT duyệt", "active"],
  UIT_REVISION_REQUIRED: ["Cần chỉnh sửa", "action"],
  APPROVED: ["Đã phê duyệt", "good"],
  CANCELLED: ["Đã hủy", "ended"],
};

const logTags = {
  DRAFT: ["Bản nháp", "ended"],
  SUBMITTED: ["Chờ doanh nghiệp", "active"],
  COMPANY_REVISION_REQUIRED: ["Cần chỉnh sửa", "action"],
  COMPANY_CONFIRMED: ["Đã xác nhận", "good"],
  CANCELLED: ["Đã hủy", "ended"],
};

export const planFields = ["title", "department", "companySupervisorName", "companySupervisorEmail", "startDate", "endDate", "objectives", "expectedTasks", "expectedSkills"];
export const requiredLogFields = ["workSummary", "outcomes", "nextPlan"];

export const planStatus = (plan) => plan?.status || "NOT_CREATED";
export const logTag = (log) => log.overdue ? ["Quá hạn", "bad"] : logTags[log.status] || [log.status, "ended"];
export const missingFields = (form, fields) => fields.filter((field) => !form[field]?.trim());

/** Days past the due date ("yyyy-mm-dd"), counted in whole calendar days. */
export function daysOverdue(dueDate, now = new Date()) {
  const [year, month, day] = dueDate.split("-").map(Number);
  return Math.max(0, Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(year, month - 1, day)) / 86400000));
}

/** Student submits, company confirms, UIT approves: state is done, current, action or next. */
export function planSteps(plan) {
  const status = planStatus(plan);
  const step = unsentStatuses.has(status) ? 0
    : status === "PENDING_COMPANY_REVIEW" || status === "COMPANY_REVISION_REQUIRED" ? 1
      : status === "APPROVED" ? 3 : 2;
  const steps = [
    { label: "Bạn nộp", at: plan?.submittedAt, note: "Chưa nộp" },
    { label: "Doanh nghiệp xác nhận", at: plan?.companyReviewedAt, note: "Đang xem" },
    { label: "UIT phê duyệt", at: plan?.uitReviewedAt, note: "Đang xem" },
  ];
  return steps.map(({ label, at, note }, index) => {
    if (index < step) return { label, state: "done", at };
    if (index > step) return { label, state: "next" };
    return revisionStatuses.has(status) ? { label, state: "action", note: "Đang yêu cầu sửa" } : { label, state: "current", note };
  });
}

/** Labels beside the two tabs, only for what the student still has to do. */
export function tabTags({ plan, placement }, summary) {
  const status = planStatus(plan);
  const plans = placement.status !== "COMPLETED" && (revisionStatuses.has(status) || unsentStatuses.has(status))
    ? [revisionStatuses.has(status) ? "Cần chỉnh sửa" : "Chưa nộp", "action"] : null;
  const logs = summary?.overdue ? [`${summary.overdue} quá hạn`, "bad"]
    : summary?.needsRevision ? [`${summary.needsRevision} cần sửa`, "action"] : null;
  return { logs, plan: plans };
}

/** A notification opens its own tab; otherwise the logs, unless only the plan needs work. */
export function initialTab(tags, notificationType = "") {
  if (notificationType === "INTERNSHIP_PLAN") return "plan";
  if (notificationType === "INTERNSHIP_WEEKLY_LOG") return "logs";
  return tags.plan && !tags.logs ? "plan" : "logs";
}
