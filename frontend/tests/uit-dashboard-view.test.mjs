import assert from "node:assert/strict";
import test from "node:test";

import { dashboardHeading, funnelRows, queueRows } from "../src/uit/uit-dashboard-view.js";

const idle = { total: 0, overdue: 0, oldestWaitingHours: null };
const queues = {
  uitApplications: { total: 6, overdue: 3, oldestWaitingHours: 50 },
  jobReviews: { total: 2, overdue: 1, companyCount: 2 },
  documentReviews: { total: 4, overdue: 0, oldestWaitingHours: 9 },
  internshipPlans: { total: 1, overdue: 0, oldestWaitingHours: 0 },
  placementConfirmations: idle,
};

test("queue rows show the wait, the overdue tag and the screen they open", () => {
  assert.deepEqual(queueRows(queues).map(({ route, detail, tag }) => [route, detail, tag]), [
    ["admin-applications", "Lâu nhất đã chờ 2 ngày", "3 quá hạn"],
    ["admin-jobs", "Từ 2 doanh nghiệp", "1 quá hạn"],
    ["admin-documents", "Lâu nhất đã chờ 9 giờ", "Đúng hạn"],
    ["admin-internships", "Vừa gửi đến", "Đúng hạn"],
    ["admin-placements", "Không có mục nào đang chờ", "Đã xong"],
  ]);
});

test("queues an older API does not send are left out", () => {
  const { uitApplications, jobReviews, placementConfirmations } = queues;
  assert.equal(queueRows({ uitApplications, jobReviews, placementConfirmations }).length, 3);
});

test("the heading names late work first, then waiting work, then none", () => {
  assert.deepEqual(dashboardHeading(queueRows(queues)), { title: "4 việc đã chờ quá 24 giờ", text: "Xử lý trước 3 hồ sơ ứng tuyển và 1 tin tuyển dụng." });
  assert.equal(dashboardHeading(queueRows({ documentReviews: queues.documentReviews })).title, "4 việc đang chờ UIT xử lý");
  assert.equal(dashboardHeading(queueRows({ documentReviews: idle })).title, "UIT đã xử lý hết việc");
});

test("the funnel keeps every step in order", () => {
  const rows = funnelRows([{ status: "CLOSED", count: 4 }, { status: "UIT_REVIEW", count: 1 }]);
  assert.deepEqual(rows.map(({ count, width }) => [count, width]), [[1, 25], [0, 0], [0, 0], [0, 0], [4, 100]]);
  assert.equal(funnelRows([])[0].width, 0);
});
