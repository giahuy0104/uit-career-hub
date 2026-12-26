export const NO_COMPANY_FILTERS = { query: "", industry: "", recruitingOnly: false };

export function filterCompanies(items, { query, industry, recruitingOnly }) {
  const needle = query.trim().toLocaleLowerCase("vi-VN");
  return items.filter((company) => {
    const haystack = [company.name, company.code, company.industry, company.address].filter(Boolean).join(" ").toLocaleLowerCase("vi-VN");
    return haystack.includes(needle) && (!industry || company.industry === industry) && (!recruitingOnly || company.recruitingJobCount > 0);
  });
}

export function companyIndustries(items) {
  return [...new Set(items.map(({ industry }) => industry).filter(Boolean))].sort((left, right) => left.localeCompare(right, "vi"));
}

/** Company size is free text: only a bare number or range gets a unit. */
export function companySizeLabel(value) {
  if (!value) return "Chưa cập nhật";
  return /^[\d\s.,+–-]+$/.test(value) ? `${value.trim().replace(/\s*-\s*/, "–")} người` : value;
}

/** Website is typed by the company: show it only when it is a real http(s) address. */
export function companyWebsite(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? { href: url.href, label: url.hostname.replace(/^www\./, "") } : null;
  } catch {
    return null;
  }
}
