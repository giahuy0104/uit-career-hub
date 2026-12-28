import assert from "node:assert/strict";
import test from "node:test";

import { acceptedTiming, confirmedText, describePlacementEvent, groupPlacements, placementHeading, transitionErrors } from "../src/uit/placement-view.js";

const now = Date.parse("2026-12-28T05:00:00Z");
const ago = (hours) => new Date(now - hours * 3600e3).toISOString();
const ids = (groups) => groups.map(({ label, items }) => [label, items.map(({ id }) => id)]);

test("waiting students group by age, oldest first", () => {
  const items = [{ id: "a", lastTransitionAt: ago(2) }, { id: "b", lastTransitionAt: ago(30) }, { id: "c", lastTransitionAt: ago(60) }];
  assert.deepEqual(ids(groupPlacements(items, "PENDING", now)), [["Chờ quá 24 giờ", ["c", "b"]], ["Mới nhận lời", ["a"]]]);
  assert.deepEqual(acceptedTiming(ago(0.5), now), { label: "Vừa nhận lời", late: false });
  assert.equal(acceptedTiming(ago(48), now).late, true);
});

test("internships start with the earliest start, completed ones with the latest completion", () => {
  assert.deepEqual(ids(groupPlacements([{ id: "a", expectedStartDate: "2026-02-01" }, { id: "b", expectedStartDate: "2026-01-01" }], "HIRED")), [["Chờ bắt đầu", ["b", "a"]]]);
  assert.deepEqual(ids(groupPlacements([{ id: "a", completedDate: "2026-02-01" }, { id: "b", completedDate: "2026-03-01" }], "COMPLETED")), [["Đã hoàn thành", ["b", "a"]]]);
  assert.deepEqual(groupPlacements([], "STARTED"), []);
});

test("the heading names the evaluation still missing", () => {
  assert.match(placementHeading({ status: "COMPLETED", evaluations: { company: null, student: null } }).text, /doanh nghiệp và sinh viên/);
  assert.match(placementHeading({ status: "COMPLETED", evaluations: { company: { id: "1" }, student: null } }).text, /của sinh viên\.$/);
  assert.match(placementHeading({ status: "COMPLETED", evaluations: { company: { id: "1" }, student: { id: "2" } } }).title, /đủ hai phiếu/);
});

test("the confirmation is dated by when UIT confirmed, not by the planned start", () => {
  const event = { effectiveDate: "2027-01-04", createdAt: "2026-12-28T05:00:00Z", actorName: "UIT_ADMIN" };
  assert.deepEqual(describePlacementEvent({ ...event, toStatus: "HIRED" }), { label: "UIT xác nhận nơi thực tập", date: event.createdAt, actor: "UIT" });
  assert.equal(describePlacementEvent({ ...event, toStatus: "STARTED" }).date, "2027-01-04");
});

test("dates and notes follow the limits of the API", () => {
  const limits = { today: "2026-12-28", startDate: "2026-09-07" };
  assert.deepEqual(transitionErrors({ date: "2026-12-28", note: "" }, limits), { date: "", note: "" });
  assert.match(transitionErrors({ date: "2026-12-29", note: "" }, limits).date, /tương lai/);
  assert.match(transitionErrors({ date: "2026-09-06", note: "" }, limits).date, /trước ngày bắt đầu/);
  assert.match(transitionErrors({ date: "", note: "abc" }, limits).note, /5 ký tự/);
});

test("the message counts the applications closed with it", () => {
  assert.equal(confirmedText("Lan"), "Đã xác nhận nơi thực tập của Lan.");
  assert.equal(confirmedText("Lan", 2), "Đã xác nhận nơi thực tập của Lan và đóng 2 đơn khác.");
});
