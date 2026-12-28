import { stat } from "node:fs/promises";

import { accounts, login } from "../../support/auth.mjs";
import { expect, test } from "../../support/test.mjs";
import { getDialog, waitForApi } from "../../support/ui.mjs";

test("@full UIT lọc báo cáo và tải CSV/Excel thật", async ({ page }) => {
  await login(page, accounts.admin);

  const initialReport = waitForApi(page, "GET", "/uit/reports/applications");
  await page.getByRole("navigation").getByRole("button", { name: "Báo cáo tuyển dụng", exact: true }).click();
  expect((await initialReport).status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Báo cáo tuyển dụng", level: 1 })).toBeVisible();
  const rows = page.getByRole("region", { name: "Danh sách hồ sơ" }).getByRole("listitem");
  await expect(rows).toHaveCount(6);

  await page.getByRole("button", { name: "Bộ lọc" }).click();
  const filters = getDialog(page, "Bộ lọc");
  await filters.getByLabel("Khoa", { exact: true }).selectOption({ label: "Công nghệ phần mềm" });
  const filteredReport = waitForApi(page, "GET", "/uit/reports/applications");
  await filters.getByRole("button", { name: "Xem kết quả" }).click();
  expect((await filteredReport).status()).toBe(200);
  await expect(rows).toHaveCount(4);
  await expect(rows.first()).toContainText("Nguyễn Minh Khoa");
  await expect(page.getByRole("button", { name: "Bỏ lọc Khoa: Công nghệ phần mềm" })).toBeVisible();

  const [csvDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Xuất CSV" }).click(),
  ]);
  expect(csvDownload.suggestedFilename()).toMatch(/^uit-application-report-\d{8}-\d{6}\.csv$/);
  expect((await stat(await csvDownload.path())).size).toBeGreaterThan(100);
  await expect(page.getByText("Đã xuất 4 hồ sơ sang CSV.")).toBeVisible();

  const [xlsxDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Xuất Excel" }).click(),
  ]);
  expect(xlsxDownload.suggestedFilename()).toMatch(/^uit-application-report-\d{8}-\d{6}\.xlsx$/);
  expect((await stat(await xlsxDownload.path())).size).toBeGreaterThan(1_000);
  await expect(page.getByText("Đã xuất 4 hồ sơ sang Excel.")).toBeVisible();

  for (const [tab, path] of [["Kỹ năng", "/uit/reports/skill-gap"], ["Dự báo", "/uit/reports/placement-forecast"]]) {
    const answer = waitForApi(page, "GET", path);
    await page.getByRole("tab", { name: tab }).click();
    expect((await answer).status()).toBe(200);
    await expect(page.getByRole("tabpanel", { name: tab }).getByRole("alert")).toHaveCount(0);
  }
  await page.getByRole("tab", { name: /^Chờ lâu/ }).click();
  await expect(page.getByRole("tabpanel").getByText(/hồ sơ/i).first()).toBeVisible();
});
