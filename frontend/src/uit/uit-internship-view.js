import { planStatus, planSteps } from "../student/internship-view.js";
import { formatDate } from "../student/labels.js";
import { reviewTiming } from "./application-review-view.js";

const planTags = {
  NOT_CREATED: ["Chưa nộp kế hoạch", "ended"],
  DRAFT: ["Chưa nộp kế hoạch", "ended"],
  PENDING_COMPANY_REVIEW: ["Chờ doanh nghiệp xác nhận", "active"],
  COMPANY_REVISION_REQUIRED: ["Đang sửa kế hoạch", "ended"],
  PENDING_UIT_REVIEW: ["Chờ bạn duyệt", "action"],
  UIT_REVISION_REQUIRED: ["Đang sửa kế hoạch", "ended"],
  APPROVED: ["Đã phê duyệt", "good"],
  CANCELLED: ["Đã hủy", "ended"],
};

export const riskTags = {
  HIGH: ["Nguy cơ cao", "bad"],
  MEDIUM: ["Cần theo dõi", "action"],
  LOW: ["Ổn định", "good"],
  INSUFFICIENT_DATA: ["Chưa đủ dữ liệu", "ended"],
};

export const uitPlanTag = (item) => planTags[planStatus(item.plan)] || [planStatus(item.plan), "ended"];

const canApprove = (item) => item.availableActions.includes("APPROVE");
const isRisky = (item) => ["HIGH", "MEDIUM"].includes(item.risk?.level);
const stageOf = (item) => canApprove(item) ? "waiting"
  : item.placement.status === "COMPLETED" ? "ended"
    : isRisky(item) || item.overdueLogs ? "watch" : "open";

/** Adds the early warning, overdue logs and similar logs of each student. Any of them may be missing. */
export function withSignals(items, { risk, similarity, overdue } = {}) {
  return items.map((item) => {
    const { id } = item.placement;
    return {
      ...item,
      risk: risk?.items?.find(({ placementId }) => placementId === id) || null,
      riskModel: risk?.model || null,
      overdueLogs: (overdue || []).filter(({ placement }) => placement.id === id).length,
      similarLogs: similarity?.available ? similarLogs(similarity.pairs, id) : [],
    };
  });
}

/** The pairs that include this student, in words, seen from this student's side. */
export function similarLogs(pairs, placementId) {
  return pairs.filter(({ first, second }) => [first.placementId, second.placementId].includes(placementId)).map(({ first, second, similarity, kind }) => {
    const [own, other] = first.placementId === placementId ? [first, second] : [second, first];
    const owner = kind === "SAME_STUDENT" ? "của chính sinh viên này" : `của ${other.studentName} (${other.studentCode})`;
    return { key: `${own.logId}-${other.logId}`, text: `Tuần ${own.week} giống ${Math.round(similarity * 100)}% tuần ${other.week} ${owner}` };
  });
}

/** Each student is in exactly one group: plans to approve, then students at risk or late with a log. */
export function groupUitInternships(items) {
  return [
    { key: "waiting", label: "Chờ bạn duyệt kế hoạch" },
    { key: "watch", label: "Cần theo dõi" },
    { key: "open", label: "Đang thực tập" },
    { key: "ended", label: "Đã hoàn thành" },
  ].map((group) => ({ ...group, items: items.filter((item) => stageOf(item) === group.key) })).filter((group) => group.items.length);
}

export function uitRowTags(item) {
  if (item.placement.status === "COMPLETED" && !canApprove(item)) return [];
  const tags = [
    canApprove(item) && ["Kế hoạch", "action"],
    isRisky(item) && riskTags[item.risk.level],
    item.overdueLogs > 0 && [`${item.overdueLogs} nhật ký quá hạn`, "bad"],
  ].filter(Boolean);
  return tags.length || planStatus(item.plan) === "APPROVED" ? tags : [uitPlanTag(item)];
}

/** How long the plan has waited for UIT, or where the internship stands when no tag says it. */
export function uitRowNote(item, now = Date.now()) {
  const { plan, placement } = item;
  if (canApprove(item)) return reviewTiming([plan.submittedAt, plan.companyReviewedAt].filter(Boolean).sort((left, right) => new Date(left) - new Date(right)).at(-1), now);
  if (placement.status === "COMPLETED") return { label: placement.completedDate ? `Hoàn thành ${formatDate(placement.completedDate)}` : "Đã hoàn thành" };
  if (uitRowTags(item).length) return null;
  return { label: placement.status === "HIRED" ? "Chưa bắt đầu" : `Đến ${formatDate(plan.endDate)}` };
}

/** The approval steps in UIT's words: the last one is theirs. */
export function uitPlanSteps(plan) {
  const [sent, review, approve] = planSteps(plan);
  const waitsForStudent = { state: "current", note: "Chờ sinh viên sửa" };
  return [
    { ...sent, label: "Sinh viên nộp" },
    { ...review, ...(review.state === "action" && waitsForStudent) },
    { ...approve, ...(approve.state === "current" ? { state: "action", note: "Đang chờ bạn" } : approve.state === "action" && waitsForStudent) },
  ];
}

/** Which tab opens first: the notified one, else the plan while it is not approved, unless the logs need a look. */
export function uitFirstTab(item, resourceType) {
  if (resourceType === "INTERNSHIP_PLAN") return "plan";
  if (resourceType === "INTERNSHIP_WEEKLY_LOG") return "logs";
  if (canApprove(item)) return "plan";
  return planStatus(item.plan) === "APPROVED" || stageOf(item) === "watch" || item.placement.status === "COMPLETED" ? "logs" : "plan";
}
