import assert from "node:assert/strict";
import test from "node:test";

import { dayFromNow, emptyFilters, filterChips, filterErrors, forecastReasons, needsReminder, reportFacts, reportStatuses, reportStatusTag, stalledTag, statusBars, usedFilters } from "../src/uit/report-view.js";

test("nhãn bộ lọc và kiểm tra khoảng ngày", () => {
  assert.deepEqual(filterChips(emptyFilters, []), []);
  const filters = { ...emptyFilters, fromDate: "2026-12-01", companyId: "c1", status: "HIRED", opportunityType: "INTERNSHIP" };
  assert.deepEqual(filterChips(filters, [{ id: "c1", name: "VNG" }]).map(({ label }) => label), ["Nộp từ: 01/12/2026", "Doanh nghiệp: VNG", "Trạng thái: Đã được nhận", "Loại cơ hội: Thực tập"]);
  assert.deepEqual(usedFilters({ ...emptyFilters, cohort: "2022", query: "" }), { cohort: "2022" });
  assert.deepEqual(filterErrors({ fromDate: "2026-12-02", toDate: "2026-12-01" }), { toDate: "Chọn ngày sau ngày bắt đầu." });
  assert.deepEqual(filterErrors({ fromDate: "2026-12-01", toDate: "2026-12-01" }), {});
});

test("con số tổng và biểu đồ trạng thái", () => {
  assert.deepEqual(reportFacts({ totalApplications: 1021, uniqueStudents: 11, companyCount: 5, hiredCount: 6, hiredRate: 6 / 21 }).map(([, value]) => value), ["1.021", "11", "5", "6 (28,6%)"]);
  assert.deepEqual(statusBars([{ status: "WITHDRAWN", count: 1 }, { status: "HIRED", count: 4 }]).map(({ label, share }) => [label, share]), [["Đã được nhận", 1], ["Đã rút đơn", .25]]);
  assert.deepEqual(statusBars([]), []);
  assert.equal(Object.keys(reportStatuses).length, 13);
  assert.deepEqual(["HIRED", "UIT_REVIEWING", "COMPANY_REVIEWING", "WITHDRAWN"].map((status) => reportStatusTag(status)[1]), ["good", "action", "active", "ended"]);
});

test("lý do dự báo viết thành câu, bỏ yếu tố không biết", () => {
  assert.equal(forecastReasons([{ feature: "rejections", value: 3 }, { feature: "has_verified_cv", value: 0 }, { feature: "la", value: 1 }, { feature: "weeks_left", value: 12 }]), "3 hồ sơ không đạt, chưa có CV đã xác minh, còn 12 tuần.");
  assert.equal(forecastReasons([{ feature: "has_verified_cv", value: 1 }]), "Có CV đã xác minh.");
  assert.equal(forecastReasons([]), "");
});

test("hồ sơ cần nhắc và ngày mặc định của dự báo", () => {
  assert.deepEqual(needsReminder([{ level: "HIGH" }, { level: "LOW" }, { level: "MEDIUM" }]).length, 2);
  assert.deepEqual(stalledTag({ level: "HIGH", probability: .784 }), ["Dễ bị bỏ quên 78%", "bad"]);
  assert.equal(dayFromNow(84, new Date(2026, 11, 28, 1)), "2027-03-22");
  assert.equal(dayFromNow(0, new Date(2026, 11, 28, 1)), "2026-12-28");
});
