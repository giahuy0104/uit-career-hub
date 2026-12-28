import { accounts, login, logout } from "../../support/auth.mjs";
import { expect, test } from "../../support/test.mjs";
import {
  openPortalSection,
  getDialog,
  selectApplication,
  selectCompanyCandidate,
  waitForApi,
} from "../../support/ui.mjs";

const jobTitle = "E2E Thực tập sinh Fullstack";

test("@full happy flow ba vai trò đến placement", async ({ page }) => {
  await test.step("Company tạo và gửi tin", async () => {
    await login(page, accounts.company);
    await expect(page.getByRole("heading", { name: /^(Tổng quan tuyển dụng|Bạn có \d+ hồ sơ)/, level: 1 })).toBeVisible();
    await openPortalSection(page, "Tin tuyển dụng", "Tin tuyển dụng");
    await page.getByRole("button", { name: "Tạo tin tuyển dụng", exact: true }).click();

    await expect(page.getByRole("heading", { name: "Tạo tin tuyển dụng", level: 1 })).toBeVisible();
    await page.getByLabel("Tên vị trí").fill(jobTitle);
    await page.getByLabel("Địa điểm").fill("TP. Hồ Chí Minh");
    await page.getByLabel("Mô tả công việc").fill("Phát triển và kiểm thử tính năng web trong nhóm sản phẩm UIT Career Hub.");
    await page.getByLabel("Yêu cầu ứng viên").fill("Nắm vững JavaScript, React và nền tảng API REST.");
    await page.getByLabel("Quyền lợi").fill("Được mentor kỹ thuật và tham gia quy trình phát triển sản phẩm thực tế.");

    const submitResponse = waitForApi(page, "POST", "/companies/me/jobs/");
    await page.getByRole("button", { name: "Gửi UIT duyệt" }).click();
    const response = await submitResponse;
    expect(response.url()).toMatch(/\/submit$/);
    expect(response.status()).toBe(200);
    await expect(page.getByRole("complementary", { name: "Chi tiết tin" }).getByRole("heading", { name: jobTitle })).toBeVisible();
  });

  await test.step("UIT duyệt tin", async () => {
    await logout(page);
    await login(page, accounts.admin);
    await expect(page.getByRole("heading", { name: /^(\d+ việc |UIT đã xử lý hết việc)/, level: 1 })).toBeVisible();
    await openPortalSection(page, "Duyệt tin tuyển dụng", "Duyệt tin tuyển dụng");

    await page.locator(".application-row").filter({ hasText: jobTitle }).click();
    await page.getByRole("button", { name: "Duyệt và đăng tin" }).click();
    const approveResponse = waitForApi(page, "POST", "/approve");
    await getDialog(page, "Duyệt và đăng tin?").getByRole("button", { name: "Duyệt và đăng tin" }).click();
    expect((await approveResponse).status()).toBe(200);
    await expect(page.getByText("Đã duyệt và đăng tin.")).toBeVisible();
  });

  await test.step("Student ứng tuyển hai bước", async () => {
    await logout(page);
    await login(page, accounts.studentAuxiliary);
    await expect(page.getByRole("heading", { name: /^Chào /, level: 1 })).toBeVisible();
    await page.getByRole("button", { name: "Việc làm", exact: true }).first().click();
    await expect(page.getByRole("heading", { name: "Việc làm", level: 1 })).toBeVisible();
    await page.getByLabel("Tìm việc làm").fill(jobTitle);
    await page.locator(".job-row").filter({ hasText: jobTitle }).click();
    await page.getByRole("button", { name: "Ứng tuyển", exact: true }).click();

    await expect(page.getByRole("heading", { name: `Ứng tuyển ${jobTitle}` })).toBeVisible();
    await page.getByRole("button", { name: "Tiếp tục" }).click();
    await page.locator("label.consent input[type=checkbox]").check();
    const applyResponse = waitForApi(page, "POST", "/applications");
    await page.getByRole("button", { name: "Gửi đơn ứng tuyển" }).click();
    expect((await applyResponse).status()).toBe(201);
    await expect(page.getByRole("heading", { name: "Đơn ứng tuyển", level: 1 })).toBeVisible();
    await selectApplication(page, jobTitle);
    await expect(page.locator(".application-detail .application-status")).toHaveText("UIT đang kiểm tra");
  });

  await test.step("UIT chuyển hồ sơ", async () => {
    await logout(page);
    await login(page, accounts.admin);
    await openPortalSection(page, "Duyệt hồ sơ sinh viên", "Duyệt hồ sơ sinh viên");
    await page.locator(".application-row").filter({ hasText: jobTitle }).click();
    await page.getByRole("button", { name: "Duyệt và chuyển" }).click();
    const dialog = getDialog(page, "Chuyển đến doanh nghiệp?");
    const forwardResponse = waitForApi(page, "POST", "/forward");
    await dialog.getByRole("button", { name: "Duyệt và chuyển" }).click();
    expect((await forwardResponse).status()).toBe(200);
    await expect(page.getByText("Đã chuyển hồ sơ đến doanh nghiệp.")).toBeVisible();
  });

  await test.step("Company sàng lọc, đặt lịch và gửi offer", async () => {
    await logout(page);
    await login(page, accounts.company);
    await openPortalSection(page, "Ứng viên", "Ứng viên");
    let candidate = await selectCompanyCandidate(page, jobTitle);

    const startReviewResponse = waitForApi(page, "POST", "/start-review");
    await candidate.getByRole("button", { name: "Bắt đầu xem" }).click();
    expect((await startReviewResponse).status()).toBe(200);

    candidate = await selectCompanyCandidate(page, jobTitle);
    await candidate.getByRole("button", { name: "Mời phỏng vấn" }).click();
    const interviewDialog = getDialog(page, "Mời phỏng vấn");
    await interviewDialog.getByLabel("Đường dẫn tham gia").fill("https://meet.google.com/e2e-uit-career-hub");
    const interviewResponse = waitForApi(page, "POST", "/interviews");
    await interviewDialog.getByRole("button", { name: "Gửi lời mời" }).click();
    expect((await interviewResponse).status()).toBe(201);

    candidate = await selectCompanyCandidate(page, jobTitle);
    await candidate.getByRole("button", { name: "Đạt, gửi offer" }).click();
    const offerDialog = getDialog(page, "Gửi offer");
    const offerResponse = waitForApi(page, "POST", "/results");
    await offerDialog.getByRole("button", { name: "Gửi offer", exact: true }).click();
    expect((await offerResponse).status()).toBe(200);
    await expect(page.getByText("Đã gửi offer và chờ sinh viên phản hồi.")).toBeVisible();
  });

  await test.step("Student nhận offer", async () => {
    await logout(page);
    await login(page, accounts.studentAuxiliary);
    await page.getByRole("button", { name: "Đơn ứng tuyển", exact: true }).first().click();
    await selectApplication(page, jobTitle);
    await page.getByRole("button", { name: "Nhận lời mời", exact: true }).click();
    const dialog = getDialog(page, "Nhận lời mời?");
    const acceptResponse = waitForApi(page, "POST", "/offer/accept");
    await dialog.getByRole("button", { name: "Nhận lời mời", exact: true }).click();
    expect((await acceptResponse).status()).toBe(200);
    await expect(page.getByText("Bạn đã nhận lời mời. UIT sẽ xác nhận nơi thực tập ở bước tiếp theo.")).toBeVisible();
    await expect(page.locator(".application-detail .application-status")).toHaveText("Chờ UIT xác nhận");
  });

  await test.step("UIT xác nhận placement", async () => {
    await logout(page);
    await login(page, accounts.admin);
    await openPortalSection(page, "Kết quả tuyển dụng", "Kết quả tuyển dụng");
    await page.locator(".jobs-column").getByRole("button").filter({ hasText: jobTitle }).click();
    await page.getByRole("button", { name: "Xác nhận nơi thực tập", exact: true }).click();
    const dialog = getDialog(page, "Xác nhận nơi thực tập?");
    const placementResponse = waitForApi(page, "POST", "/confirm-placement");
    await dialog.getByRole("button", { name: "Xác nhận", exact: true }).click();
    expect((await placementResponse).status()).toBe(200);
    await expect(page.locator(".toast").filter({ hasText: /Đã xác nhận nơi thực tập của .+/ })).toBeVisible();
  });

  await test.step("UIT theo dõi kỳ thực tập đến hoàn thành", async () => {
    const detail = page.locator(".job-detail");
    const openStage = async (name) => {
      await page.getByRole("group", { name: "Giai đoạn" }).getByRole("button", { name }).click();
      await page.locator(".jobs-column").getByRole("button").filter({ hasText: jobTitle }).click();
    };
    await openStage(/^Chờ bắt đầu/);

    await page.getByRole("button", { name: "Ghi nhận bắt đầu", exact: true }).click();
    let dialog = getDialog(page, "Ghi nhận bắt đầu thực tập");
    const startResponse = waitForApi(page, "POST", "/uit/placements/");
    await dialog.getByRole("button", { name: "Ghi nhận", exact: true }).click();
    expect((await startResponse).url()).toMatch(/\/start$/);
    await openStage(/^Đang thực tập/);
    await expect(detail).toContainText("Sinh viên đang thực tập");

    await page.getByRole("button", { name: "Ghi nhận hoàn thành", exact: true }).click();
    dialog = getDialog(page, "Ghi nhận hoàn thành");
    const completeResponse = waitForApi(page, "POST", "/uit/placements/");
    await dialog.getByRole("button", { name: "Ghi nhận", exact: true }).click();
    expect((await completeResponse).url()).toMatch(/\/complete$/);
    await openStage("Đã hoàn thành");
    await expect(detail).toContainText("Còn chờ phiếu đánh giá của doanh nghiệp và sinh viên.");
  });

  await test.step("Company gửi đánh giá kỳ thực tập", async () => {
    await logout(page);
    await login(page, accounts.company);
    await openPortalSection(page, "Ứng viên", "Ứng viên");
    await selectCompanyCandidate(page, jobTitle);
    const panel = page.getByTestId("company-internship-evaluation");
    await expect(panel).toContainText("Đã hoàn thành thực tập");
    await panel.getByTestId("rating-workQualityRating").selectOption("5");
    await panel.getByTestId("rating-collaborationRating").selectOption("4");
    await panel.getByTestId("rating-professionalismRating").selectOption("5");
    await panel.getByTestId("rating-overallRating").selectOption("5");
    await panel.getByTestId("evaluation-strengths").fill("Sinh viên chủ động và hoàn thành tốt công việc được giao.");
    await panel.getByTestId("evaluation-improvements").fill("Cần trình bày kết quả ngắn gọn hơn.");
    const evaluationResponse = waitForApi(page, "POST", "/internship-evaluations");
    await panel.getByTestId("submit-internship-evaluation").click();
    expect((await evaluationResponse).status()).toBe(201);
    await expect(panel.getByTestId("evaluation-company-result")).toContainText("5/5");
  });

  await test.step("Student xem đánh giá và gửi phản hồi riêng", async () => {
    await logout(page);
    await login(page, accounts.studentAuxiliary);
    await page.getByRole("button", { name: "Đơn ứng tuyển", exact: true }).first().click();
    await selectApplication(page, jobTitle);
    await expect(page.locator(".application-detail .application-status")).toHaveText("Đã nhận việc");
    const panel = page.getByTestId("student-internship-evaluation");
    await expect(panel.getByTestId("evaluation-company-result")).toContainText("5/5");
    await panel.getByTestId("rating-workQualityRating").selectOption("4");
    await panel.getByTestId("rating-collaborationRating").selectOption("5");
    await panel.getByTestId("rating-professionalismRating").selectOption("4");
    await panel.getByTestId("rating-overallRating").selectOption("4");
    await panel.getByTestId("evaluation-strengths").fill("Doanh nghiệp hướng dẫn tận tình và giao việc sát chuyên môn.");
    await panel.getByTestId("evaluation-improvements").fill("Nên thống nhất lịch phản hồi công việc sớm hơn.");
    const feedbackResponse = waitForApi(page, "POST", "/internship-evaluations");
    await panel.getByTestId("submit-internship-evaluation").click();
    expect((await feedbackResponse).status()).toBe(201);
    await expect(panel.getByTestId("evaluation-student-result")).toContainText("4/5");
    await expect(panel).toContainText("chỉ hiển thị cho bạn và UIT");
  });

  await test.step("UIT đối chiếu đủ hai phiếu", async () => {
    await logout(page);
    await login(page, accounts.admin);
    await openPortalSection(page, "Kết quả tuyển dụng", "Kết quả tuyển dụng");
    await page.getByRole("group", { name: "Giai đoạn" }).getByRole("button", { name: "Đã hoàn thành" }).click();
    await page.locator(".jobs-column").getByRole("button").filter({ hasText: jobTitle }).click();
    await expect(page.getByTestId("admin-evaluation-company")).toContainText("5/5");
    await expect(page.getByTestId("admin-evaluation-student")).toContainText("4/5");
  });
});
