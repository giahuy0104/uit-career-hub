import { formatDate, opportunityLabels, workModeLabels } from "../student/labels.js";
import { formatInterviewTime as formatDateTime, localDay } from "../company/candidate-view.js";

export function filterJobReviews(items, query, companyId) {
  const keyword = query.trim().toLocaleLowerCase("vi-VN");
  return items.filter(({ title, company }) => (!companyId || company.id === companyId)
    && `${title} ${company.name}`.toLocaleLowerCase("vi-VN").includes(keyword));
}

/** Whether UIT may approve, and the lines above the buttons. `checks` is null until the automatic check answers. */
export function approvalReadiness(job, checks, today = localDay()) {
  if (job.deadline < today) return { ready: false, title: "Chưa thể duyệt", text: "Tin đã hết hạn nộp. Hãy yêu cầu doanh nghiệp sửa hạn." };
  const toRead = (checks || []).filter(({ severity }) => severity !== "LOW").length;
  const revised = job.latestReview ? "Doanh nghiệp đã sửa tin và gửi lại" : "";
  const text = "Duyệt xong, tin hiện ngay cho sinh viên đến hết hạn nộp.";
  if (toRead) return { ready: true, title: `Nên xem ${toRead} mục trước khi duyệt`, text: revised ? `${revised}. ${text}` : text };
  return { ready: true, title: revised || "Tin đang chờ UIT duyệt", text };
}

export const jobFacts = (job) => [
  ["Loại cơ hội", opportunityLabels[job.opportunityType] || job.opportunityType],
  ["Hình thức", workModeLabels[job.workMode] || job.workMode],
  ["Số lượng", `${job.positions} vị trí`],
  ["Hạn nộp", formatDate(job.deadline)],
  ["Địa điểm", job.location],
  ["Ngày gửi", formatDateTime(job.submittedAt)],
];

const statusLabels = { PENDING_UIT_REVIEW: "chờ UIT duyệt", RECRUITING: "đang tuyển", REVISION_REQUIRED: "cần chỉnh sửa", REJECTED: "đã từ chối", CLOSED: "đã đóng", EXPIRED: "hết hạn", PAUSED: "tạm dừng" };

export const describeSimilar = ({ company, sameCompany, similarity, status }) =>
  `${company}, ${sameCompany ? "cùng doanh nghiệp" : "doanh nghiệp khác"}. Giống ${Math.round(similarity * 100)}%, ${statusLabels[status] || status}.`;
