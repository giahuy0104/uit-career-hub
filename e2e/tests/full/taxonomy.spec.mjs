import { accounts, login } from "../../support/auth.mjs";
import { expect, test } from "../../support/test.mjs";
import { getDialog, openPortalSection, waitForApi } from "../../support/ui.mjs";

test("@full UIT quản trị vòng đời nhóm ngành và tạo kỹ năng thật", async ({ page }) => {
  const suffix = Date.now().toString().slice(-8);
  const categoryCode = `KY_THUAT_AI_${suffix}`;
  const categoryName = `Kỹ thuật AI ${suffix}`;
  const renamedCategory = `Kỹ thuật AI ứng dụng ${suffix}`;
  const skillName = `Prompt Engineering ${suffix}`;

  await login(page, accounts.admin);
  await openPortalSection(page, "Danh mục & kỹ năng", "Danh mục & kỹ năng");
  const active = page.getByRole("region", { name: "Đang dùng" });
  const inactive = page.getByRole("region", { name: "Ngừng dùng" });
  await expect(active).toBeVisible();

  await page.getByRole("button", { name: "Thêm nhóm ngành" }).click();
  const createCategory = getDialog(page, "Thêm nhóm ngành");
  await createCategory.getByLabel("Tên hiển thị").fill(categoryName);
  await expect(createCategory.getByLabel("Mã nhóm ngành")).toHaveValue(categoryCode);
  const createCategoryResponse = waitForApi(page, "POST", "/uit/taxonomy/categories");
  await createCategory.getByRole("button", { name: "Thêm nhóm ngành" }).click();
  expect((await createCategoryResponse).status()).toBe(201);
  await expect(active.getByRole("listitem").filter({ hasText: categoryCode })).toContainText(categoryName);

  await page.getByRole("button", { name: `Đổi tên ${categoryName}` }).click();
  const editCategory = getDialog(page, "Đổi tên nhóm ngành");
  await editCategory.getByLabel("Tên hiển thị").fill(renamedCategory);
  const updateCategoryResponse = waitForApi(page, "PATCH", "/uit/taxonomy/categories/");
  await editCategory.getByRole("button", { name: "Lưu tên mới" }).click();
  expect((await updateCategoryResponse).status()).toBe(200);
  await expect(active.getByRole("listitem").filter({ hasText: categoryCode })).toContainText(renamedCategory);

  await page.getByRole("button", { name: `Ngừng dùng ${renamedCategory}` }).click();
  const archiveCategory = getDialog(page, `Ngừng dùng ${renamedCategory}?`);
  await archiveCategory.getByLabel("Lý do").fill("Không còn phù hợp với danh mục.");
  const archiveCategoryResponse = waitForApi(page, "POST", "/archive");
  await archiveCategory.getByRole("button", { name: "Ngừng dùng" }).click();
  expect((await archiveCategoryResponse).status()).toBe(200);
  await expect(inactive).toContainText(categoryCode);

  await page.getByRole("button", { name: `Dùng lại ${renamedCategory}` }).click();
  const reactivateCategory = getDialog(page, `Dùng lại ${renamedCategory}?`);
  await reactivateCategory.getByLabel("Lý do").fill("Cần dùng cho kỳ mới.");
  const reactivateCategoryResponse = waitForApi(page, "POST", "/reactivate");
  await reactivateCategory.getByRole("button", { name: "Dùng lại" }).click();
  expect((await reactivateCategoryResponse).status()).toBe(200);
  await expect(active).toContainText(categoryCode);

  await page.getByRole("tab", { name: /^Kỹ năng/ }).click();
  await page.getByRole("button", { name: "Thêm kỹ năng" }).click();
  const createSkill = getDialog(page, "Thêm kỹ năng");
  await createSkill.getByLabel("Tên hiển thị").fill(skillName);
  const createSkillResponse = waitForApi(page, "POST", "/uit/taxonomy/skills");
  await createSkill.getByRole("button", { name: "Thêm kỹ năng" }).click();
  expect((await createSkillResponse).status()).toBe(201);
  await expect(active.getByRole("listitem").filter({ hasText: `prompt-engineering-${suffix}` })).toContainText(skillName);
});
