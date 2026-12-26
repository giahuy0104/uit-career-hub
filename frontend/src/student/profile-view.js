/** The API accepts these characters only, between 8 and 30 of them. */
export function isValidPhone(value) {
  return value.length >= 8 && value.length <= 30 && /^\+?[0-9][0-9 .()-]*$/.test(value);
}

export function uploadProblem(file) {
  if (file.type !== "application/pdf" || !file.name.toLowerCase().endsWith(".pdf")) return "Chỉ nhận tệp PDF.";
  if (file.size > 10 * 1024 * 1024) return "Tệp lớn hơn 10 MB.";
  return "";
}

/** What the profile still lacks, unfinished items first, with the share that is done. */
export function profileCompletion(profile, documents) {
  const has = (type, status) => documents.some((document) => document.documentType === type && document.verificationStatus === status);
  const paper = (type, label, points) => {
    const done = has(type, "VERIFIED");
    if (done || has(type, "PENDING")) return { key: type, label, points, done, hint: done ? "" : "Đang chờ UIT xác minh" };
    return { key: type, label, points, done, action: "Tải giấy lên" };
  };
  const defaultCv = documents.some((document) => document.documentType === "CV" && document.isDefault && document.verificationStatus === "VERIFIED");
  const cv = { key: "CV", label: "CV mặc định đã xác minh", points: 30, done: defaultCv };
  if (!defaultCv) {
    if (has("CV", "VERIFIED")) cv.hint = "Đặt một CV đã xác minh làm mặc định";
    else if (has("CV", "PENDING")) cv.hint = "Đang chờ UIT xác minh";
    else cv.action = "Tải CV lên";
  }
  const graded = profile.gpa !== null;
  const items = [
    { key: "PHONE", label: "Số điện thoại", points: 10, done: Boolean(profile.phone), action: profile.phone ? undefined : "Thêm số điện thoại" },
    cv,
    paper("TRANSCRIPT", "Bảng điểm", 15),
    paper("STUDENT_CONFIRMATION", "Giấy xác nhận sinh viên", 10),
    { key: "STUDY", label: "Thông tin học tập từ UIT", points: 10, done: graded, hint: graded ? "" : "UIT chưa cập nhật GPA" },
  ];
  return {
    // The account itself, created from UIT data, is worth the first 25 points.
    percent: items.reduce((sum, item) => sum + (item.done ? item.points : 0), 25),
    items: [...items.filter((item) => !item.done), ...items.filter((item) => item.done)],
  };
}
