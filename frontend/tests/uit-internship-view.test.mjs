import assert from "node:assert/strict";
import test from "node:test";

import { filterInternships } from "../src/company/company-internship-view.js";
import { groupUitInternships, similarLogs, uitFirstTab, uitPlanSteps, uitRowNote, uitRowTags, withSignals } from "../src/uit/uit-internship-view.js";

const now = new Date("2026-12-28T03:00:00Z").getTime();
const item = (id, planStatus, { status = "STARTED", level, overdueLogs = 0, company = "c1", ...plan } = {}) => ({
  placement: { id, status, completedDate: "2026-11-10", student: { fullName: `Trần ${id}`, studentCode: `SV-${id}` }, job: { title: "Backend", company: { id: company } } },
  plan: planStatus && { status: planStatus, endDate: "2027-02-01", ...plan },
  availableActions: planStatus === "PENDING_UIT_REVIEW" ? ["APPROVE", "REQUEST_REVISION"] : [],
  risk: level ? { level } : null, overdueLogs,
});
const waiting = item("cho", "PENDING_UIT_REVIEW", { status: "HIRED", submittedAt: "2026-12-24T02:00:00Z", companyReviewedAt: "2026-12-26T02:00:00Z" });

test("mỗi sinh viên thuộc đúng một nhóm, kế hoạch chờ duyệt đứng đầu", () => {
  const items = [item("on", "APPROVED", { level: "LOW" }), item("xong", "APPROVED", { status: "COMPLETED", level: "HIGH" }), item("nguy-co", "APPROVED", { level: "HIGH" }),
    item("tre", "APPROVED", { overdueLogs: 1 }), item("cho-nguy-co", "PENDING_UIT_REVIEW", { level: "HIGH" }), waiting, item("moi", null, { level: "INSUFFICIENT_DATA" })];
  assert.deepEqual(groupUitInternships(items).map(({ key, items: list }) => [key, list.map(({ placement }) => placement.id)]),
    [["waiting", ["cho-nguy-co", "cho"]], ["watch", ["nguy-co", "tre"]], ["open", ["on", "moi"]], ["ended", ["xong"]]]);
});

test("nhãn và ghi chú trong danh sách", () => {
  const labels = (value) => uitRowTags(value).map(([label]) => label);
  assert.deepEqual(labels(waiting), ["Kế hoạch"]);
  assert.deepEqual(labels(item("a", "APPROVED", { level: "MEDIUM", overdueLogs: 1 })), ["Cần theo dõi", "1 nhật ký quá hạn"]);
  assert.deepEqual(labels(item("a", null)), ["Chưa nộp kế hoạch"]);
  assert.deepEqual(labels(item("a", "UIT_REVISION_REQUIRED")), ["Đang sửa kế hoạch"]);
  assert.equal(uitRowNote(item("a", "APPROVED"), now).label, "Đến 01/02/2027");
  assert.equal(uitRowNote(item("a", "APPROVED", { status: "HIRED" }), now).label, "Chưa bắt đầu");
  assert.equal(uitRowNote(item("a", "APPROVED", { status: "COMPLETED" }), now).label, "Hoàn thành 10/11/2026");
  assert.equal(uitRowNote(item("a", "APPROVED", { level: "HIGH" }), now), null);
  // Counted from when the plan reached UIT: the company's confirmation, or a later resubmission.
  assert.match(uitRowNote(waiting, now).label, /2 ngày/);
  assert.match(uitRowNote({ ...waiting, plan: { ...waiting.plan, submittedAt: "2026-12-27T01:00:00Z" } }, now).label, /26 giờ/);
});

test("cảnh báo sớm, quá hạn và nhật ký giống nhau gắn đúng sinh viên, thiếu dữ liệu vẫn chạy", () => {
  const side = (placementId, week) => ({ placementId, week, logId: `${placementId}-${week}`, studentName: `Tên ${placementId}`, studentCode: `SV-${placementId}` });
  const pairs = [{ similarity: 0.996, kind: "OTHER_STUDENT", first: side("b", 3), second: side("a", 2) }, { similarity: 0.9, kind: "SAME_STUDENT", first: side("a", 1), second: side("a", 4) }];
  assert.deepEqual(similarLogs(pairs, "a").map(({ text }) => text), ["Tuần 2 giống 100% tuần 3 của Tên b (SV-b)", "Tuần 1 giống 90% tuần 4 của chính sinh viên này"]);
  const { risk, riskModel, overdueLogs, similarLogs: logs } = withSignals([item("a", "APPROVED")], { risk: { model: { version: "1" }, items: [{ placementId: "a", level: "HIGH" }] }, similarity: { available: true, pairs }, overdue: [{ placement: { id: "a" } }, { placement: { id: "b" } }] })[0];
  assert.deepEqual([risk.level, riskModel.version, overdueLogs, logs.length], ["HIGH", "1", 1, 2]);
  const bare = withSignals([item("a", "APPROVED")])[0];
  assert.deepEqual([bare.risk, bare.overdueLogs, bare.similarLogs], [null, 0, []]);
});

test("bước duyệt nói theo góc nhìn của UIT", () => {
  assert.deepEqual(uitPlanSteps(waiting.plan).map(({ label, state, note }) => [label, state, note]).at(-1), ["UIT phê duyệt", "action", "Đang chờ bạn"]);
  assert.equal(uitPlanSteps({ status: "UIT_REVISION_REQUIRED" })[2].note, "Chờ sinh viên sửa");
  assert.equal(uitPlanSteps({ status: "COMPANY_REVISION_REQUIRED" })[1].note, "Chờ sinh viên sửa");
  assert.ok(uitPlanSteps({ status: "APPROVED" }).every(({ state }) => state === "done"));
});

test("tab mở đầu và lọc theo doanh nghiệp", () => {
  assert.equal(uitFirstTab(waiting), "plan");
  assert.equal(uitFirstTab(waiting, "INTERNSHIP_WEEKLY_LOG"), "logs");
  assert.equal(uitFirstTab(item("a", "APPROVED")), "logs");
  assert.equal(uitFirstTab(item("a", null)), "plan");
  assert.deepEqual(filterInternships([item("a", null), item("b", null, { company: "c2" })], "", "c2").map(({ placement }) => placement.id), ["b"]);
});
