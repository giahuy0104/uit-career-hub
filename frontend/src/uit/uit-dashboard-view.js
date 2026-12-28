const queueKinds = [
  { key: "uitApplications", route: "admin-applications", title: "Hồ sơ ứng tuyển chờ duyệt", unit: "hồ sơ ứng tuyển" },
  { key: "jobReviews", route: "admin-jobs", title: "Tin tuyển dụng chờ duyệt", unit: "tin tuyển dụng" },
  { key: "documentReviews", route: "admin-documents", title: "Tài liệu chờ xác minh", unit: "tài liệu" },
  { key: "internshipPlans", route: "admin-internships", title: "Kế hoạch thực tập chờ duyệt", unit: "kế hoạch thực tập" },
  { key: "placementConfirmations", route: "admin-placements", title: "Kết quả nhận việc chờ xác nhận", unit: "kết quả nhận việc" },
];

const funnelSteps = [
  ["UIT_REVIEW", "UIT duyệt"],
  ["COMPANY_REVIEW", "Doanh nghiệp xem xét"],
  ["INTERVIEW", "Phỏng vấn"],
  ["OFFER_OR_HIRED", "Offer và nhận việc"],
  ["CLOSED", "Đã kết thúc"],
];

function waitingDetail({ total, oldestWaitingHours, companyCount }) {
  if (!total) return "Không có mục nào đang chờ";
  if (companyCount) return `Từ ${companyCount} doanh nghiệp`;
  if (oldestWaitingHours == null) return "";
  if (oldestWaitingHours < 1) return "Vừa gửi đến";
  return `Lâu nhất đã chờ ${oldestWaitingHours < 24 ? `${oldestWaitingHours} giờ` : `${Math.floor(oldestWaitingHours / 24)} ngày`}`;
}

/** Rows of "Cần UIT xử lý". A queue the API does not send yet is left out rather than shown as empty. */
export function queueRows(queues) {
  return queueKinds.filter(({ key }) => queues[key]).map((kind) => {
    const queue = queues[kind.key];
    const overdue = queue.overdue || 0;
    const [tag, tone] = overdue ? [`${overdue} quá hạn`, "late"] : queue.total ? ["Đúng hạn", "success"] : ["Đã xong", "neutral"];
    return { ...kind, total: queue.total, overdue, detail: waitingDetail(queue), tag, tone };
  });
}

function joinList(parts) {
  return parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} và ${parts.at(-1)}`;
}

/** Heading of the overview: what is late comes first, then what is waiting. */
export function dashboardHeading(rows) {
  const late = rows.filter(({ overdue }) => overdue);
  const count = (list, field) => list.reduce((sum, row) => sum + row[field], 0);
  if (late.length) return {
    title: `${count(late, "overdue")} việc đã chờ quá 24 giờ`,
    text: `Xử lý trước ${joinList(late.map(({ overdue, unit }) => `${overdue} ${unit}`))}.`,
  };
  const waiting = count(rows, "total");
  if (waiting) return { title: `${waiting} việc đang chờ UIT xử lý`, text: "Chưa có việc nào chờ quá 24 giờ." };
  return { title: "UIT đã xử lý hết việc", text: "Có hồ sơ, tin tuyển dụng hoặc tài liệu mới thì sẽ hiện ở đây." };
}

/** All five steps in order; the API leaves out steps without applications. */
export function funnelRows(funnel) {
  const counts = Object.fromEntries(funnel.map(({ status, count }) => [status, count]));
  const maximum = Math.max(1, ...Object.values(counts));
  return funnelSteps.map(([status, label]) => ({ status, label, count: counts[status] || 0, width: Math.round(((counts[status] || 0) / maximum) * 100) }));
}
