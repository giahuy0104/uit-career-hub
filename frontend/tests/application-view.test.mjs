import assert from "node:assert/strict";
import test from "node:test";

import { applicationProgress, describeEvent, groupApplications } from "../src/student/application-view.js";

const event = (fromStatus, toStatus, createdAt, actorType = "UIT_ADMIN") => ({ fromStatus, toStatus, createdAt, actorType });
const submitted = event(null, "UIT_REVIEWING", "d1", "STUDENT");
const progress = (status, ...events) => applicationProgress({ status, submittedAt: "d1", timeline: [submitted, ...events] });

test("groups put what the student must do first and drop empty groups", () => {
  const groups = groupApplications([{ status: "WITHDRAWN" }, { status: "UIT_REVIEWING" }, { status: "OFFER_PENDING_STUDENT" }, { status: "HIRED" }]);
  assert.deepEqual(groups.map(({ key, items }) => [key, items.length]), [["action", 1], ["active", 1], ["ended", 2]]);
  assert.deepEqual(groupApplications([{ status: "UIT_REVIEWING" }]).map(({ key }) => key), ["active"]);
});

test("progress dates the finished steps and names the current one", () => {
  const steps = progress("COMPANY_REVIEWING", event("UIT_REVIEWING", "FORWARDED_TO_COMPANY", "d2"), event("FORWARDED_TO_COMPANY", "COMPANY_REVIEWING", "d3", "COMPANY"));
  assert.deepEqual(steps.map(({ state }) => state), ["done", "done", "current", "next", "next"]);
  assert.equal(steps[1].at, "d2");
  assert.equal(steps[2].note, "Doanh nghiệp đang xem");
});

test("a withdrawn application stops at the step it had reached", () => {
  const steps = progress("WITHDRAWN", event("UIT_REVIEWING", "FORWARDED_TO_COMPANY", "d2"), event("INTERVIEW_INVITED", "WITHDRAWN", "d4", "STUDENT"));
  assert.deepEqual(steps.map(({ state }) => state), ["done", "done", "done", "stopped", "next"]);
});

test("a hired application has every step done", () => {
  assert.ok(progress("HIRED", event("ACCEPTED_PENDING_UIT_CONFIRMATION", "HIRED", "d9")).every(({ state }) => state === "done"));
});

test("history tells a first submission from a resubmission and names the actor", () => {
  assert.deepEqual(describeEvent(submitted, "KMS"), { label: "Bạn đã nộp đơn", actor: "" });
  assert.equal(describeEvent(event("NEEDS_SUPPLEMENT", "UIT_REVIEWING", "d2", "STUDENT"), "KMS").label, "Bạn đã nộp bổ sung");
  assert.equal(describeEvent(event("COMPANY_REVIEWING", "INTERVIEW_INVITED", "d3", "COMPANY"), "KMS").actor, "KMS");
});
