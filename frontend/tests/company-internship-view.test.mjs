import assert from "node:assert/strict";
import test from "node:test";

import { companyLogTag, companyPlanSteps, filterInternships, firstTab, groupInternships, internshipTags } from "../src/company/company-internship-view.js";

const item = (id, planStatus, { status = "STARTED", logs = 0, actions = [] } = {}) => ({
  placement: { id, status, completedDate: "2026-11-10", student: { fullName: `Trần ${id}`, studentCode: `SV-${id}` }, job: { title: "Backend" } },
  plan: planStatus && { status: planStatus, endDate: "2027-02-01" }, availableActions: actions, logsAwaitingCompany: logs,
});
const waitingPlan = item("ke-hoach", "PENDING_COMPANY_REVIEW", { status: "HIRED", actions: ["CONFIRM", "REQUEST_REVISION"] });

test("mỗi sinh viên thuộc đúng một nhóm, việc cần xác nhận đứng đầu", () => {
  const items = [item("sua", "UIT_REVISION_REQUIRED"), waitingPlan, item("nhat-ky", "APPROVED", { logs: 2 }), item("xong", "APPROVED", { status: "COMPLETED" }), item("xong-con-no", "APPROVED", { status: "COMPLETED", logs: 1 }), item("moi", null)];
  assert.deepEqual(groupInternships(items).map(({ key, items: list }) => [key, list.map(({ placement }) => placement.id)]),
    [["waiting", ["ke-hoach", "nhat-ky", "xong-con-no"]], ["open", ["sua", "moi"]], ["ended", ["xong"]]]);
});

test("nhãn trong danh sách nói việc cần làm hoặc tình trạng", () => {
  const first = (value) => internshipTags(value)[0][0];
  assert.deepEqual(internshipTags({ ...waitingPlan, logsAwaitingCompany: 1 }).map(([label]) => label), ["Kế hoạch", "1 nhật ký"]);
  assert.equal(first(item("a", "APPROVED")), "Đến 01/02/2027");
  assert.equal(first(item("a", "APPROVED", { status: "HIRED" })), "Chưa bắt đầu");
  assert.equal(first(item("a", null)), "Chưa nộp kế hoạch");
  assert.equal(first(item("a", "APPROVED", { status: "COMPLETED" })), "Hoàn thành 10/11/2026");
});

test("máy chủ cũ chưa trả số nhật ký thì vẫn dùng được", () => {
  const { logsAwaitingCompany, ...old } = item("cu", "APPROVED");
  assert.equal(groupInternships([old])[0].key, "open");
  assert.equal(firstTab(old), "logs");
});

test("bước kế hoạch và nhãn nhật ký nói theo phía doanh nghiệp", () => {
  const review = (status) => { const { state, note } = companyPlanSteps({ status })[1]; return [state, note]; };
  assert.deepEqual(review("PENDING_COMPANY_REVIEW"), ["action", "Đang chờ bạn"]);
  assert.deepEqual(review("COMPANY_REVISION_REQUIRED"), ["current", "Chờ sinh viên sửa"]);
  assert.equal(companyPlanSteps({ status: "UIT_REVISION_REQUIRED" })[2].note, "Chờ sinh viên sửa");
  assert.deepEqual(companyLogTag({ status: "SUBMITTED" }), ["Chờ bạn xác nhận", "action"]);
  assert.deepEqual(companyLogTag({ status: "DRAFT", overdue: true }), ["Quá hạn", "bad"]);
});

test("tìm theo tên, MSSV, vị trí và mở đúng thẻ", () => {
  assert.equal(filterInternships([waitingPlan], " sv-KE ").length, 1);
  assert.equal(filterInternships([waitingPlan], "kế toán").length, 0);
  assert.equal(firstTab(waitingPlan), "plan");
  assert.equal(firstTab(waitingPlan, "INTERNSHIP_WEEKLY_LOG"), "logs");
  assert.equal(firstTab(item("a", "APPROVED", { logs: 1 })), "logs");
});
