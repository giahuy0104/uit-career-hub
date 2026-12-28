import assert from "node:assert/strict";
import test from "node:test";

import { companyErrors, companyForm, companyPayload, groupCompanies, recruiterActions, recruiterErrors, recruiterPayload, takenField } from "../src/uit/partner-company-view.js";

const company = (id, partnerStatus, rest = {}) => ({ id, name: `Công ty ${id}`, code: id.toUpperCase(), partnerStatus, ...rest });
const list = [company("a", "SUSPENDED"), company("b", "ACTIVE", { taxCode: "0312345678" }), company("c", "ACTIVE", { legalName: "Biển Bạc" }), company("d", "ENDED")];
const ids = (groups) => groups.map(({ key, items }) => [key, items.map(({ id }) => id)]);

test("chia nhóm theo trạng thái, tìm theo tên, mã, tên pháp lý và mã số thuế", () => {
  assert.deepEqual(ids(groupCompanies(list, "", "")), [["ACTIVE", ["b", "c"]], ["SUSPENDED", ["a"]], ["ENDED", ["d"]]]);
  assert.deepEqual(ids(groupCompanies(list, "", "SUSPENDED")), [["SUSPENDED", ["a"]]]);
  assert.deepEqual(ids(groupCompanies(list, "0312", "")), [["ACTIVE", ["b"]]]);
  assert.deepEqual(ids(groupCompanies(list, " biển BẠC ", "")), [["ACTIVE", ["c"]]]);
  assert.deepEqual(groupCompanies(list, "zzz", ""), []);
});

test("kiểm tra biểu mẫu theo đúng luật của máy chủ", () => {
  const form = { ...companyForm(), name: "Biển Bạc", code: "bienbac" };
  assert.deepEqual(companyErrors(form), {});
  assert.deepEqual(Object.keys(companyErrors({ ...form, name: "B", code: "BIỂN BẠC", website: "bienbac.vn" })), ["name", "code", "website"]);
  assert.deepEqual(recruiterErrors({ fullName: "Mỹ Linh", email: "linh@bienbac.vn" }), {});
  assert.deepEqual(Object.keys(recruiterErrors({ fullName: " ", email: "linh@bienbac" })), ["fullName", "email"]);
});

test("dữ liệu gửi đi: bỏ khoảng trắng, ô trống là null", () => {
  assert.deepEqual(companyPayload({ ...companyForm({ name: " Biển Bạc ", code: "bienbac" }) }),
    { name: "Biển Bạc", code: "BIENBAC", legalName: null, taxCode: null, industry: null, companySize: null, website: null, address: null, description: null });
  assert.deepEqual(recruiterPayload({ fullName: " Mỹ Linh ", title: " ", email: " Linh@BienBac.vn " }), { fullName: "Mỹ Linh", title: null, email: "linh@bienbac.vn" });
});

test("lỗi trùng nằm đúng ô, thao tác tài khoản theo trạng thái", () => {
  assert.equal(takenField("COMPANY_RECRUITER_EMAIL_EXISTS"), "email");
  assert.equal(takenField("COMPANY_VERSION_CONFLICT"), null);
  assert.deepEqual(recruiterActions({ status: "PENDING_ACTIVATION" }, "ACTIVE"), ["link", "suspend"]);
  assert.deepEqual(recruiterActions({ status: "SUSPENDED" }, "ACTIVE"), ["reactivate"]);
  assert.deepEqual(recruiterActions({ status: "SUSPENDED" }, "SUSPENDED"), []);
  assert.deepEqual(recruiterActions({ status: "LOCKED" }, "ACTIVE"), []);
});
