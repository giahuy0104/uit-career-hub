import { accounts, login, logout } from "../../support/auth.mjs";
import { expect, test } from "../../support/test.mjs";
import { getDialog, openPortalSection, openStudentInternships, waitForApi } from "../../support/ui.mjs";

/** The screen may open the week on its own, so click only when it is closed. */
async function openWeek(page, weekNumber) {
  await page.getByRole("tab", { name: "Nhật ký tuần" }).click();
  const week = page.locator(".internship-weeks-list > ul > li").filter({ has: page.locator("h4", { hasText: `Tuần ${weekNumber}` }) });
  const toggle = week.locator("h4 button");
  await expect(toggle).toBeVisible();
  if (await toggle.getAttribute("aria-expanded") !== "true") await toggle.click();
  return week;
}

async function openStudentWeek(page, weekNumber) {
  await page.getByRole("tab", { name: "Nhật ký tuần" }).click();
  await page.locator(".internship-weeks li button").filter({ hasText: `Tuần ${weekNumber}` }).click();
}

test("@full nhật ký thực tập tuần qua đủ ba vai trò", async ({ page }) => {
  await test.step("UIT thấy nhật ký quá hạn", async () => {
    await login(page, accounts.admin);
    await openPortalSection(page, "Quản lý thực tập", "Quản lý thực tập");
    const watch = page.getByRole("region", { name: "Cần theo dõi" });
    await expect(watch).toContainText("1 nhật ký quá hạn");
    const week = await openWeek(page, 2);
    await expect(week).toContainText("Quá hạn");
    await expect(week.getByRole("button", { name: "Xác nhận nhật ký" })).toHaveCount(0);
  });

  await test.step("Sinh viên cập nhật và nộp nhật ký quá hạn", async () => {
    await logout(page);
    await login(page, accounts.student);
    await openStudentInternships(page);
    await openStudentWeek(page, 2);
    await page.getByLabel("Kết quả đạt được").fill("Hoàn thành API, bộ kiểm thử đơn vị và tài liệu mô tả endpoint.");
    await page.getByLabel("Kế hoạch tuần sau").fill("Tích hợp API vào luồng chính và bổ sung kiểm thử tích hợp.");

    let response = waitForApi(page, "PUT", "/student/internships/");
    await page.getByRole("button", { name: "Lưu nháp" }).click();
    expect((await response).status()).toBe(200);
    await expect(page.getByText("Đã lưu nhật ký tuần 2.")).toBeVisible();

    response = waitForApi(page, "POST", "/submit");
    await page.getByRole("button", { name: "Nộp nhật ký" }).click();
    expect((await response).status()).toBe(200);
    await expect(page.locator(".internship-log")).toContainText("Chờ doanh nghiệp");
  });

  await test.step("Doanh nghiệp yêu cầu chỉnh sửa", async () => {
    await logout(page);
    await login(page, accounts.company);
    await openPortalSection(page, "Sinh viên thực tập", "Sinh viên thực tập");
    await expect(page.getByRole("region", { name: "Cần bạn xác nhận" })).toContainText("1 nhật ký");
    await expect(page.locator(".internship-week")).toContainText("Nộp ngày");
    await page.getByRole("button", { name: "Yêu cầu sửa" }).click();
    const dialog = getDialog(page, "Yêu cầu sửa nhật ký tuần 2");
    await dialog.getByLabel("Nhóm lý do").selectOption("OUTCOME_NEEDS_EVIDENCE");
    await dialog.getByLabel("Góp ý").fill("Vui lòng bổ sung kết quả kiểm thử và sản phẩm đã bàn giao trong tuần.");
    const response = waitForApi(page, "POST", "/request-revision");
    await dialog.getByRole("button", { name: "Gửi yêu cầu" }).click();
    expect((await response).status()).toBe(200);
    await expect(page.locator(".internship-week")).toContainText("Nội dung cần chỉnh sửa");
  });

  await test.step("Sinh viên sửa và nộp lại", async () => {
    await logout(page);
    await login(page, accounts.student);
    await openStudentInternships(page);
    await openStudentWeek(page, 2);
    await expect(page.getByText("Vui lòng bổ sung kết quả kiểm thử và sản phẩm đã bàn giao trong tuần.").first()).toBeVisible();
    await page.getByLabel("Kết quả đạt được").fill("Hoàn thành 18 ca kiểm thử; bàn giao mã nguồn, báo cáo coverage và tài liệu endpoint cho mentor.");
    let response = waitForApi(page, "PUT", "/student/internships/");
    await page.getByRole("button", { name: "Lưu nháp" }).click();
    expect((await response).status()).toBe(200);
    response = waitForApi(page, "POST", "/submit");
    await page.getByRole("button", { name: "Nộp nhật ký" }).click();
    expect((await response).status()).toBe(200);
  });

  await test.step("Doanh nghiệp xác nhận và UIT thấy lịch sử hoàn chỉnh", async () => {
    await logout(page);
    await login(page, accounts.company);
    await openPortalSection(page, "Sinh viên thực tập", "Sinh viên thực tập");
    await expect(page.getByRole("region", { name: "Cần bạn xác nhận" })).toContainText("1 nhật ký");
    await expect(page.locator(".internship-week")).toContainText("Nộp ngày");
    await page.getByRole("button", { name: "Xác nhận nhật ký" }).click();
    let dialog = getDialog(page, "Xác nhận nhật ký tuần 2?");
    let response = waitForApi(page, "POST", "/confirm");
    await dialog.getByRole("button", { name: "Xác nhận" }).click();
    expect((await response).status()).toBe(200);
    await expect(page.locator(".internship-weeks-list")).toContainText("Đã xác nhận");
    await expect(page.getByRole("region", { name: "Cần bạn xác nhận" })).toHaveCount(0);

    await logout(page);
    await login(page, accounts.admin);
    await openPortalSection(page, "Quản lý thực tập", "Quản lý thực tập");
    const week = await openWeek(page, 2);
    await expect(week).toContainText("Đã xác nhận");
    await expect(week.locator(".application-history li")).toHaveCount(4);
    await expect(page.locator(".jobs-column")).not.toContainText("quá hạn");
  });
});
