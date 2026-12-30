/** Who uses each AI feature, its name and what it does. */
export const aiGroups = [
  { key: "student", label: "Sinh viên", features: {
    JOB_RANKER: ["Xếp hạng việc làm", "Đưa tin hợp với hồ sơ của sinh viên lên đầu mục gợi ý."],
    JOB_MATCH: ["Giải thích việc phù hợp", "Viết ngắn gọn vì sao một tin hợp với sinh viên."],
    SEMANTIC_SEARCH: ["Tìm việc theo nghĩa", "Tìm ra tin đúng ý dù sinh viên gõ khác từ trong tin."],
    PROFILE_TIPS: ["Gợi ý hoàn thiện hồ sơ", "Chỉ ra kỹ năng nên bổ sung để hợp với nhiều tin hơn."],
    PLAN_REVIEW: ["Góp ý kế hoạch", "Soát kế hoạch thực tập trước khi sinh viên nộp."],
    LOG_FEEDBACK: ["Góp ý nhật ký tuần", "Soát nhật ký tuần trước khi sinh viên nộp."],
  } },
  { key: "company", label: "Doanh nghiệp", features: {
    SKILL_SUGGEST: ["Gợi ý kỹ năng khi viết tin", "Đề xuất kỹ năng và nhóm ngành theo nội dung tin."],
    JOB_DRAFT_REVIEW: ["Trợ lý viết tin", "Soát tin và viết lại cho rõ trước khi gửi UIT duyệt."],
    APPLICANT_RANKER: ["Xếp hạng ứng viên", "Xếp ứng viên theo mức hợp với tin tuyển dụng."],
    INTERVIEW_QUESTIONS: ["Gợi ý câu hỏi phỏng vấn", "Soạn câu hỏi theo tin và kỹ năng ứng viên đã khai."],
    INTERVIEW_SLOTS: ["Gợi ý giờ phỏng vấn", "Tìm giờ không trùng lịch của hai bên."],
    REJECTION_NOTE: ["Soạn lời nhắn từ chối", "Viết sẵn lời nhắn lịch sự để doanh nghiệp sửa rồi gửi."],
  } },
  { key: "uit", label: "UIT", features: {
    INTERNSHIP_RISK: ["Cảnh báo sớm thực tập", "Báo sinh viên thực tập có dấu hiệu cần hỗ trợ."],
    JOB_MODERATION: ["Hỗ trợ duyệt tin tuyển dụng", "Kiểm tra nội dung tin trước khi UIT duyệt."],
    DUPLICATE_JOBS: ["Phát hiện tin trùng lặp", "Tìm tin giống nhau của cùng hoặc khác doanh nghiệp."],
    PROFILE_REVIEW: ["Hỗ trợ duyệt hồ sơ", "Đối chiếu hồ sơ sinh viên khai với CV."],
    DOCUMENT_CHECK: ["Kiểm tra loại tài liệu", "Đoán loại tài liệu sinh viên tải lên để so với loại đã chọn."],
    EVALUATION_SUMMARY: ["Tóm tắt đánh giá cuối kỳ", "Gom đánh giá và nhật ký thành một đoạn ngắn."],
    LOG_SIMILARITY: ["Nhật ký giống nhau", "Tìm nhật ký thực tập có nội dung trùng nhau."],
    REPORT_NARRATIVE: ["Nhận xét báo cáo", "Viết nhận xét từ số liệu tổng hợp của báo cáo."],
    SKILL_GAP: ["Khoảng trống kỹ năng", "So kỹ năng doanh nghiệp cần với kỹ năng sinh viên có."],
    PLACEMENT_FORECAST: ["Dự báo có chỗ thực tập", "Ước tính số sinh viên sẽ có chỗ đến một ngày."],
    STALLED_APPLICATIONS: ["Hồ sơ dễ bị bỏ quên", "Tìm hồ sơ doanh nghiệp có thể để quá lâu."],
    SKILL_DUPLICATES: ["Kỹ năng trùng trong danh mục", "Tìm kỹ năng viết khác nhau nhưng cùng nghĩa."],
  } },
  { key: "shared", label: "Dùng chung", features: {
    WEEKLY_LOG_SUMMARY: ["Tóm tắt nhật ký", "Gom nhật ký các tuần để doanh nghiệp và UIT đọc nhanh."],
    HELP_ASSISTANT: ["Trợ lý hỏi đáp", "Trả lời câu hỏi về cách dùng hệ thống theo tài liệu hướng dẫn."],
    SCHOOL_ASSISTANT: ["Trợ lý thông tin nhà trường", "Doanh nghiệp và cán bộ UIT hỏi về nhà trường; trả lời từ uit.edu.vn, từ chối chủ đề khác."],
  } },
];

/** The rows of the API under the tab of the people who use them. A feature nobody listed yet still shows, under "Dùng chung". */
export function groupFeatures(rows) {
  const known = new Set(aiGroups.flatMap(({ features }) => Object.keys(features)));
  return aiGroups.map(({ key, label, features }) => {
    const listed = Object.entries(features).flatMap(([feature, [name, does]]) => rows.filter((row) => row.feature === feature).map((row) => ({ ...row, name, does })));
    const others = key === "shared" ? rows.filter(({ feature }) => !known.has(feature)).map((row) => ({ ...row, name: row.feature, does: "" })) : [];
    return { key, label, rows: [...listed, ...others] };
  });
}

export const usesGemini = ({ kind }) => kind === "LLM" || kind === "EMBEDDING";
// Judged by what people do next, not by votes: the backend takes no rating for these.
const unrated = new Set(["SKILL_SUGGEST", "SEMANTIC_SEARCH", "DUPLICATE_JOBS", "INTERVIEW_SLOTS", "PLACEMENT_FORECAST", "SKILL_GAP", "LOG_SIMILARITY", "SKILL_DUPLICATES"]);

const number = (value, digits = 0) => value.toLocaleString("vi-VN", { maximumFractionDigits: digits });
const share = (part, total) => `${Math.round((part / total) * 100)}%`;
const answered = (usage) => usage.success + usage.cached;
const seconds = (ms) => `${number(ms / 1000, 1)} giây`;
const votes = ({ helpful, notHelpful }) => helpful + notHelpful;

/** The four totals on top of the screen. */
export function aiTotals({ usage, features }) {
  const sum = (read) => usage.reduce((total, row) => total + read(row), 0);
  const total = sum((row) => row.total);
  const timed = usage.filter((row) => row.avgLatencyMs != null);
  const calls = timed.reduce((count, row) => count + row.success, 0);
  const helpful = features.reduce((count, { feedback }) => count + feedback.helpful, 0);
  const rated = features.reduce((count, { feedback }) => count + votes(feedback), 0);
  return {
    total: number(total),
    answered: total ? share(sum(answered), total) : "Chưa có",
    time: calls ? seconds(timed.reduce((time, row) => time + row.avgLatencyMs * row.success, 0) / calls) : "Chưa có",
    helpful: rated ? share(helpful, rated) : "Chưa có",
  };
}

/** One line under the feature: who turned it off, how much it is used, what people think of it. */
export function featureLine(row) {
  const rated = votes(row.feedback);
  const use = row.online?.impressions ? `${number(row.online.impressions)} lượt hiện, ${share(row.online.clicks, row.online.impressions)} được bấm.`
    : row.usage?.total ? `${number(row.usage.total)} lượt dùng, ${share(answered(row.usage), row.usage.total)} trả lời được.` : "";
  return [
    !row.enabled && row.updatedBy && `${row.updatedBy} đã tắt.`,
    use,
    rated > 0 && `${row.feedback.helpful} trong ${rated} đánh giá là hữu ích.`,
  ].filter(Boolean).join(" ") || (usesGemini(row) ? "Chưa có lượt dùng nào." : unrated.has(row.feature) ? "" : "Chưa có đánh giá.");
}

const learnedFrom = { simulated: "Dữ liệu mô phỏng", "gemini-generated": "Dữ liệu do Gemini tạo" };

/** The tables of the detail dialog, each `{ title, facts, note }`. */
export function featureDetails(row, days) {
  const { usage, online, model, feedback } = row;
  const rated = votes(feedback);
  const opinion = unrated.has(row.feature) ? [] : [["Người dùng đánh giá hữu ích", rated ? `${feedback.helpful} trong ${rated}` : "Chưa có"]];
  const tables = [];
  if (usage?.total) {
    tables.push({ title: `${number(usage.total)} lượt dùng trong ${days} ngày`, facts: [["Trả lời mới", number(usage.success)], ["Dùng lại kết quả đã có", number(usage.cached)], ["Lỗi", number(usage.failed)], ["Bỏ qua do tắt, thiếu khóa, hết lượt", number(usage.skipped)]] });
    const quality = [...opinion, ...(usage.avgLatencyMs == null ? [] : [["Thời gian trả lời", seconds(usage.avgLatencyMs)]]), ...(usage.promptTokens || usage.outputTokens ? [["Token gửi đi và nhận về", `${number(usage.promptTokens)} và ${number(usage.outputTokens)}`]] : [])];
    if (quality.length) tables.push({ title: "Chất lượng", facts: quality });
  } else if (online) {
    const rate = (count) => online.impressions ? share(count, online.impressions) : "Chưa có";
    tables.push({ title: `Thực tế trong ${days} ngày`, facts: [["Lượt hiện tin gợi ý", number(online.impressions)], ["Được bấm xem", rate(online.clicks)], ["Được ứng tuyển", rate(online.applications)], ...opinion] });
  } else if (opinion.length) tables.push({ title: `Đánh giá trong ${days} ngày`, facts: opinion });
  if (model) {
    const ndcg = model.test?.["ndcg@5"], auc = model.test?.auc;
    tables.push({
      title: "Mô hình",
      facts: [["Loại", model.type === "lightgbm" ? "LightGBM" : "Logistic Regression"], ["Học từ", learnedFrom[model.trainedOn] || "Dữ liệu thật"],
        ...(ndcg != null ? [["Điểm kiểm tra NDCG@5", number(ndcg, 3)]] : auc != null ? [["Điểm kiểm tra AUC", number(auc, 3)]] : [])],
      note: ndcg != null ? "Điểm càng gần 1 thì thứ tự gợi ý càng đúng." : auc != null ? "Điểm 0,5 là đoán bừa, càng gần 1 thì càng phân biệt đúng." : "",
    });
  }
  return tables;
}

export const howItRuns = ({ kind }) => kind === "LLM" ? "Chức năng này gửi nội dung cần đọc cho Gemini."
  : kind === "EMBEDDING" ? "Chức năng này dùng Gemini để hiểu nghĩa câu chữ, rồi so sánh trên máy chủ của trường."
    : "Chức năng này chạy trên máy chủ của trường, không gửi dữ liệu cho Gemini.";

/** Own daily limit: empty means none, otherwise a whole number the backend accepts. */
export const limitErrors = ({ limit }) => limit === "" || (/^\d+$/.test(limit) && Number(limit) >= 1 && Number(limit) <= 1000) ? {} : { limit: "Nhập số nguyên từ 1 đến 1000, hoặc để trống." };
