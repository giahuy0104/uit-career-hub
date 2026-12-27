import { opportunityLabels, workModeLabels } from "../student/labels.js";
import { localDay } from "./candidate-view.js";

/** Label and tag colour of every job post status. The colours are those of `.application-tag`. */
export const jobPostLabels = {
  REVISION_REQUIRED: ["UIT cần bạn sửa", "action"],
  DRAFT: ["Bản nháp", "ended"],
  PENDING_UIT_REVIEW: ["Chờ UIT duyệt", "active"],
  RECRUITING: ["Đang tuyển", "good"],
  PAUSED: ["Tạm dừng", "ended"],
  EXPIRED: ["Hết hạn", "ended"],
  CLOSED: ["Đã đóng", "ended"],
  REJECTED: ["UIT từ chối", "ended"],
};

export const isEditable = (job) => job.status === "DRAFT" || job.status === "REVISION_REQUIRED";
export const jobKind = (job) => `${opportunityLabels[job.opportunityType]}, ${workModeLabels[job.workMode].toLocaleLowerCase("vi-VN")}`;

const time = (value) => new Date(value || 0).getTime();
const stageOf = ({ status }) => ["DRAFT", "REVISION_REQUIRED"].includes(status) ? "todo"
  : status === "PENDING_UIT_REVIEW" ? "review" : status === "RECRUITING" ? "open" : "ended";

export function groupJobPosts(jobs) {
  return [
    { key: "todo", label: "Cần bạn hoàn thiện", sort: (a, b) => (b.status === "REVISION_REQUIRED") - (a.status === "REVISION_REQUIRED") || time(b.updatedAt) - time(a.updatedAt) },
    { key: "review", label: "Chờ UIT duyệt", sort: (a, b) => time(a.submittedAt) - time(b.submittedAt) },
    { key: "open", label: "Đang tuyển", sort: (a, b) => time(a.deadline) - time(b.deadline) },
    { key: "ended", label: "Đã kết thúc", sort: (a, b) => time(b.deadline) - time(a.deadline) },
  ].map(({ key, label, sort }) => ({ key, label, items: jobs.filter((job) => stageOf(job) === key).sort(sort) }))
    .filter((group) => group.items.length);
}

export function filterJobPosts(jobs, query, status) {
  const keyword = query.trim().toLocaleLowerCase("vi-VN");
  return jobs.filter((job) => (!status || job.status === status) && job.title.toLocaleLowerCase("vi-VN").includes(keyword));
}

/** Days until a yyyy-mm-dd deadline, counted in local calendar days. */
export function daysLeft(deadline, now = new Date()) {
  return Math.round((Date.parse(deadline) - Date.parse(localDay(0, now))) / 86_400_000);
}

export function describeDeadline(deadline, now) {
  const days = daysLeft(deadline, now);
  return days < 0 ? "Đã quá hạn nộp" : days === 0 ? "Hạn nộp hôm nay" : `Còn ${days} ngày`;
}

export function emptyJobForm(job, now) {
  return {
    title: job?.title || "",
    opportunityType: job?.opportunityType || "INTERNSHIP",
    workMode: job?.workMode || "HYBRID",
    location: job?.location || "",
    positions: job?.positions || 1,
    deadline: job?.deadline || localDay(30, now),
    description: job?.description || "",
    requirements: job?.requirements || "",
    benefits: job?.benefits || "",
    categoryIds: job?.categories?.map((item) => item.id) || [],
    skillIds: job?.skills?.map((item) => item.id) || [],
  };
}

/** The limits of the backend's JobDraftRequest, as one message per field, in the order of the form. */
export function jobFormErrors(form) {
  const errors = {};
  const atLeast = (key, length, message) => { if (form[key].trim().length < length) errors[key] = message; };
  const positions = Number(form.positions);
  atLeast("title", 5, "Nhập tên vị trí, ít nhất 5 ký tự.");
  atLeast("location", 2, "Nhập địa điểm làm việc.");
  if (!Number.isInteger(positions) || positions < 1 || positions > 1000) errors.positions = "Nhập số từ 1 đến 1000.";
  if (!form.deadline) errors.deadline = "Chọn hạn ứng tuyển.";
  atLeast("description", 20, "Mô tả công việc cần ít nhất 20 ký tự.");
  atLeast("requirements", 10, "Yêu cầu ứng viên cần ít nhất 10 ký tự.");
  return errors;
}
