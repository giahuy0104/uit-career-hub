import { groupReviews } from "./application-review-view.js";

export const documentTabs = [
  ["PENDING", "Chờ xác minh", ["Không có tài liệu nào chờ xác minh", "Sinh viên tải tài liệu mới thì sẽ hiện ở đây và bạn nhận được thông báo."]],
  ["VERIFIED", "Đã xác minh", ["Chưa có tài liệu nào được xác minh", "Tài liệu UIT đã xác minh sẽ hiện ở đây."]],
  ["REJECTED", "Đã từ chối", ["Chưa có tài liệu nào bị từ chối", "Tài liệu UIT đã từ chối sẽ hiện ở đây."]],
];

export function filterDocuments(items, query, type) {
  const keyword = query.trim().toLocaleLowerCase("vi-VN");
  return items.filter(({ student, fileName, documentType }) => (!type || documentType === type)
    && `${student.fullName} ${student.studentCode} ${fileName}`.toLocaleLowerCase("vi-VN").includes(keyword));
}

/** Waiting documents by age; decided ones in one group, in the order the API gives (newest first). */
export function groupDocuments(items, status, now = Date.now()) {
  if (status === "PENDING") return groupReviews(items, ({ createdAt }) => createdAt, now, "Mới tải lên");
  return items.length ? [{ key: status, label: documentTabs.find(([value]) => value === status)[1], items }] : [];
}

/** The lines above the buttons, or what was decided. `checks` is empty until the automatic check answers. */
export function documentHeading(status, checks = []) {
  if (status === "VERIFIED") return { title: "UIT đã xác minh tài liệu này", text: "Sinh viên dùng được tệp này khi nộp đơn. Quyết định không đổi lại được." };
  if (status === "REJECTED") return { title: "UIT đã từ chối tài liệu này", text: "Sinh viên đã nhận thông báo và có thể tải lên bản khác. Quyết định không đổi lại được." };
  const toRead = checks.filter(({ severity }) => severity !== "LOW").length;
  return { title: toRead ? `Nên xem ${toRead} mục trước khi xác minh` : "Tài liệu đang chờ xác minh", text: "Mở tệp để đối chiếu. Xác minh xong, sinh viên dùng được tệp này khi nộp đơn." };
}
