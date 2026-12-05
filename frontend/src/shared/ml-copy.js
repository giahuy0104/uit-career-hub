// Plain-language reasons for the machine-learning models (feature name -> sentence).
const percent = (value) => `${Math.round(value * 100)}%`;
const whole = (value) => Math.round(value);

export const jobFactorCopy = {
  req_skill_ratio: (v) => `Bạn có ${percent(v)} kỹ năng bắt buộc`,
  opt_skill_ratio: (v) => `Bạn có ${percent(v)} kỹ năng nên có`,
  skill_jaccard: () => "Kỹ năng của bạn trùng nhiều với tin",
  category_match: () => "Đúng nhóm ngành bạn quan tâm",
  type_match: () => "Đúng loại cơ hội bạn muốn",
  days_since_published: (v) => v <= 7 ? `Tin mới đăng ${whole(v)} ngày` : "Tin đã đăng một thời gian",
  days_to_deadline: (v) => `Còn ${whole(v)} ngày để nộp`,
  company_popularity: () => "Doanh nghiệp được nhiều sinh viên ứng tuyển",
  history_category_share: () => "Giống các tin bạn từng ứng tuyển",
};

/** Same model as jobFactorCopy, read by the company about an applicant. */
export const applicantFactorCopy = {
  req_skill_ratio: (v) => `Có ${percent(v)} kỹ năng bắt buộc`,
  opt_skill_ratio: (v) => `Có ${percent(v)} kỹ năng nên có`,
  skill_jaccard: () => "Bộ kỹ năng trùng nhiều với tin",
  category_match: () => "Quan tâm đúng nhóm ngành của tin",
  type_match: () => "Muốn đúng loại cơ hội này",
  history_category_share: () => "Từng ứng tuyển các tin cùng nhóm ngành",
  student_skill_count: (v) => `Đã khai ${whole(v)} kỹ năng`,
};

export const riskFactorCopy = {
  submit_ratio: (v) => `Mới nộp ${percent(v)} số tuần đến hạn`,
  late_ratio: (v) => `Nộp trễ ${percent(v)} số tuần`,
  revision_ratio: (v) => `Bị yêu cầu sửa ${percent(v)} số tuần`,
  avg_words: (v) => `Nhật ký ngắn, trung bình ${whole(v)} từ`,
  words_trend: () => "Nhật ký ngày càng ngắn",
  max_repeat: (v) => `Nội dung lặp lại tuần trước (${percent(v)})`,
  difficulty_ratio: () => "Thường nêu khó khăn cần hỗ trợ",
  days_since_last: (v) => `${whole(v)} ngày chưa nộp nhật ký`,
  plan_revisions: (v) => `Kế hoạch bị yêu cầu sửa ${whole(v)} lần`,
};

export const stalledFactorCopy = {
  days_waiting: (v) => `Đã chờ doanh nghiệp ${whole(v)} ngày`,
  opened: () => "Doanh nghiệp đã mở hồ sơ nhưng chưa quyết định",
  company_waiting: (v) => `Doanh nghiệp đang tồn ${whole(v)} hồ sơ`,
  company_answers: (v) => v < 3 ? "Doanh nghiệp ít lịch sử xử lý hồ sơ" : `Doanh nghiệp đã nhận ${whole(v)} hồ sơ gần đây`,
  company_median_days: (v) => `Doanh nghiệp thường trả lời sau ${whole(v)} ngày`,
  company_slow_share: (v) => `${percent(v)} hồ sơ trước đây phải chờ quá 14 ngày`,
  days_since_company_action: (v) => v >= 90 ? "Doanh nghiệp chưa thao tác trên hệ thống" : `Doanh nghiệp không thao tác ${whole(v)} ngày`,
  days_to_deadline: (v) => v < 0 ? "Tin đã quá hạn nhận hồ sơ" : `Còn ${whole(v)} ngày đến hạn tin`,
  positions: (v) => `Tin tuyển ${whole(v)} vị trí`,
};

export function describeFactor(copy, factor) {
  const text = copy[factor.feature];
  return text ? text(factor.value) : factor.feature;
}

export function modelLabel(model) {
  if (!model) return "";
  const kind = model.type === "lightgbm" ? "LightGBM" : "Logistic Regression";
  return `${kind}${model.trainedOn === "simulated" ? ", huấn luyện trên dữ liệu mô phỏng" : ""}`;
}
