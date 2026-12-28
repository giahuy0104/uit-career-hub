import { logTag, planStatus, planSteps } from "../student/internship-view.js";
import { formatDate } from "../student/labels.js";

const planTags = {
  NOT_CREATED: ["Chưa nộp kế hoạch", "ended"],
  DRAFT: ["Chưa nộp kế hoạch", "ended"],
  PENDING_COMPANY_REVIEW: ["Chờ bạn xác nhận", "action"],
  COMPANY_REVISION_REQUIRED: ["Đang sửa kế hoạch", "ended"],
  PENDING_UIT_REVIEW: ["Chờ UIT duyệt", "active"],
  UIT_REVISION_REQUIRED: ["Đang sửa kế hoạch", "ended"],
  APPROVED: ["Đã phê duyệt", "good"],
  CANCELLED: ["Đã hủy", "ended"],
};
const logTags = { SUBMITTED: ["Chờ bạn xác nhận", "action"], COMPANY_REVISION_REQUIRED: ["Chờ sinh viên sửa", "ended"], DRAFT: ["Chưa nộp", "ended"] };

export const placementLabels = { HIRED: "Chưa bắt đầu", STARTED: "Đang thực tập", COMPLETED: "Đã hoàn thành" };

const canConfirmPlan = (item) => item.availableActions.includes("CONFIRM");
export const awaitingLogs = (item) => item.logsAwaitingCompany || 0;
export const companyPlanTag = (item) => planTags[planStatus(item.plan)] || [planStatus(item.plan), "ended"];
export const companyLogTag = (log) => log.overdue ? logTag(log) : logTags[log.status] || logTag(log);

const stageOf = (item) => canConfirmPlan(item) || awaitingLogs(item) ? "waiting"
  : item.placement.status === "COMPLETED" ? "ended" : "open";

/** Each student is in exactly one group; what the company has to confirm comes first. */
export function groupInternships(items) {
  return [
    { key: "waiting", label: "Cần bạn xác nhận" },
    { key: "open", label: "Đang thực tập" },
    { key: "ended", label: "Đã hoàn thành" },
  ].map((group) => ({ ...group, items: items.filter((item) => stageOf(item) === group.key) })).filter((group) => group.items.length);
}

export function filterInternships(items, query, companyId = "") {
  const keyword = query.trim().toLocaleLowerCase("vi-VN");
  return items.filter(({ placement: { student, job } }) => (!companyId || job.company.id === companyId) && [student.fullName, student.studentCode, job.title].some((text) => text?.toLocaleLowerCase("vi-VN").includes(keyword)));
}

/** Tags of a student in the list: the open tasks, or one line about where the internship stands. */
export function internshipTags(item) {
  const { plan, placement } = item;
  const tasks = [canConfirmPlan(item) && ["Kế hoạch", "action"], awaitingLogs(item) > 0 && [`${awaitingLogs(item)} nhật ký`, "action"]].filter(Boolean);
  if (tasks.length) return tasks;
  if (placement.status === "COMPLETED") return [[placement.completedDate ? `Hoàn thành ${formatDate(placement.completedDate)}` : "Đã hoàn thành", "good"]];
  if (planStatus(plan) !== "APPROVED") return [companyPlanTag(item)];
  return [placement.status === "HIRED" ? ["Chưa bắt đầu", "ended"] : [`Đến ${formatDate(plan.endDate)}`, "active"]];
}

/** The approval steps in the company's words: the second one is theirs. */
export function companyPlanSteps(plan) {
  const [sent, review, approve] = planSteps(plan);
  return [
    { ...sent, label: "Sinh viên nộp" },
    { ...review, label: "Bạn xác nhận", ...(review.state === "current" ? { state: "action", note: "Đang chờ bạn" } : review.state === "action" && { state: "current", note: "Chờ sinh viên sửa" }) },
    { ...approve, ...(approve.state === "action" && { state: "current", note: "Chờ sinh viên sửa" }) },
  ];
}

/** Which tab opens first: the notified one, else the one with work, else the logs once the plan is approved. */
export function firstTab(item, resourceType) {
  if (resourceType === "INTERNSHIP_PLAN") return "plan";
  if (resourceType === "INTERNSHIP_WEEKLY_LOG" || awaitingLogs(item)) return "logs";
  return canConfirmPlan(item) || planStatus(item.plan) !== "APPROVED" ? "plan" : "logs";
}
