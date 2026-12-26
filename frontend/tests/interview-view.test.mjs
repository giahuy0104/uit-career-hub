import assert from "node:assert/strict";
import test from "node:test";

import { interviewPlace, pastTag, splitInterviews, timeLeft, upcomingTag } from "../src/student/interview-view.js";

const now = new Date(2026, 11, 26, 22, 0).getTime();
const at = (day, hour, minute = 0) => new Date(2026, 11, day, hour, minute).toISOString();

test("upcoming is soonest first, past is latest first", () => {
  const { upcoming, past } = splitInterviews([
    { id: "later", status: "CONFIRMED", scheduledAt: at(30, 14) },
    { id: "old", status: "COMPLETED", scheduledAt: at(1, 9) },
    { id: "soon", status: "PENDING_STUDENT_CONFIRMATION", scheduledAt: at(28, 9) },
    { id: "cancelled", status: "CANCELLED", scheduledAt: at(29, 9) },
  ], now);
  assert.deepEqual(upcoming.map(({ id }) => id), ["soon", "later"]);
  assert.deepEqual(past.map(({ id }) => id), ["cancelled", "old"]);
});

test("a started interview stays on top for one hour so the link is still there", () => {
  const ids = (scheduledAt) => splitInterviews([{ id: "a", status: "CONFIRMED", scheduledAt }], now).upcoming.length;
  assert.equal(ids(at(26, 21, 30)), 1);
  assert.equal(ids(at(26, 20, 59)), 0);
  assert.equal(timeLeft({ scheduledAt: at(26, 21, 30) }, now), "Đã đến giờ");
});

test("time left counts calendar days", () => {
  assert.equal(timeLeft({ scheduledAt: at(26, 23) }, now), "Hôm nay");
  assert.equal(timeLeft({ scheduledAt: at(27, 8) }, now), "Ngày mai");
  assert.equal(timeLeft({ scheduledAt: at(29, 9) }, now), "Còn 3 ngày");
});

test("tags tell what happens next", () => {
  assert.deepEqual(upcomingTag({ status: "PENDING_STUDENT_CONFIRMATION" }), ["Chờ bạn xác nhận", "action"]);
  assert.equal(pastTag({ status: "CONFIRMED", applicationStatus: "INTERVIEW_INVITED" })[0], "Chờ kết quả");
  assert.equal(pastTag({ status: "COMPLETED", applicationStatus: "HIRED", recruitmentResult: { outcome: "PASS" } })[0], "Đạt");
  assert.equal(pastTag({ status: "COMPLETED", recruitmentResult: { outcome: "FAIL" } })[0], "Không đạt");
  assert.equal(pastTag({ status: "CANCELLED", applicationStatus: "WITHDRAWN" })[0], "Đã hủy");
  assert.equal(pastTag({ status: "CONFIRMED", applicationStatus: "WITHDRAWN" })[0], "Đã kết thúc");
});

test("place never shows an empty value", () => {
  assert.equal(interviewPlace({ mode: "ONSITE", location: null })[1], "Doanh nghiệp sẽ báo địa điểm");
  assert.equal(interviewPlace({ mode: "ONLINE", meetingUrl: "https://x.vn" })[1], "Họp qua liên kết");
});
