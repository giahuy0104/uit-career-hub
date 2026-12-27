import { expect } from "@playwright/test";

export function waitForApi(page, method, pathSuffix) {
  return page.waitForResponse((response) => {
    const path = new URL(response.url()).pathname;
    return response.request().method() === method
      && (path.includes(`/api/v1${pathSuffix}`) || path.endsWith(pathSuffix));
  });
}

export function getDialog(page, heading) {
  return page.getByRole("dialog").filter({
    has: page.getByRole("heading", { name: heading }),
  });
}

export async function openPortalSection(page, navigationName, heading) {
  await page.getByRole("navigation").getByRole("button", { name: navigationName, exact: true }).click();
  await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible();
}

// The student internship page replaces the page header with the student's internship profile.
export async function openStudentInternships(page) {
  await page.getByRole("navigation").getByRole("button", { name: "Quá trình thực tập", exact: true }).click();
  await expect(page.getByRole("region", { name: "Thông tin kỳ thực tập" })).toBeVisible();
}

export async function selectApplication(page, jobTitle) {
  await page.getByLabel("Tìm đơn ứng tuyển").fill(jobTitle);
  const row = page.locator(".application-row").filter({ hasText: jobTitle });
  await expect(row).toHaveCount(1);
  await row.click();
  await expect(page.locator(".application-detail").getByRole("heading", { name: jobTitle })).toBeVisible();
}

export async function selectCompanyCandidate(page, jobTitle, search = jobTitle) {
  await page.getByLabel("Tìm ứng viên").fill(search);
  const row = page.locator(".application-row").filter({ hasText: jobTitle });
  await expect(row).toHaveCount(1);
  await row.click();
  const detail = page.getByRole("complementary", { name: "Chi tiết ứng viên" });
  await expect(detail).toContainText(search);
  return detail;
}
