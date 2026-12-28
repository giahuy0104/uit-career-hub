import { filterReviews, groupReviews, reviewTiming } from "./application-review-view.js";

export const placementTabs = [
  ["PENDING", "Chờ xác nhận", ["Không có sinh viên nào chờ xác nhận", "Sinh viên nhận lời mời của doanh nghiệp thì sẽ hiện ở đây và bạn nhận được thông báo."]],
  ["HIRED", "Chờ bắt đầu", ["Không có sinh viên nào chờ bắt đầu", "Sinh viên đã được UIT xác nhận nơi thực tập sẽ hiện ở đây."]],
  ["STARTED", "Đang thực tập", ["Không có sinh viên nào đang thực tập", "Sinh viên đã được ghi nhận bắt đầu sẽ hiện ở đây."]],
  ["COMPLETED", "Đã hoàn thành", ["Chưa có kỳ thực tập nào hoàn thành", "Kỳ thực tập đã được ghi nhận hoàn thành sẽ hiện ở đây cùng phiếu đánh giá của hai bên."]],
];

export const filterPlacements = filterReviews;

/** How long the student's yes has waited for UIT. */
export function acceptedTiming(since, now = Date.now()) {
  const timing = reviewTiming(since, now);
  return now - new Date(since).getTime() < 3600e3 ? { ...timing, label: "Vừa nhận lời" } : timing;
}

/** Waiting students by age; the other stages in one group: earliest start first, or latest completion first. */
export function groupPlacements(items, stage, now = Date.now()) {
  if (stage === "PENDING") return groupReviews(items, ({ lastTransitionAt }) => lastTransitionAt, now, "Mới nhận lời");
  const dateOf = ({ expectedStartDate, actualStartDate, completedDate }) => (stage === "COMPLETED" ? completedDate : actualStartDate || expectedStartDate) || "";
  const sorted = items.slice().sort((left, right) => dateOf(left).localeCompare(dateOf(right)));
  if (stage === "COMPLETED") sorted.reverse();
  return items.length ? [{ key: stage, label: placementTabs.find(([value]) => value === stage)[1], items: sorted }] : [];
}

/** The lines above the button. Both evaluations can only be sent once the internship is completed. */
export function placementHeading({ status, evaluations }) {
  if (status === "HIRED") return { title: "Chờ sinh viên bắt đầu", text: "Khi sinh viên đã đi làm, ghi nhận ngày bắt đầu thực tế." };
  if (status === "STARTED") return { title: "Sinh viên đang thực tập", text: "Khi kỳ thực tập kết thúc, ghi nhận ngày hoàn thành. Sau đó sinh viên và doanh nghiệp mới gửi được phiếu đánh giá." };
  const missing = [["company", "doanh nghiệp"], ["student", "sinh viên"]].filter(([side]) => !evaluations?.[side]).map(([, name]) => name);
  return missing.length
    ? { title: "Kỳ thực tập đã hoàn thành", text: `Còn chờ phiếu đánh giá của ${missing.join(" và ")}.` }
    : { title: "Đã có đủ hai phiếu đánh giá", text: "Kỳ thực tập đã hoàn thành, UIT không cần làm gì thêm." };
}

const eventLabels = { HIRED: "UIT xác nhận nơi thực tập", STARTED: "Bắt đầu thực tập", COMPLETED: "Hoàn thành thực tập" };

/** `date` is when it happened; for the confirmation, `effectiveDate` holds the planned start instead. */
export function describePlacementEvent({ toStatus, effectiveDate, createdAt, actorName }) {
  return {
    label: eventLabels[toStatus] || toStatus,
    date: toStatus === "HIRED" ? createdAt : effectiveDate || createdAt,
    actor: !actorName || actorName === "UIT_ADMIN" ? "UIT" : actorName,
  };
}

/** Same limits as the API. `today` and the dates are YYYY-MM-DD in Vietnam time. */
export function transitionErrors({ date, note }, { today, startDate = "" }) {
  let dateError = "";
  if (!date) dateError = "Chọn ngày.";
  else if (date > today) dateError = "Ngày không được ở tương lai.";
  else if (startDate && date < startDate) dateError = "Ngày hoàn thành không được trước ngày bắt đầu.";
  return { date: dateError, note: note.trim() && note.trim().length < 5 ? "Ghi chú cần ít nhất 5 ký tự, hoặc để trống." : "" };
}

export function confirmedText(name, closedCount = 0) {
  return `Đã xác nhận nơi thực tập của ${name}${closedCount ? ` và đóng ${closedCount} đơn khác` : ""}.`;
}
