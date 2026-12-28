import { accounts, login } from "../../support/auth.mjs";
import { expect, test } from "../../support/test.mjs";
import { getDialog, openPortalSection, waitForApi } from "../../support/ui.mjs";

test("@full UIT tắt bật từng chức năng AI, đặt hạn mức và tắt toàn bộ", async ({ page }) => {
  await login(page, accounts.admin);
  await openPortalSection(page, "Trợ lý AI", "Trợ lý AI");
  const plan = page.getByRole("switch", { name: "Góp ý kế hoạch" });
  const all = page.getByRole("switch", { name: "Trợ lý AI" });
  const change = async (path, act) => {
    const response = waitForApi(page, "PUT", path);
    await act();
    expect((await response).status()).toBe(200);
  };
  const reopen = async () => {
    await page.reload();
    await openPortalSection(page, "Trợ lý AI", "Trợ lý AI");
  };

  // The reset keeps AI settings, so start from "on" whatever an earlier run left behind.
  await expect(all).toBeVisible();
  if (await all.getAttribute("aria-checked") === "false") await change("/uit/ai/settings", () => all.click());
  if (await plan.getAttribute("aria-checked") === "false") await change("/uit/ai/features/PLAN_REVIEW", () => plan.click());

  await test.step("Tắt một chức năng và đặt hạn mức, tải lại vẫn còn", async () => {
    await change("/uit/ai/features/PLAN_REVIEW", () => plan.click());
    await page.getByRole("button", { name: "Chi tiết Góp ý kế hoạch" }).click();
    const dialog = getDialog(page, "Góp ý kế hoạch");
    await dialog.getByLabel("Hạn mức riêng mỗi người trong ngày").fill("0");
    await dialog.getByRole("button", { name: "Lưu hạn mức" }).click();
    await expect(dialog.getByText("Nhập số nguyên từ 1 đến 1000")).toBeVisible();
    const limit = String(5 + Date.now() % 90);
    await dialog.getByLabel("Hạn mức riêng mỗi người trong ngày").fill(limit);
    await change("/uit/ai/features/PLAN_REVIEW", () => dialog.getByRole("button", { name: "Lưu hạn mức" }).click());
    await expect(dialog).toBeHidden();
    await reopen();
    await expect(plan).toHaveAttribute("aria-checked", "false");
    await page.getByRole("button", { name: "Chi tiết Góp ý kế hoạch" }).click();
    await expect(dialog.getByLabel("Hạn mức riêng mỗi người trong ngày")).toHaveValue(limit);
    await dialog.getByLabel("Hạn mức riêng mỗi người trong ngày").fill("");
    await change("/uit/ai/features/PLAN_REVIEW", () => dialog.getByRole("button", { name: "Lưu hạn mức" }).click());
    await change("/uit/ai/features/PLAN_REVIEW", () => plan.click());
    await expect(plan).toHaveAttribute("aria-checked", "true");
  });

  await test.step("Tắt toàn bộ phải xác nhận, bật lại được", async () => {
    await all.click();
    await getDialog(page, "Tắt trợ lý AI?").getByRole("button", { name: "Hủy" }).click();
    await expect(all).toHaveAttribute("aria-checked", "true");
    await all.click();
    await change("/uit/ai/settings", () => getDialog(page, "Tắt trợ lý AI?").getByRole("button", { name: "Tắt trợ lý AI" }).click());
    await expect(page.getByRole("heading", { name: "Trợ lý AI đang tắt" })).toBeVisible();
    await change("/uit/ai/settings", () => all.click());
    await expect(page.getByRole("heading", { name: "Trợ lý AI đang bật" })).toBeVisible();
  });
});
