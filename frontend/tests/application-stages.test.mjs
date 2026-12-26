import assert from "node:assert/strict";
import test from "node:test";

import { applicationStages } from "../src/dashboard/application-stages.js";

const states = (status) => applicationStages(status, status).map(({ state }) => state);

test("shows done, current and remaining steps", () => {
  assert.deepEqual(states("UIT_REVIEWING"), ["done", "current", "next", "next"]);
  assert.deepEqual(states("COMPANY_REVIEWING"), ["done", "done", "current", "next"]);
  assert.deepEqual(states("HIRED"), ["done", "done", "done", "finished"]);
});

test("a stopped application has no next step and does not claim UIT approval it cannot know", () => {
  assert.deepEqual(states("NOT_SUITABLE"), ["done", "done", "stopped"]);
  assert.deepEqual(states("WITHDRAWN"), ["done", "stopped"]);
});
