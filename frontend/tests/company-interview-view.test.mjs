import assert from "node:assert/strict";
import test from "node:test";

import { companyInterviewPlace, companyPastTag, companyUpcomingTag, groupCompanyInterviews } from "../src/company/company-interview-view.js";

const now = new Date(2026, 11, 27, 12, 0).getTime();
const at = (hours) => new Date(now + hours * 3_600_000).toISOString();
const interview = (id, hours, extra = {}) => ({ id, scheduledAt: at(hours), status: "CONFIRMED", applicationStatus: "INTERVIEW_INVITED", ...extra });

test("mỗi buổi thuộc đúng một nhóm và xếp theo thứ tự cần xử lý", () => {
  const groups = groupCompanyInterviews([
    interview("xa", 72), interview("gan", 24, { status: "PENDING_STUDENT_CONFIRMATION" }), interview("dang-dien-ra", -0.5),
    interview("cho-moi", -5), interview("cho-lau", -48, { status: "PENDING_STUDENT_CONFIRMATION" }),
    interview("huy", 24, { status: "CANCELLED", applicationStatus: "WITHDRAWN" }), interview("dat", -200, { status: "COMPLETED", applicationStatus: "HIRED", recruitmentResult: { outcome: "PASS" } }),
  ], now);
  const ids = (key) => groups[key].map(({ id }) => id);
  assert.deepEqual(ids("awaiting"), ["cho-lau", "cho-moi"]);
  assert.deepEqual(ids("upcoming"), ["dang-dien-ra", "gan", "xa"]);
  assert.deepEqual(ids("past"), ["huy", "dat"]);
});

test("đã ghi kết quả sớm thì không còn là lịch sắp tới", () => {
  const { upcoming, past } = groupCompanyInterviews([interview("som", 24, { applicationStatus: "OFFER_PENDING_STUDENT", recruitmentResult: { outcome: "PASS" } })], now);
  assert.equal(upcoming.length, 0);
  assert.equal(past.length, 1);
});

test("nhãn và địa điểm viết cho doanh nghiệp", () => {
  assert.deepEqual(companyUpcomingTag({ status: "CONFIRMED" }), ["Sinh viên đã xác nhận", "good"]);
  assert.equal(companyPastTag({ recruitmentResult: { outcome: "FAIL" } })[0], "Chưa đạt");
  assert.equal(companyPastTag({ status: "CANCELLED" })[0], "Đã hủy");
  assert.equal(companyInterviewPlace({ mode: "PHONE" })[1], "Bạn gọi cho sinh viên");
});
