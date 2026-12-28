const requiredKeys = ["name", "code"];
const optionalKeys = ["legalName", "taxCode", "industry", "companySize", "website", "address", "description"];

export const partnerTags = {
  ACTIVE: ["Đang hợp tác", "good"],
  PENDING: ["Chờ xác minh", "action"],
  SUSPENDED: ["Tạm ngưng", "bad"],
  ENDED: ["Đã kết thúc", "ended"],
};
export const partnerTag = (status) => partnerTags[status] || [status, "ended"];

/** Each company is in exactly one group; `status` keeps one group. */
export function groupCompanies(companies, query, status) {
  const keyword = query.trim().toLocaleLowerCase("vi-VN");
  const found = companies.filter(({ name, code, legalName, taxCode }) => [name, code, legalName, taxCode].some((text) => text?.toLocaleLowerCase("vi-VN").includes(keyword)));
  return Object.entries(partnerTags).filter(([key]) => !status || key === status)
    .map(([key, [label]]) => ({ key, label, items: found.filter(({ partnerStatus }) => partnerStatus === key) }))
    .filter(({ items }) => items.length);
}

export const companyForm = (company = {}) => Object.fromEntries([...requiredKeys, ...optionalKeys].map((key) => [key, company[key] || ""]));
export const emptyRecruiter = { fullName: "", title: "", email: "" };

export function companyErrors({ name, code, website }) {
  const errors = {};
  if (name.trim().length < 2) errors.name = "Tên cần ít nhất 2 ký tự.";
  if (!/^[A-Z0-9_-]{2,30}$/.test(code.trim().toUpperCase())) errors.code = "Dùng 2 đến 30 ký tự: chữ không dấu, số, gạch ngang.";
  if (website.trim() && !/^https?:\/\/\S+$/.test(website.trim())) errors.website = "Nhập địa chỉ đầy đủ, bắt đầu bằng https://";
  return errors;
}

export function recruiterErrors({ fullName, email }) {
  const errors = {};
  if (fullName.trim().length < 2) errors.fullName = "Họ tên cần ít nhất 2 ký tự.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = "Email chưa đúng, ví dụ ten@congty.vn.";
  return errors;
}

/** Only the filled fields that the form shows; an empty one is stored as null. */
export const companyPayload = (form) => ({ ...Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value.trim() || null])), code: form.code.trim().toUpperCase() });
export const recruiterPayload = ({ fullName, title, email }) => ({ fullName: fullName.trim(), title: title.trim() || null, email: email.trim().toLowerCase() });

/** Puts the server's "already used" answers beside the field they are about. */
export function takenField(code) {
  return { COMPANY_CODE_EXISTS: "code", COMPANY_TAX_CODE_EXISTS: "taxCode", COMPANY_RECRUITER_EMAIL_EXISTS: "email" }[code] || null;
}

/** What UIT can do with one recruiter account. Accounts of a paused company come back with the company. */
export function recruiterActions({ status }, partnerStatus) {
  if (partnerStatus !== "ACTIVE") return [];
  return { ACTIVE: ["suspend"], PENDING_ACTIVATION: ["link", "suspend"], SUSPENDED: ["reactivate"] }[status] || [];
}
