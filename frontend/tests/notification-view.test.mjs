import assert from "node:assert/strict";
import test from "node:test";

import { groupByDay, notificationRoute, noticeIcon } from "../src/notifications/notification-view.js";

test("groups by calendar day and drops empty groups", () => {
  const now = new Date(2026, 11, 26, 0, 30).getTime();
  const item = (id, day, hour) => ({ id, createdAt: new Date(2026, 11, day, hour, 10).toISOString() });
  const view = groupByDay([item("a", 26, 0), item("b", 25, 23), item("c", 25, 0), item("d", 24, 23)], now);
  assert.deepEqual(view.map(([label, entries]) => [label, entries.map(({ id }) => id)]), [["Hôm nay", ["a"]], ["Hôm qua", ["b", "c"]], ["Trước đó", ["d"]]]);
  assert.deepEqual(groupByDay([item("d", 1, 1)], now).map(([label]) => label), ["Trước đó"]);
});

test("orange icon only for what needs attention", () => {
  assert.equal(noticeIcon({ type: "STUDENT_DOCUMENT_REJECTED", resourceType: "STUDENT_DOCUMENT" }), "attention");
  assert.equal(noticeIcon({ type: "APPLICATION_NEEDS_SUPPLEMENT" }), "attention");
  assert.equal(noticeIcon({ type: "STUDENT_DOCUMENT_VERIFIED", resourceType: "STUDENT_DOCUMENT" }), "document");
  assert.equal(noticeIcon({ type: "INTERVIEW_INVITED", resourceType: "APPLICATION" }), "interview");
  assert.equal(noticeIcon({ type: "OFFER_AVAILABLE", resourceType: "APPLICATION" }), "job");
  assert.equal(noticeIcon({ type: "APPLICATION_COMPANY_REVIEWING", resourceType: "APPLICATION" }), "application");
});

test("student notifications open the matching screen", () => {
  const route = (notification) => notificationRoute("student", notification);
  assert.equal(route({ type: "INTERNSHIP_PLAN_APPROVED", resourceType: "INTERNSHIP_PLAN", deepLink: "/student/internships/1" }), "internships");
  assert.equal(route({ type: "INTERVIEW_INVITED", resourceType: "APPLICATION", deepLink: "/applications/1" }), "interviews");
  assert.equal(route({ type: "OFFER_AVAILABLE", resourceType: "APPLICATION", deepLink: "/applications/1" }), "applications");
  assert.equal(route({ type: "STUDENT_DOCUMENT_REJECTED", resourceType: "STUDENT_DOCUMENT", deepLink: "/profile" }), "profile");
});

test("company notifications open the matching screen with the right icon", () => {
  const check = (notification, route, icon) => assert.deepEqual([notificationRoute("company", notification), noticeIcon(notification)], [route, icon]);
  check({ type: "APPLICATION_RECEIVED", resourceType: "APPLICATION", deepLink: "/company/candidates/1" }, "company-candidates", "application");
  check({ type: "JOB_REVISION_REQUIRED", resourceType: "JOB_POST", deepLink: "/company/jobs/1" }, "company-jobs", "attention");
  check({ type: "JOB_APPROVED", resourceType: "JOB_POST", deepLink: "/company/jobs/1" }, "company-jobs", "job");
  check({ type: "INTERNSHIP_WEEKLY_LOG_SUBMITTED", resourceType: "INTERNSHIP_WEEKLY_LOG", deepLink: "/company/internships/1" }, "company-internships", "internship");
  check({ type: "OFFER_ACCEPTED", resourceType: "APPLICATION", deepLink: "/company/candidates/1" }, "company-candidates", "job");
});

test("UIT notifications open the matching screen with the right icon", () => {
  const check = (type, resourceType, deepLink, route, icon) => assert.deepEqual([notificationRoute("admin", { type, resourceType, deepLink }), noticeIcon({ type, resourceType })], [route, icon], type);
  check("JOB_PENDING_UIT_REVIEW", "JOB_POST", "/uit/jobs/review", "admin-jobs", "job");
  check("APPLICATION_SUBMITTED", "APPLICATION", "/uit/applications/1", "admin-applications", "application");
  check("APPLICATION_WITHDRAWN_RECORDED", "APPLICATION", "/uit/applications/1", "admin-applications", "application");
  check("STUDENT_DOCUMENT_PENDING_REVIEW", "STUDENT_DOCUMENT", "/uit/student-documents/1", "admin-documents", "document");
  check("PLACEMENT_CONFIRMATION_REQUIRED", "APPLICATION", "/uit/applications/1", "admin-placements", "job");
  check("OFFER_DECLINED_RECORDED", "APPLICATION", "/uit/applications/1", "admin-applications", "attention");
  check("INTERNSHIP_PLAN_COMPANY_CONFIRMED", "INTERNSHIP_PLAN", "/uit/internship-supervision/1", "admin-internships", "internship");
});
