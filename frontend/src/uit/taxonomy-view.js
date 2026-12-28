/** The two lists. `key` is the permanent code: `code` for a category, `slug` for a skill. */
export const taxonomyKinds = {
  categories: { label: "Nhóm ngành", noun: "nhóm ngành", key: "code", keyLabel: "Mã nhóm ngành", maxKey: 50, separator: "_", pattern: /^[A-Z0-9_]{2,50}$/, keyError: "Dùng 2 đến 50 ký tự: chữ in hoa không dấu, số, gạch dưới.", namePlaceholder: "Kỹ thuật phần mềm" },
  skills: { label: "Kỹ năng", noun: "kỹ năng", key: "slug", keyLabel: "Mã kỹ năng", maxKey: 80, separator: "-", pattern: /^(?=.{2,80}$)[a-z0-9]+(?:-[a-z0-9]+)*$/, keyError: "Dùng 2 đến 80 ký tự: chữ thường không dấu, số, gạch ngang.", namePlaceholder: "React Native" },
};

export const taxonomyStatuses = { ACTIVE: "Đang dùng", INACTIVE: "Ngừng dùng" };

const lower = (text) => text.toLocaleLowerCase("vi-VN");

/** Items by name inside each status; `status` keeps one group. */
export function groupTaxonomy(kind, items, query, status) {
  const keyword = lower(query.trim());
  const found = items.filter((item) => [item.name, item[taxonomyKinds[kind].key]].some((text) => lower(text).includes(keyword)))
    .sort((a, b) => a.name.localeCompare(b.name, "vi"));
  return Object.entries(taxonomyStatuses).filter(([key]) => !status || key === status)
    .map(([key, label]) => ({ key, label, items: found.filter((item) => item.status === key) }))
    .filter((group) => group.items.length);
}

/** openJobCount counts every post that is not closed yet, drafts included. */
export function usageText({ jobCount, openJobCount }) {
  if (!jobCount) return "Chưa có tin nào dùng";
  return `${jobCount} tin tuyển dụng, ${openJobCount ? `${openJobCount} tin chưa kết thúc` : "đã kết thúc"}`;
}

const normalizeKey = (kind, key) => kind === "categories" ? key.trim().toUpperCase() : key.trim().toLowerCase();

/** "Kiểm thử tự động" gives kiem-thu-tu-dong for a skill and KIEM_THU_TU_DONG for a category. */
export function suggestKey(kind, name) {
  const { separator, maxKey } = taxonomyKinds[kind];
  const words = name.normalize("NFD").replace(/\p{M}/gu, "").replace(/[đĐ]/g, "d").toLowerCase()
    .replace(/\+/g, "p").replace(/#/g, "sharp").replace(/\./g, "").split(/[^a-z0-9]+/).filter(Boolean);
  return normalizeKey(kind, words.join(separator).slice(0, maxKey).replace(/[-_]+$/, ""));
}

const nameErrors = ({ name }) => name.trim().length < 2 ? { name: "Tên cần ít nhất 2 ký tự." } : {};

export function taxonomyErrors(kind, form, editing) {
  const errors = nameErrors(form);
  if (!editing && !taxonomyKinds[kind].pattern.test(normalizeKey(kind, form.key))) errors.key = taxonomyKinds[kind].keyError;
  return errors;
}

export const taxonomyPayload = (kind, { name, key }) => ({ [taxonomyKinds[kind].key]: normalizeKey(kind, key), name: name.trim() });

/** The field an "already used" answer belongs to. */
export const takenTaxonomyField = (code) => ({ TAXONOMY_NAME_EXISTS: "name", TAXONOMY_KEY_EXISTS: "key" })[code] || null;

/** Pairs still worth showing: both skills are in use, under their current names. */
export function openPairs(pairs, skills) {
  const active = new Map(skills.filter(({ status }) => status === "ACTIVE").map((skill) => [skill.id, skill]));
  return pairs.filter(({ keep, other }) => active.has(keep.id) && active.has(other.id))
    .map((pair) => ({ ...pair, keep: { ...pair.keep, name: active.get(pair.keep.id).name }, other: { ...pair.other, name: active.get(pair.other.id).name } }));
}
