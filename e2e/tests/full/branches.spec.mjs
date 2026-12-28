import { randomUUID } from "node:crypto";

import { accounts, apiLogin, login, logout } from "../../support/auth.mjs";
import { expect, test } from "../../support/test.mjs";
import { getDialog, openPortalSection, selectApplication, selectCompanyCandidate, waitForApi } from "../../support/ui.mjs";

const frontendJob = "Thực tập sinh Frontend";
const backendJob = "Thực tập sinh Backend";
const dataJob = "Thực tập sinh Data Engineer";

async function selectAdminApplication(page, jobTitle) {
  const item = page.locator(".application-row").filter({ hasText: jobTitle });
  await expect(item).toHaveCount(1);
  await item.click();
}

test("@full UIT yêu cầu sửa tin và Company nhận phản hồi", async ({ page }) => {
  const pendingJob = "Fresher Software Engineer";
  const note = "Vui lòng bổ sung rõ thời gian làm việc và quyền lợi cho ứng viên.";

  await login(page, accounts.admin);
  await openPortalSection(page, "Duyệt tin tuyển dụng", "Duyệt tin tuyển dụng");
  await page.locator(".application-row").filter({ hasText: pendingJob }).click();
  await page.getByRole("button", { name: "Yêu cầu chỉnh sửa" }).click();
  const dialog = getDialog(page, "Yêu cầu chỉnh sửa");
  await dialog.getByLabel("Nội dung cần sửa").fill(note);
  const responsePromise = waitForApi(page, "POST", "/request-revision");
  await dialog.getByRole("button", { name: "Gửi yêu cầu" }).click();
  expect((await responsePromise).status()).toBe(200);

  await logout(page);
  await login(page, accounts.companyFpt);
  await openPortalSection(page, "Tin tuyển dụng", "Tin tuyển dụng");
  await page.locator(".application-row").filter({ hasText: pendingJob }).click();
  const detail = page.getByRole("complementary", { name: "Chi tiết tin" });
  await expect(detail).toContainText(note);
  await detail.getByRole("button", { name: "Sửa tin" }).click();
  await expect(page.getByRole("heading", { name: "Sửa tin tuyển dụng", level: 1 })).toBeVisible();
  await expect(page.locator(".post-revision")).toContainText(note);
  await expect(page.getByLabel("Tên vị trí")).toHaveValue(pendingJob);
});

test("@full Student nộp hồ sơ bổ sung theo yêu cầu UIT", async ({ page }) => {
  const note = "Vui lòng bổ sung bảng điểm đã được UIT xác minh.";

  await login(page, accounts.admin);
  await openPortalSection(page, "Duyệt hồ sơ sinh viên", "Duyệt hồ sơ sinh viên");
  await selectAdminApplication(page, frontendJob);
  await page.getByRole("button", { name: "Yêu cầu bổ sung" }).click();
  const requestDialog = getDialog(page, "Yêu cầu bổ sung");
  await requestDialog.getByLabel("Nội dung gửi sinh viên").fill(note);
  const requestResponse = waitForApi(page, "POST", "/request-supplement");
  await requestDialog.getByRole("button", { name: "Gửi yêu cầu" }).click();
  expect((await requestResponse).status()).toBe(200);

  await logout(page);
  await login(page, accounts.student);
  await page.getByRole("button", { name: "Đơn ứng tuyển", exact: true }).first().click();
  await selectApplication(page, frontendJob);
  await expect(page.locator(".application-detail .application-status")).toHaveText("Cần bổ sung hồ sơ");
  await page.getByRole("button", { name: "Chọn tài liệu", exact: true }).click();
  const supplementDialog = getDialog(page, "Bổ sung hồ sơ");
  await expect(supplementDialog.getByText("Bang_diem_20521067.pdf", { exact: true })).toBeVisible();
  const resubmitResponse = waitForApi(page, "POST", "/resubmit");
  await supplementDialog.getByRole("button", { name: "Nộp bổ sung" }).click();
  expect((await resubmitResponse).status()).toBe(200);
  await expect(page.locator(".application-detail .application-status")).toHaveText("UIT đang kiểm tra");
});

test("@full UIT từ chối hồ sơ không đủ điều kiện", async ({ page }) => {
  await login(page, accounts.admin);
  await openPortalSection(page, "Duyệt hồ sơ sinh viên", "Duyệt hồ sơ sinh viên");
  await selectAdminApplication(page, frontendJob);
  await page.getByRole("button", { name: "Từ chối", exact: true }).click();
  const dialog = getDialog(page, "Từ chối hồ sơ?");
  await dialog.getByLabel("Lý do gửi sinh viên").fill("Hồ sơ chưa đáp ứng điều kiện tham gia đợt tuyển dụng này.");
  const rejectResponse = waitForApi(page, "POST", "/reject");
  await dialog.getByRole("button", { name: "Từ chối hồ sơ" }).click();
  expect((await rejectResponse).status()).toBe(200);

  await logout(page);
  await login(page, accounts.student);
  await page.getByRole("button", { name: "Đơn ứng tuyển", exact: true }).first().click();
  await selectApplication(page, frontendJob);
  await expect(page.locator(".application-detail .application-status")).toHaveText("UIT không duyệt");
});

test("@full Company chọn ứng viên không phù hợp", async ({ page }) => {
  await login(page, accounts.companyFpt);
  await openPortalSection(page, "Ứng viên", "Ứng viên");
  const candidate = await selectCompanyCandidate(page, dataJob, "20521067");
  await candidate.getByRole("button", { name: "Không phù hợp" }).click();
  const dialog = getDialog(page, "Không phù hợp?");
  await dialog.getByLabel("Lý do").fill("Kinh nghiệm hiện tại chưa phù hợp yêu cầu của vị trí.");
  const rejectResponse = waitForApi(page, "POST", "/reject");
  await dialog.getByRole("button", { name: "Gửi kết quả" }).click();
  expect((await rejectResponse).status()).toBe(200);
  await expect(page.getByText("Đã ghi nhận ứng viên không phù hợp.")).toBeVisible();
});

test("@full Student rút đơn khi Company đang xem", async ({ page }) => {
  await login(page, accounts.student);
  await page.getByRole("button", { name: "Đơn ứng tuyển", exact: true }).first().click();
  await selectApplication(page, dataJob);
  await page.getByRole("button", { name: "Rút đơn", exact: true }).click();
  const dialog = getDialog(page, "Rút đơn ứng tuyển?");
  await dialog.getByLabel("Nói rõ hơn").fill("Tôi thay đổi kế hoạch học tập trong học kỳ này.");
  const withdrawResponse = waitForApi(page, "POST", "/withdraw");
  await dialog.getByRole("button", { name: "Rút đơn", exact: true }).click();
  expect((await withdrawResponse).status()).toBe(200);
  await expect(page.locator(".application-detail .application-status")).toHaveText("Đã rút đơn");

  // UIT is told about it, and the notification leads to the application.
  await logout(page);
  await login(page, accounts.admin);
  await page.getByRole("navigation").getByRole("button", { name: /^Thông báo/ }).click();
  await expect(page.getByRole("heading", { name: "Thông báo", level: 1 })).toBeVisible();
  const notice = page.locator(".notice.unread").filter({ hasText: "Sinh viên đã rút đơn" }).filter({ hasText: dataJob });
  await expect(notice).toHaveCount(1);
  const readResponse = waitForApi(page, "POST", "/read");
  await notice.click();
  expect((await readResponse).ok()).toBe(true);
  await expect(page.getByRole("heading", { name: "Duyệt hồ sơ sinh viên", level: 1 })).toBeVisible();
});

test("@full Student hủy tham gia phỏng vấn", async ({ page, request }) => {
  const accessToken = await apiLogin(request, accounts.companyFpt);
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const scheduleResponse = await request.post(
    "http://127.0.0.1:3100/api/v1/companies/me/applications/00000000-0000-4000-8000-000000008005/interviews",
    {
      headers: {
        authorization: `Bearer ${accessToken}`,
        "Idempotency-Key": randomUUID(),
      },
      data: {
        scheduledAt: `${tomorrow}T09:30:00+07:00`,
        timeZone: "Asia/Ho_Chi_Minh",
        mode: "PHONE",
        interviewerName: "Phan Minh Anh",
      },
    },
  );
  expect(scheduleResponse.status()).toBe(201);

  await login(page, accounts.studentAuxiliary);
  await page.getByRole("button", { name: "Lịch phỏng vấn", exact: true }).first().click();
  const interview = page.locator(".interview").filter({ hasText: dataJob });
  const confirmResponse = waitForApi(page, "POST", "/confirm");
  await interview.getByRole("button", { name: "Xác nhận tham gia" }).click();
  expect((await confirmResponse).status()).toBe(200);
  await expect(interview.getByText("Đã xác nhận")).toBeVisible();

  await page.getByRole("button", { name: "Đơn ứng tuyển", exact: true }).first().click();
  await selectApplication(page, dataJob);
  await page.getByRole("button", { name: "Hủy tham gia", exact: true }).click();
  const dialog = getDialog(page, "Hủy tham gia phỏng vấn?");
  await dialog.getByLabel("Nói rõ hơn").fill("Lịch phỏng vấn trùng với lịch thi bắt buộc của trường.");
  const cancelResponse = waitForApi(page, "POST", "/cancel-interview");
  await dialog.getByRole("button", { name: "Hủy tham gia", exact: true }).click();
  expect((await cancelResponse).status()).toBe(200);
  await expect(page.locator(".application-detail .application-status")).toHaveText("Đã rút đơn");
});

test("@full Student từ chối offer", async ({ page }) => {
  await login(page, accounts.student);
  await page.getByRole("button", { name: "Đơn ứng tuyển", exact: true }).first().click();
  await selectApplication(page, backendJob);
  await page.getByRole("button", { name: "Từ chối", exact: true }).click();
  const dialog = getDialog(page, "Từ chối lời mời?");
  await dialog.getByLabel("Lý do").fill("Tôi đã chọn một cơ hội khác phù hợp hơn với định hướng cá nhân.");
  const declineResponse = waitForApi(page, "POST", "/offer/decline");
  await dialog.getByRole("button", { name: "Từ chối lời mời" }).click();
  expect((await declineResponse).status()).toBe(200);
  await expect(page.locator(".application-detail .application-status")).toHaveText("Đã từ chối lời mời");
});
