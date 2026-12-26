import assert from "node:assert/strict";
import test from "node:test";

import { isValidPhone, profileCompletion, uploadProblem } from "../src/student/profile-view.js";

const doc = (documentType, verificationStatus, isDefault = false) => ({ documentType, verificationStatus, isDefault });

test("a full profile reaches 100% with nothing left to do", () => {
  const { percent, items } = profileCompletion({ phone: "0912345678", gpa: 3.5 }, [doc("CV", "VERIFIED", true), doc("TRANSCRIPT", "VERIFIED"), doc("STUDENT_CONFIRMATION", "VERIFIED")]);
  assert.equal(percent, 100);
  assert.ok(items.every((item) => item.done && !item.action));
});

test("missing items come first; waiting files are not asked for again", () => {
  const { percent, items } = profileCompletion({ phone: null, gpa: 0 }, [doc("CV", "VERIFIED", true), doc("TRANSCRIPT", "REJECTED"), doc("STUDENT_CONFIRMATION", "PENDING")]);
  assert.equal(percent, 65);
  assert.deepEqual(items.map(({ key, done, action, hint }) => [key, done, Boolean(action), hint || ""]), [
    ["PHONE", false, true, ""],
    ["TRANSCRIPT", false, true, ""],
    ["STUDENT_CONFIRMATION", false, false, "Đang chờ UIT xác minh"],
    ["CV", true, false, ""],
    ["STUDY", true, false, ""],
  ]);
});

test("a verified CV that is not the default asks for a choice, not an upload", () => {
  const cv = profileCompletion({ phone: null, gpa: null }, [doc("CV", "VERIFIED")]).items.find((item) => item.key === "CV");
  assert.equal(cv.action, undefined);
  assert.match(cv.hint, /mặc định/);
});

test("phone and file checks match what the API accepts", () => {
  for (const phone of ["0912345678", "+84 912 345 678", "(028) 3725-2002".replace("(", "")]) assert.ok(isValidPhone(phone), phone);
  for (const phone of ["1234567", "abc12345678", "0912 345 678 x1"]) assert.ok(!isValidPhone(phone), phone);
  assert.equal(uploadProblem({ name: "cv.PDF", type: "application/pdf", size: 10 * 1024 * 1024 }), "");
  assert.match(uploadProblem({ name: "cv.docx", type: "application/msword", size: 1 }), /PDF/);
  assert.match(uploadProblem({ name: "cv.pdf", type: "application/pdf", size: 10 * 1024 * 1024 + 1 }), /10 MB/);
});
