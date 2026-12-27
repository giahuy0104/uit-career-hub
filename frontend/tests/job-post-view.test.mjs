import assert from "node:assert/strict";
import test from "node:test";

import { daysLeft, describeDeadline, emptyJobForm, filterJobPosts, groupJobPosts, jobFormErrors, jobPostLabels } from "../src/company/job-post-view.js";

const post = (id, status, extra = {}) => ({ id, status, title: `Tin ${id}`, deadline: "2027-01-15", updatedAt: "2026-12-01T00:00:00Z", ...extra });
const now = new Date(2026, 11, 27, 6, 30); // before 07:00, when UTC is still the day before

test("mỗi trạng thái tin thuộc đúng một nhóm và nhóm rỗng không hiện", () => {
  const groups = groupJobPosts(Object.keys(jobPostLabels).map((status) => post(status, status)));
  assert.deepEqual(groups.map((group) => [group.key, group.items.length]), [["todo", 2], ["review", 1], ["open", 1], ["ended", 4]]);
  assert.deepEqual(groupJobPosts([post("a", "RECRUITING")]).map((group) => group.key), ["open"]);
});

test("tin UIT cần sửa đứng trước bản nháp, tin sắp hết hạn đứng trước", () => {
  const [todo, open] = groupJobPosts([
    post("nhap", "DRAFT", { updatedAt: "2026-12-20T00:00:00Z" }), post("sua", "REVISION_REQUIRED"),
    post("xa", "RECRUITING", { deadline: "2027-02-01" }), post("gan", "RECRUITING", { deadline: "2027-01-01" }),
  ]);
  assert.deepEqual(todo.items.map((job) => job.id), ["sua", "nhap"]);
  assert.deepEqual(open.items.map((job) => job.id), ["gan", "xa"]);
});

test("lọc theo tên không phân biệt hoa thường và theo trạng thái", () => {
  const jobs = [post("1", "DRAFT", { title: "Kỹ sư ĐỒ HỌA" }), post("2", "RECRUITING", { title: "Kỹ sư Java" })];
  assert.deepEqual(filterJobPosts(jobs, " đồ họa ", "").map((job) => job.id), ["1"]);
  assert.deepEqual(filterJobPosts(jobs, "kỹ sư", "RECRUITING").map((job) => job.id), ["2"]);
});

test("đếm ngày còn lại theo lịch địa phương", () => {
  assert.equal(daysLeft("2027-01-15", now), 19);
  assert.equal(describeDeadline("2026-12-27", now), "Hạn nộp hôm nay");
  assert.equal(describeDeadline("2026-12-26", now), "Đã quá hạn nộp");
  assert.equal(emptyJobForm(null, now).deadline, "2027-01-26");
});

test("báo lỗi từng mục theo giới hạn của API", () => {
  assert.deepEqual(Object.keys(jobFormErrors(emptyJobForm(null, now))), ["title", "location", "description", "requirements"]);
  const form = { ...emptyJobForm(null, now), title: "Backend", location: "Thủ Đức", description: "x".repeat(20), requirements: "x".repeat(10) };
  assert.deepEqual(jobFormErrors(form), {});
  for (const positions of ["", "0", "1.5", "1001"]) assert.ok(jobFormErrors({ ...form, positions }).positions, positions);
  assert.ok(jobFormErrors({ ...form, deadline: "" }).deadline);
  assert.ok(jobFormErrors({ ...form, description: `${" ".repeat(30)}ngắn` }).description);
});
