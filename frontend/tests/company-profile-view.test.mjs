import assert from "node:assert/strict";
import test from "node:test";

import { missingFields, profileErrors, profileForm, profilePayload } from "../src/company/company-profile-view.js";

const company = { name: "Sông Hàn", industry: "Phần mềm", description: "Giới thiệu", address: null, companySize: " ", website: null };

test("nhắc đúng những mục còn thiếu", () => {
  assert.equal(missingFields(company), "địa chỉ, quy mô và website");
  assert.equal(missingFields({ ...company, address: "Thủ Đức", companySize: "50" }), "website");
  assert.equal(missingFields({ ...company, address: "Thủ Đức", companySize: "50", website: "https://a.vn" }), "");
});

test("website để trống được, còn đã nhập thì phải là địa chỉ đầy đủ", () => {
  const errors = (website) => Object.keys(profileErrors({ name: "Sông Hàn", website }));
  for (const good of ["", "  ", "https://songhan.vn", "http://songhan.vn/gioi-thieu"]) assert.deepEqual(errors(good), [], good);
  for (const bad of ["songhan.vn", "https://", "javascript:alert(1)"]) assert.deepEqual(errors(bad), ["website"], bad);
  assert.deepEqual(Object.keys(profileErrors({ name: " A ", website: "" })), ["name"]);
});

test("mục trống được lưu thành null và kèm phiên bản", () => {
  assert.deepEqual(profilePayload({ ...profileForm(company), name: " Sông Hàn " }, 3), { name: "Sông Hàn", industry: "Phần mềm", description: "Giới thiệu", address: null, companySize: null, website: null, expectedVersion: 3 });
});
