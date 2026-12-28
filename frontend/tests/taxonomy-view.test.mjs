import assert from "node:assert/strict";
import test from "node:test";

import { groupTaxonomy, openPairs, suggestKey, takenTaxonomyField, taxonomyErrors, taxonomyPayload, usageText } from "../src/uit/taxonomy-view.js";

const skill = (id, name, status = "ACTIVE") => ({ id, name, slug: id, status });
const skills = [skill("jquery", "jQuery", "INACTIVE"), skill("react", "React"), skill("hoc-may", "Học máy"), skill("docker", "Docker")];
const ids = (groups) => groups.map(({ key, items }) => [key, items.map(({ id }) => id)]);

test("chia nhóm theo trạng thái, xếp theo tên, tìm theo tên và mã", () => {
  assert.deepEqual(ids(groupTaxonomy("skills", skills, "", "")), [["ACTIVE", ["docker", "hoc-may", "react"]], ["INACTIVE", ["jquery"]]]);
  assert.deepEqual(ids(groupTaxonomy("skills", skills, " HỌC ", "")), [["ACTIVE", ["hoc-may"]]]);
  assert.deepEqual(ids(groupTaxonomy("skills", skills, "hoc-", "")), [["ACTIVE", ["hoc-may"]]]);
  assert.deepEqual(groupTaxonomy("skills", skills, "react", "INACTIVE"), []);
});

test("mã gợi ý theo tên luôn hợp lệ", () => {
  for (const [name, slug, code] of [["Kiểm thử tự động", "kiem-thu-tu-dong", "KIEM_THU_TU_DONG"], ["Node.js", "nodejs", "NODEJS"], ["C++", "cpp", "CPP"], ["C#", "csharp", "CSHARP"], ["  Điện toán / đám mây ", "dien-toan-dam-may", "DIEN_TOAN_DAM_MAY"]]) {
    assert.equal(suggestKey("skills", name), slug);
    assert.equal(suggestKey("categories", name), code);
  }
  const long = suggestKey("categories", "Kỹ thuật ".repeat(12));
  assert.deepEqual(taxonomyErrors("categories", { name: "Kỹ thuật", key: long }), {});
  assert.equal(suggestKey("skills", ""), "");
});

test("kiểm tra biểu mẫu theo đúng luật của máy chủ và gửi đúng dữ liệu", () => {
  assert.deepEqual(Object.keys(taxonomyErrors("skills", { name: " a", key: "-a" })), ["name", "key"]);
  assert.deepEqual(Object.keys(taxonomyErrors("skills", { name: "React", key: "a" })), ["key"]);
  assert.deepEqual(Object.keys(taxonomyErrors("categories", { name: "Nhúng", key: "NHÚNG" })), ["key"]);
  assert.deepEqual(taxonomyErrors("skills", { name: "React" }, true), {});
  assert.deepEqual(taxonomyPayload("skills", { name: " React ", key: " React-JS " }), { slug: "react-js", name: "React" });
  assert.deepEqual(taxonomyPayload("categories", { name: "Nhúng", key: "nhung" }), { code: "NHUNG", name: "Nhúng" });
  assert.equal(takenTaxonomyField("TAXONOMY_KEY_EXISTS"), "key");
  assert.equal(takenTaxonomyField("TAXONOMY_IN_USE"), null);
});

test("mức dùng, và cặp trùng biến mất khi một kỹ năng đã ngừng dùng", () => {
  assert.equal(usageText({ jobCount: 0, openJobCount: 0 }), "Chưa có tin nào dùng");
  assert.equal(usageText({ jobCount: 2, openJobCount: 0 }), "2 tin tuyển dụng, đã kết thúc");
  assert.equal(usageText({ jobCount: 6, openJobCount: 5 }), "6 tin tuyển dụng, 5 tin chưa kết thúc");
  const pair = (keep, other) => ({ keep: { id: keep, name: "cũ" }, other: { id: other, name: "cũ" } });
  assert.deepEqual(openPairs([pair("react", "docker"), pair("react", "jquery")], skills).map(({ keep, other }) => [keep.name, other.name]), [["React", "Docker"]]);
});
