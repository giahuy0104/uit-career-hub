import assert from "node:assert/strict";
import test from "node:test";

import { NO_COMPANY_FILTERS, companyIndustries, companySizeLabel, companyWebsite, filterCompanies } from "../src/student/company-view.js";

const items = [
  { id: "a", name: "Mây Xanh Data", code: "MX", industry: "Phân tích dữ liệu", address: "Quận 3", recruitingJobCount: 3 },
  { id: "b", name: "FPT Software", code: "FPTSOFT", industry: "Dịch vụ phần mềm", address: null, recruitingJobCount: 0 },
  { id: "c", name: "Không Lĩnh Vực", code: "KLV", industry: null, address: "Quận 7", recruitingJobCount: 1 },
];
const ids = (filters) => filterCompanies(items, { ...NO_COMPANY_FILTERS, ...filters }).map(({ id }) => id);

test("filters combine", () => {
  assert.deepEqual(ids({}), ["a", "b", "c"]);
  assert.deepEqual(ids({ query: "  quận " }), ["a", "c"]);
  assert.deepEqual(ids({ query: "quận", industry: "Phân tích dữ liệu" }), ["a"]);
  assert.deepEqual(ids({ recruitingOnly: true }), ["a", "c"]);
  assert.deepEqual(ids({ industry: "Dịch vụ phần mềm", recruitingOnly: true }), []);
});

test("industries skip empty values", () => {
  assert.deepEqual(companyIndustries(items), ["Dịch vụ phần mềm", "Phân tích dữ liệu"]);
});

test("size gets a unit only when it is a number", () => {
  assert.equal(companySizeLabel("5000+"), "5000+ người");
  assert.equal(companySizeLabel("50-100"), "50–100 người");
  assert.equal(companySizeLabel("Khoảng 200 nhân viên"), "Khoảng 200 nhân viên");
  assert.equal(companySizeLabel(null), "Chưa cập nhật");
});

test("only http websites become links", () => {
  assert.deepEqual(companyWebsite("https://www.vng.com.vn"), { href: "https://www.vng.com.vn/", label: "vng.com.vn" });
  assert.equal(companyWebsite("javascript:alert(1)"), null);
  assert.equal(companyWebsite("vng.com.vn"), null);
  assert.equal(companyWebsite(null), null);
});
