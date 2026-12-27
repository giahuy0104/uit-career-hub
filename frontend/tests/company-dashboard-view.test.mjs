import assert from "node:assert/strict";
import test from "node:test";

import { waitingTime } from "../src/company/dashboard-view.js";

test("waiting time turns late at 48 hours", () => {
  const now = Date.parse("2026-12-26T12:00:00Z");
  const after = (hours) => waitingTime(new Date(now - hours * 3_600_000).toISOString(), now);
  assert.deepEqual(after(0.5), { label: "Vừa cập nhật", late: false });
  assert.deepEqual(after(47.9), { label: "Chờ 47 giờ", late: false });
  assert.deepEqual(after(48), { label: "Chờ 2 ngày", late: true });
  assert.deepEqual(after(12 * 24 + 3), { label: "Chờ 12 ngày", late: true });
  assert.deepEqual(after(-1), { label: "Vừa cập nhật", late: false });
});
