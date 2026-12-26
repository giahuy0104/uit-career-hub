import assert from "node:assert/strict";
import test from "node:test";

import { companyInitials } from "../src/shared/company-initials.js";

test("company mark uses the company's short form, or its first two initials", () => {
  assert.equal(companyInitials("KMS Technology"), "KMS");
  assert.equal(companyInitials("Sông Hàn Software (demo)"), "SH");
  assert.equal(companyInitials("Đại Việt"), "ĐV");
  assert.equal(companyInitials(""), "DN");
});
