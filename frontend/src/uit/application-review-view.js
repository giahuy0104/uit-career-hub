import { waitingTime } from "../company/dashboard-view.js";
import { documentTypeLabels } from "../student/labels.js";

const DAY = 24 * 3600 * 1000;
const time = (value) => new Date(value).getTime();

/** How long the application has waited for UIT. Late after 24 hours, the same rule as the overview counts. */
export function reviewTiming({ lastTransitionAt }, now = Date.now()) {
  const waited = now - time(lastTransitionAt);
  return { label: waited < DAY / 24 ? "Vừa gửi đến" : waitingTime(lastTransitionAt, now).label, late: waited > DAY };
}

export function groupReviews(items, now = Date.now()) {
  const oldestFirst = items.slice().sort((left, right) => time(left.lastTransitionAt) - time(right.lastTransitionAt));
  return [["late", "Chờ quá 24 giờ", true], ["new", "Mới gửi đến", false]]
    .map(([key, label, late]) => ({ key, label, items: oldestFirst.filter((item) => reviewTiming(item, now).late === late) }))
    .filter((group) => group.items.length);
}

export function filterReviews(items, query, companyId) {
  const keyword = query.trim().toLocaleLowerCase("vi-VN");
  return items.filter(({ student, job }) => (!companyId || job.company.id === companyId)
    && `${student.fullName} ${student.studentCode} ${job.title}`.toLocaleLowerCase("vi-VN").includes(keyword));
}

export const wasSupplemented = ({ timeline }) => timeline.some(({ toStatus }) => toStatus === "NEEDS_SUPPLEMENT");

/** Whether UIT may forward the application, and the line above the buttons. `checks` is empty until the automatic check answers. */
export function forwardReadiness(application, checks = []) {
  const { student, documents } = application;
  if (student.academicStatus !== "ACTIVE") return { ready: false, title: "Chưa thể chuyển", text: "Sinh viên không ở tình trạng đang học." };
  if (!documents.some(({ documentType }) => documentType === "CV")) return { ready: false, title: "Chưa thể chuyển", text: "Hồ sơ không có CV. Hãy yêu cầu sinh viên bổ sung." };
  const toRead = checks.filter(({ severity }) => severity !== "LOW").length;
  return {
    ready: true,
    title: "Đủ điều kiện để chuyển",
    text: `${wasSupplemented(application) ? "Sinh viên đã nộp bổ sung theo yêu cầu của UIT." : "Có CV và sinh viên đang học."}${toRead ? ` Nên xem ${toRead} mục kiểm tra bên dưới trước khi duyệt.` : ""}`,
  };
}

const eventLabels = {
  UIT_REJECTED: "UIT từ chối hồ sơ",
  FORWARDED_TO_COMPANY: "UIT chuyển hồ sơ đến doanh nghiệp",
};

export function describeReviewEvent({ fromStatus, toStatus, metadata }) {
  if (toStatus === "UIT_REVIEWING") return fromStatus ? "Sinh viên đã bổ sung hồ sơ" : "Sinh viên nộp đơn";
  if (toStatus === "NEEDS_SUPPLEMENT") {
    const types = (metadata?.requiredDocumentTypes || []).map((type) => (documentTypeLabels[type] || documentTypeLabels.OTHER).replace(/^[^C]/, (letter) => letter.toLocaleLowerCase("vi-VN")));
    return `UIT yêu cầu bổ sung ${types.join(", ") || "hồ sơ"}`;
  }
  return eventLabels[toStatus] || toStatus;
}

export const dueAtOf = (date) => `${date}T17:00:00+07:00`;

/** Same limits as the API, so the admin reads them before sending. */
export function noteError(note, subject = "Nội dung") {
  return note.trim().length < 5 ? `${subject} cần ít nhất 5 ký tự.` : "";
}

export function supplementErrors({ types, date, note }, now = Date.now()) {
  return {
    types: types.length ? "" : "Chọn ít nhất một loại tài liệu.",
    date: date && time(dueAtOf(date)) > now ? "" : "Hạn bổ sung là 17:00 ngày đã chọn và phải ở tương lai.",
    note: noteError(note),
  };
}
