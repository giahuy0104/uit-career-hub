import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { aiGroups, aiTotals, featureDetails, featureLine, groupFeatures, howItRuns, limitErrors } from "../src/uit/ai-settings-view.js";

const none = { helpful: 0, notHelpful: 0 };
const usage = { total: 42, success: 30, cached: 8, failed: 1, skipped: 3, avgLatencyMs: 2100, promptTokens: 38200, outputTokens: 9450 };

test("mỗi chức năng AI của backend nằm trong đúng một tab", () => {
  const source = readFileSync(new URL("../../backend/src/main/java/vn/edu/uit/careerhub/enums/AiFeature.java", import.meta.url), "utf8");
  const backend = [...source.matchAll(/^\s+([A-Z_]+)\(Kind\./gm)].map(([, name]) => name).sort();
  assert.equal(backend.length, 26);
  assert.deepEqual(aiGroups.flatMap(({ features }) => Object.keys(features)).sort(), backend);
  const groups = groupFeatures([{ feature: "HELP_ASSISTANT" }, { feature: "NEW_ONE" }, { feature: "JOB_RANKER" }]);
  assert.deepEqual(groups.map(({ rows }) => rows.map(({ name }) => name)), [["Xếp hạng việc làm"], [], [], ["Trợ lý hỏi đáp", "NEW_ONE"]]);
});

test("bốn con số tổng, kể cả khi chưa có lượt dùng", () => {
  assert.deepEqual(aiTotals({ usage: [usage, { ...usage, total: 10, success: 10, cached: 0, avgLatencyMs: 500 }], features: [{ feedback: { helpful: 6, notHelpful: 1 } }] }), { total: "52", answered: "92%", time: "1,7 giây", helpful: "86%" });
  assert.deepEqual(aiTotals({ usage: [], features: [{ feedback: none }] }), { total: "0", answered: "Chưa có", time: "Chưa có", helpful: "Chưa có" });
});

test("một dòng số liệu cho từng chức năng", () => {
  const row = { feature: "PLAN_REVIEW", kind: "LLM", enabled: true, usage: null, feedback: none };
  assert.equal(featureLine(row), "Chưa có lượt dùng nào.");
  assert.equal(featureLine({ ...row, usage, feedback: { helpful: 8, notHelpful: 1 } }), "42 lượt dùng, 90% trả lời được. 8 trong 9 đánh giá là hữu ích.");
  assert.equal(featureLine({ ...row, enabled: false, updatedBy: "Hoàng Anh" }), "Hoàng Anh đã tắt.");
  assert.equal(featureLine({ ...row, feature: "JOB_RANKER", kind: "MODEL", online: { impressions: 240, clicks: 43, applications: 14 } }), "240 lượt hiện, 18% được bấm.");
  assert.equal(featureLine({ ...row, feature: "DOCUMENT_CHECK", kind: "MODEL" }), "Chưa có đánh giá.");
  assert.equal(featureLine({ ...row, feature: "SKILL_GAP", kind: "RULES" }), "");
});

test("bảng chi tiết và cách chạy", () => {
  const plan = featureDetails({ feature: "PLAN_REVIEW", kind: "LLM", usage, feedback: none }, 30);
  assert.deepEqual(plan.map(({ title }) => title), ["42 lượt dùng trong 30 ngày", "Chất lượng"]);
  assert.deepEqual(plan[1].facts, [["Người dùng đánh giá hữu ích", "Chưa có"], ["Thời gian trả lời", "2,1 giây"], ["Token gửi đi và nhận về", "38.200 và 9.450"]]);
  const ranker = featureDetails({ feature: "JOB_RANKER", kind: "MODEL", feedback: none, online: { impressions: 0, clicks: 0, applications: 0 }, model: { type: "logistic_regression", trainedOn: "simulated", test: { "ndcg@5": .6783 } } }, 30);
  assert.equal(ranker[0].facts[1][1], "Chưa có");
  assert.deepEqual(ranker[1].facts, [["Loại", "Logistic Regression"], ["Học từ", "Dữ liệu mô phỏng"], ["Điểm kiểm tra NDCG@5", "0,678"]]);
  assert.deepEqual(featureDetails({ feature: "SKILL_GAP", kind: "RULES", feedback: none }, 30), []);
  assert.match(howItRuns({ kind: "RULES" }), /không gửi dữ liệu/);
});

test("hạn mức riêng", () => {
  for (const limit of ["", "1", "1000"]) assert.deepEqual(limitErrors({ limit }), {});
  for (const limit of ["0", "1001", "-1", "2.5", "abc"]) assert.ok(limitErrors({ limit }).limit);
});
