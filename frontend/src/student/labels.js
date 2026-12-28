export const opportunityLabels = {
  INTERNSHIP: "Thực tập",
  PART_TIME: "Bán thời gian",
  FULL_TIME: "Toàn thời gian",
  FRESHER: "Fresher",
};

export const workModeLabels = { ONSITE: "Tại văn phòng", REMOTE: "Từ xa", HYBRID: "Kết hợp" };

export const documentTypeLabels = {
  CV: "CV ứng tuyển",
  TRANSCRIPT: "Bảng điểm",
  STUDENT_CONFIRMATION: "Giấy xác nhận sinh viên",
  OTHER: "Tài liệu khác",
};

export function formatDate(value) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(value));
}

/** "01/12 – 07/12/2026"; the first year only shows when it differs. */
export function formatPeriod(start, end) {
  const from = formatDate(start);
  return `${start.slice(0, 4) === end.slice(0, 4) ? from.slice(0, 5) : from} – ${formatDate(end)}`;
}

export function formatBytes(value) {
  if (value < 1024 * 1024) return `${Math.max(1, Math.round(value / 1024))} KB`;
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}
