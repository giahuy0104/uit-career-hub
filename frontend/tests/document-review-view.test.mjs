import assert from "node:assert/strict";
import test from "node:test";

import { loadAllPages } from "../src/shared/load-all-pages.js";
import { documentHeading, filterDocuments, groupDocuments } from "../src/uit/document-review-view.js";

const now = Date.parse("2026-12-28T05:00:00Z");
const item = (id, hours, extra = {}) => ({ id, documentType: "CV", fileName: "CV_Khoa.pdf", student: { fullName: "Nguyễn Minh Khoa", studentCode: "20521067" }, createdAt: new Date(now - hours * 3600e3).toISOString(), ...extra });

test("search covers the name, the student code and the file name", () => {
  for (const query of ["minh khoa", " 2052 ", "cv_khoa"]) assert.equal(filterDocuments([item("a", 1)], query, "").length, 1);
  assert.equal(filterDocuments([item("a", 1)], "", "TRANSCRIPT").length, 0);
});

test("waiting documents group by age, decided ones keep the order of the API", () => {
  const items = [item("new", 2), item("late", 30), item("oldest", 60)];
  assert.deepEqual(groupDocuments(items, "PENDING", now).map(({ label, items: list }) => [label, list.map(({ id }) => id)]), [["Chờ quá 24 giờ", ["oldest", "late"]], ["Mới tải lên", ["new"]]]);
  assert.deepEqual(groupDocuments(items, "REJECTED", now).map(({ label, items: list }) => [label, list.length, list[0].id]), [["Đã từ chối", 3, "new"]]);
  assert.deepEqual(groupDocuments([], "VERIFIED"), []);
});

test("the heading counts what to read, and only while a decision is open", () => {
  const checks = [{ severity: "HIGH" }, { severity: "LOW" }];
  assert.equal(documentHeading("PENDING").title, "Tài liệu đang chờ xác minh");
  assert.equal(documentHeading("PENDING", checks).title, "Nên xem 1 mục trước khi xác minh");
  assert.equal(documentHeading("REJECTED", checks).title, "UIT đã từ chối tài liệu này");
});

test("a long list is read page by page without repeating an item", async () => {
  const urls = [];
  const all = Array.from({ length: 130 }, (_, index) => ({ id: index }));
  const request = async (url) => { urls.push(url); return { data: urls.length === 1 ? all.slice(0, 100) : all.slice(99) }; };
  assert.equal((await loadAllPages(request, "/list?status=VERIFIED")).length, 130);
  assert.deepEqual(urls, ["/list?status=VERIFIED&page=1&pageSize=100", "/list?status=VERIFIED&page=2&pageSize=100"]);
});
