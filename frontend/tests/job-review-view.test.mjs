import assert from "node:assert/strict";
import test from "node:test";

import { approvalReadiness, describeSimilar, filterJobReviews, jobFacts } from "../src/uit/job-review-view.js";

const today = "2026-12-28";
const job = { title: "Thực tập sinh Data Analyst", company: { id: "c1", name: "Sông Hàn Software" }, deadline: today, latestReview: null, opportunityType: "INTERNSHIP", workMode: "ONSITE", positions: 2, location: "Thủ Đức", submittedAt: "2026-12-27T04:05:00Z" };

test("search covers the title and the company", () => {
  for (const query of ["data", " sông hàn "]) assert.equal(filterJobReviews([job], query, "").length, 1);
  assert.equal(filterJobReviews([job], "", "c2").length, 0);
});

test("an expired post cannot be approved; the last day still can", () => {
  assert.equal(approvalReadiness({ ...job, deadline: "2026-12-27" }, [], today).ready, false);
  assert.equal(approvalReadiness(job, [], today).ready, true);
});

test("the heading counts what to read and says when the post was revised", () => {
  const checks = [{ severity: "HIGH" }, { severity: "MEDIUM" }, { severity: "LOW" }];
  assert.equal(approvalReadiness(job, null, today).title, "Tin đang chờ UIT duyệt");
  assert.equal(approvalReadiness(job, checks, today).title, "Nên xem 2 mục trước khi duyệt");
  const revised = { ...job, latestReview: { note: "Sửa hạn", createdAt: "2026-12-24T07:20:00Z" } };
  assert.equal(approvalReadiness(revised, [], today).title, "Doanh nghiệp đã sửa tin và gửi lại");
  assert.match(approvalReadiness(revised, checks, today).text, /^Doanh nghiệp đã sửa tin/);
});

test("facts and similar posts read as plain Vietnamese", () => {
  assert.deepEqual(jobFacts(job).slice(0, 4), [["Loại cơ hội", "Thực tập"], ["Hình thức", "Tại văn phòng"], ["Số lượng", "2 vị trí"], ["Hạn nộp", "28/12/2026"]]);
  assert.equal(describeSimilar({ company: "FPT", sameCompany: false, similarity: 0.927, status: "RECRUITING" }), "FPT, doanh nghiệp khác. Giống 93%, đang tuyển.");
});
