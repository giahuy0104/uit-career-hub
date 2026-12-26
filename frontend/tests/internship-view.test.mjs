import assert from "node:assert/strict";
import test from "node:test";

import { daysOverdue, initialTab, logTag, missingFields, planSteps, requiredLogFields, tabTags } from "../src/student/internship-view.js";

const states = (plan) => planSteps(plan).map(({ state }) => state);

test("plan steps follow who has to act", () => {
  assert.deepEqual(states(null), ["current", "next", "next"]);
  assert.deepEqual(states({ status: "PENDING_COMPANY_REVIEW" }), ["done", "current", "next"]);
  assert.deepEqual(states({ status: "COMPANY_REVISION_REQUIRED" }), ["done", "action", "next"]);
  assert.deepEqual(states({ status: "UIT_REVISION_REQUIRED" }), ["done", "done", "action"]);
  assert.deepEqual(states({ status: "APPROVED" }), ["done", "done", "done"]);
  // A date from an earlier round is not shown on a step that is open again.
  assert.equal(planSteps({ status: "PENDING_UIT_REVIEW", uitReviewedAt: "2026-12-16" })[2].at, undefined);
});

test("tabs only call out what the student still has to do", () => {
  const item = (status, placementStatus = "STARTED") => ({ plan: status && { status }, placement: { status: placementStatus } });
  assert.deepEqual(tabTags(item("APPROVED"), { overdue: 2, needsRevision: 1 }), { logs: ["2 quá hạn", "bad"], plan: null });
  assert.deepEqual(tabTags(item("UIT_REVISION_REQUIRED"), { overdue: 0, needsRevision: 1 }), { logs: ["1 cần sửa", "action"], plan: ["Cần chỉnh sửa", "action"] });
  assert.deepEqual(tabTags(item(null), { overdue: 0 }).plan, ["Chưa nộp", "action"]);
  assert.deepEqual(tabTags(item(null, "COMPLETED"), { overdue: 0 }), { logs: null, plan: null });
});

test("the screen opens on the notification's tab, then on what needs work", () => {
  const action = ["x", "action"];
  assert.equal(initialTab({ plan: action, logs: null }), "plan");
  assert.equal(initialTab({ plan: action, logs: action }), "logs");
  assert.equal(initialTab({ plan: null, logs: null }), "logs");
  assert.equal(initialTab({ plan: action, logs: null }, "INTERNSHIP_WEEKLY_LOG"), "logs");
  assert.equal(initialTab({ plan: null, logs: action }, "INTERNSHIP_PLAN"), "plan");
});

test("log helpers", () => {
  assert.equal(daysOverdue("2026-12-09", new Date(2026, 11, 26, 23, 59)), 17);
  assert.equal(daysOverdue("2026-12-09", new Date(2026, 11, 9, 8)), 0);
  assert.deepEqual(logTag({ status: "DRAFT", overdue: true }), ["Quá hạn", "bad"]);
  assert.deepEqual(missingFields({ workSummary: "a", outcomes: "  ", nextPlan: "" }, requiredLogFields), ["outcomes", "nextPlan"]);
});
