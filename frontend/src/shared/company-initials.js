/** "Sông Hàn Software" -> "SH"; a name that opens with its own short form keeps it: "KMS Technology" -> "KMS". */
export function companyInitials(name = "") {
  const words = name.replace(/\(.*?\)/g, "").split(/\s+/).filter(Boolean);
  if (/^[A-Z]{2,4}$/.test(words[0] || "")) return words[0];
  return words.slice(0, 2).map((word) => word[0]).join("").toUpperCase() || "DN";
}
