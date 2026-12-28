import { accounts, login } from "../../support/auth.mjs";
import { expect, test } from "../../support/test.mjs";
import { getDialog, openPortalSection, waitForApi } from "../../support/ui.mjs";

test("@full UIT thêm doanh nghiệp, cấp link, tạm ngưng và kích hoạt lại", async ({ page }) => {
  await login(page, accounts.admin);
  await openPortalSection(page, "Doanh nghiệp đối tác", "Doanh nghiệp đối tác");
  const detail = page.getByRole("complementary", { name: "Chi tiết doanh nghiệp" });

  await test.step("Mã đã dùng được báo ngay dưới ô, chữ đã nhập còn nguyên", async () => {
    await page.getByRole("button", { name: "Thêm doanh nghiệp" }).click();
    const dialog = getDialog(page, "Thêm doanh nghiệp");
    await dialog.getByLabel("Tên hiển thị").fill("Biển Bạc Software");
    await dialog.getByLabel("Mã doanh nghiệp").fill("VNG");
    await dialog.getByLabel("Họ tên").fill("Trương Mỹ Linh");
    await dialog.getByLabel("Email").fill("linh.truong@bienbac.example");
    await dialog.getByRole("button", { name: "Tạo doanh nghiệp" }).click();
    await expect(dialog.getByText("Mã doanh nghiệp đã tồn tại.")).toBeVisible();
    await dialog.getByLabel("Mã doanh nghiệp").fill("BIENBAC");
    const response = waitForApi(page, "POST", "/uit/companies");
    await dialog.getByRole("button", { name: "Tạo doanh nghiệp" }).click();
    expect((await response).status()).toBe(201);
    const link = getDialog(page, "Đã tạo Biển Bạc Software");
    await expect(link).toContainText("activationToken=");
    await link.getByRole("button", { name: "Đóng" }).last().click();
    await expect(detail).toContainText("BIENBAC");
  });

  await test.step("Tạo link kích hoạt mới cho người phụ trách", async () => {
    await detail.getByRole("tab", { name: "Tài khoản (1)" }).click();
    await expect(detail).toContainText("Chờ kích hoạt");
    await detail.getByRole("button", { name: "Tạo link kích hoạt mới" }).click();
    await getDialog(page, "Tạo link kích hoạt mới?").getByRole("button", { name: "Tạo link mới" }).click();
    const link = page.getByRole("dialog", { name: "Link kích hoạt mới", exact: true });
    await expect(link).toContainText("activationToken=");
    await link.getByRole("button", { name: "Đóng" }).last().click();
  });

  await test.step("Tạm ngưng rồi kích hoạt lại, có lý do", async () => {
    await detail.getByRole("tab", { name: "Thông tin" }).click();
    await detail.getByRole("button", { name: "Tạm ngưng doanh nghiệp" }).click();
    const suspend = getDialog(page, "Tạm ngưng doanh nghiệp?");
    await suspend.getByLabel("Lý do").fill("Doanh nghiệp đề nghị dừng tuyển.");
    await suspend.getByRole("button", { name: "Tạm ngưng" }).click();
    await expect(page.getByRole("region", { name: "Tạm ngưng", exact: true })).toContainText("Biển Bạc Software");
    await detail.getByRole("button", { name: "Kích hoạt lại doanh nghiệp" }).click();
    const restore = getDialog(page, "Kích hoạt lại doanh nghiệp?");
    await restore.getByLabel("Lý do").fill("Doanh nghiệp hợp tác lại.");
    await restore.getByRole("button", { name: "Kích hoạt lại" }).click();
    await expect(page.getByRole("region", { name: "Đang hợp tác" })).toContainText("Biển Bạc Software");
  });
});
