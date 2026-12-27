import assert from "node:assert/strict";
import test from "node:test";

import { candidateTiming, describeCandidateEvent, filterCandidates, groupCandidates, localDay, offerFileError } from "../src/company/candidate-view.js";

const item = (id, status, day, extra = {}) => ({ id, status, lastTransitionAt: `2026-12-${day}T03:00:00Z`, student: { fullName: `Sinh viên ${id}`, studentCode: `2052${id}` }, job: { id: "j1", title: "Java Backend" }, ...extra });
const now = Date.parse("2026-12-27T03:00:00Z");

test("groups candidates by what the company has to do", () => {
  const groups = groupCandidates([item("a", "HIRED", "10"), item("b", "COMPANY_REVIEWING", "15"), item("c", "WITHDRAWN", "20"), item("d", "FORWARDED_TO_COMPANY", "14")]);
  assert.deepEqual(groups.map(({ key, items }) => [key, items.map(({ id }) => id)]), [["pending", ["d", "b"]], ["result", ["c", "a"]]]);
});

test("fit rank reorders inside a group and leaves unranked candidates last", () => {
  const items = [item("a", "COMPANY_REVIEWING", "10"), item("b", "COMPANY_REVIEWING", "11"), item("c", "COMPANY_REVIEWING", "12")];
  assert.deepEqual(groupCandidates(items, new Map([["c", 1], ["b", 2]]))[0].items.map(({ id }) => id), ["c", "b", "a"]);
});

test("filters by name, student code, position and job", () => {
  const items = [item("a", "HIRED", "10"), item("b", "HIRED", "10", { job: { id: "j2", title: "DevOps" } })];
  const ids = (...args) => filterCandidates(items, ...args).map(({ id }) => id);
  assert.deepEqual(ids("  SINH VIÊN a ", ""), ["a"]);
  assert.deepEqual(ids("2052b", ""), ["b"]);
  assert.deepEqual(ids("devops", ""), ["b"]);
  assert.deepEqual(ids("", "j1"), ["a"]);
  assert.deepEqual(ids("devops", "j1"), []);
});

test("timing shows the wait, the interview, then the result", () => {
  assert.deepEqual(candidateTiming(item("a", "COMPANY_REVIEWING", "15"), undefined, now), { label: "Chờ 12 ngày", late: true });
  const invited = item("a", "INTERVIEW_INVITED", "18");
  assert.deepEqual(candidateTiming(invited, { scheduledAt: "2026-12-24T02:30:00Z" }, now), { label: "Chờ bạn ghi kết quả", late: true });
  assert.equal(candidateTiming(invited, { scheduledAt: "2026-12-29T02:30:00Z" }, now).late, false);
  assert.equal(candidateTiming(invited, undefined, now).label, "");
  assert.match(candidateTiming(item("a", "HIRED", "18"), undefined, now).label, /^18\/12\/2026$/);
});

test("history is written from the company's side", () => {
  assert.equal(describeCandidateEvent({ fromStatus: null, toStatus: "UIT_REVIEWING" }), "Sinh viên nộp đơn");
  assert.equal(describeCandidateEvent({ fromStatus: "NEEDS_SUPPLEMENT", toStatus: "UIT_REVIEWING" }), "Sinh viên nộp bổ sung");
  assert.equal(describeCandidateEvent({ toStatus: "WITHDRAWN", actorType: "SYSTEM" }), "Đơn được đóng lại");
});

test("local day does not slip back before 07:00 and crosses the year", () => {
  assert.equal(localDay(0, new Date(2026, 11, 27, 1, 30)), "2026-12-27");
  assert.equal(localDay(1, new Date(2026, 11, 31, 23, 59)), "2027-01-01");
});

test("offer file must be a PDF of at most 10 MB", () => {
  const file = (over) => ({ name: "offer.pdf", type: "application/pdf", size: 1000, ...over });
  assert.equal(offerFileError(file()), "");
  assert.equal(offerFileError(file({ size: 10 * 1024 * 1024 })), "");
  assert.notEqual(offerFileError(file({ size: 10 * 1024 * 1024 + 1 })), "");
  assert.notEqual(offerFileError(file({ size: 0 })), "");
  assert.notEqual(offerFileError(file({ name: "offer.docx" })), "");
});
