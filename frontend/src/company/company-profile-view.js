import { companyWebsite } from "../student/company-view.js";

const optionalFields = { industry: "lĩnh vực", description: "giới thiệu", address: "địa chỉ", companySize: "quy mô", website: "website" };

export function profileForm(company) {
  return Object.fromEntries(["name", ...Object.keys(optionalFields)].map((key) => [key, company[key] || ""]));
}

/** "địa chỉ, quy mô và website", or "" when the public profile is complete. */
export function missingFields(company) {
  const labels = Object.entries(optionalFields).filter(([key]) => !company[key]?.trim()).map(([, label]) => label);
  return labels.length > 1 ? `${labels.slice(0, -1).join(", ")} và ${labels.at(-1)}` : labels.join("");
}

export function profileErrors({ name, website }) {
  const errors = {};
  const address = website.trim();
  if (name.trim().length < 2) errors.name = "Tên cần ít nhất 2 ký tự.";
  if (address && !(/^https?:\/\//.test(address) && companyWebsite(address))) errors.website = "Nhập địa chỉ đầy đủ, bắt đầu bằng https://";
  return errors;
}

/** An empty field is stored as null, so students see "Chưa cập nhật" instead of a blank. */
export function profilePayload(form, version) {
  return { ...Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value.trim() || null])), expectedVersion: version };
}

const statusTags = {
  ACTIVE: ["Đang hoạt động", "good"],
  PENDING: ["Chờ xác minh", "action"],
  PENDING_ACTIVATION: ["Chờ kích hoạt", "action"],
  SUSPENDED: ["Tạm ngưng", "ended"],
  LOCKED: ["Bị khóa", "ended"],
  ENDED: ["Đã kết thúc", "ended"],
};
export const statusTag = (status) => statusTags[status] || [status, "ended"];
