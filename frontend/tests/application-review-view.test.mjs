import assert from "node:assert/strict";
import test from "node:test";

import { describeReviewEvent, filterReviews, forwardReadiness, groupReviews, reviewTiming, supplementErrors, wasSupplemented } from "../src/uit/application-review-view.js";

const now = Date.parse("2026-12-28T10:00:00+07:00");
const ago = (hours) => new Date(now - hours * 3600000).toISOString();
const sinceOf = (item) => item.lastTransitionAt;
const application = (id, hours, extra = {}) => ({
  id, lastTransitionAt: ago(hours), timeline: [{ fromStatus: null, toStatus: "UIT_REVIEWING" }],
  documents: [{ documentType: "CV" }],
  student: { fullName: "Đỗ Minh Quân", studentCode: "DEMO-01", academicStatus: "ACTIVE" },
  job: { title: "Thực tập sinh DevOps", company: { id: "c1", name: "Sông Hàn" } }, ...extra,
});

test("waiting time turns late after 24 hours, like the overview", () => {
  assert.deepEqual(reviewTiming(ago(0.5), now), { label: "Vừa gửi đến", late: false });
  assert.deepEqual(reviewTiming(ago(24), now), { label: "Chờ 24 giờ", late: false });
  assert.deepEqual(reviewTiming(ago(24.1), now), { label: "Chờ 24 giờ", late: true });
  assert.equal(reviewTiming(ago(72), now).label, "Chờ 3 ngày");
});

test("late applications come first, longest wait on top, empty groups are left out", () => {
  const groups = groupReviews([application("new", 2), application("late", 30), application("oldest", 80)], sinceOf, now);
  assert.deepEqual(groups.map(({ key, items }) => [key, items.map(({ id }) => id)]), [["late", ["oldest", "late"]], ["new", ["new"]]]);
  assert.deepEqual(groupReviews([application("new", 2)], sinceOf, now).map(({ key }) => key), ["new"]);
});

test("search covers name, code and job; company filter is separate", () => {
  const items = [application("a", 1)];
  for (const query of ["quân", " demo-01 ", "devops"]) assert.equal(filterReviews(items, query, "").length, 1);
  assert.equal(filterReviews(items, "", "c2").length, 0);
});

test("forwarding needs a CV and an active student", () => {
  assert.equal(forwardReadiness(application("a", 1, { documents: [] })).ready, false);
  assert.equal(forwardReadiness(application("a", 1, { student: { academicStatus: "SUSPENDED" } })).ready, false);
  const result = forwardReadiness(application("a", 1), [{ severity: "HIGH" }, { severity: "MEDIUM" }, { severity: "LOW" }]);
  assert.equal(result.ready, true);
  assert.match(result.text, /Nên xem 2 mục/);
  assert.doesNotMatch(forwardReadiness(application("a", 1), [{ severity: "LOW" }]).text, /Nên xem/);
});

test("history names the documents UIT asked for", () => {
  const asked = { fromStatus: "UIT_REVIEWING", toStatus: "NEEDS_SUPPLEMENT", metadata: { requiredDocumentTypes: ["CV", "TRANSCRIPT"] } };
  assert.equal(describeReviewEvent(asked), "UIT yêu cầu bổ sung CV ứng tuyển, bảng điểm");
  assert.equal(describeReviewEvent({ ...asked, metadata: null }), "UIT yêu cầu bổ sung hồ sơ");
  assert.equal(describeReviewEvent({ fromStatus: "NEEDS_SUPPLEMENT", toStatus: "UIT_REVIEWING" }), "Sinh viên đã bổ sung hồ sơ");
  assert.equal(wasSupplemented(application("a", 1, { timeline: [asked] })), true);
});

test("supplement request is checked before sending", () => {
  const good = { types: ["CV"], date: "2026-12-28", note: "Nộp lại CV" };
  assert.deepEqual(supplementErrors(good, now), { types: "", date: "", note: "" });
  assert.ok(supplementErrors(good, now + 8 * 3600000).date); // 17:00 today has passed
  const bad = supplementErrors({ types: [], date: "", note: " ab " }, now);
  assert.ok(bad.types && bad.date && bad.note);
});
