/** Which screen of a role a notification opens. */
export function notificationRoute(role, notification) {
  const link = notification.deepLink || "";
  const type = notification.type || "";
  const internshipResource = ["INTERNSHIP_PLAN", "INTERNSHIP_WEEKLY_LOG"].includes(notification.resourceType);
  if (role === "admin") {
    if (link.includes("/uit/internship-supervision") || internshipResource) return "admin-internships";
    if (link.includes("/uit/jobs") || notification.resourceType === "JOB_POST") return "admin-jobs";
    if (link.includes("/uit/student-documents") || notification.resourceType === "STUDENT_DOCUMENT") return "admin-documents";
    if (link.includes("/placements") || /PLACEMENT|HIRED/.test(type)) return "admin-placements";
    if (link.includes("/uit/applications") || notification.resourceType === "APPLICATION") return "admin-applications";
    return "admin-dashboard";
  }
  if (role === "company") {
    if (link.includes("/company/internships") || internshipResource) return "company-internships";
    if (link.includes("/company/jobs") || notification.resourceType === "JOB_POST") return "company-jobs";
    if (link.includes("/interview") || /INTERVIEW/.test(type)) return "company-interviews";
    if (link.includes("/company/candidates") || notification.resourceType === "APPLICATION") return "company-candidates";
    return "company-dashboard";
  }
  if (link.includes("/student/internships") || internshipResource) return "internships";
  if (link.includes("/interview") || /INTERVIEW/.test(type)) return "interviews";
  if (link.includes("/profile") || notification.resourceType === "STUDENT_DOCUMENT") return "profile";
  if (link.includes("/applications") || notification.resourceType === "APPLICATION") return "applications";
  if (link.includes("/jobs") || notification.resourceType === "JOB_POST") return "jobs";
  return "dashboard";
}

export function needsAttention(type = "") {
  return /REJECT|FAILED|DECLINED|REVISION|SUPPLEMENT|REMINDER/.test(type);
}

/** Icon key for the student and company list. */
export function studentIcon({ type = "", resourceType }) {
  if (needsAttention(type)) return "attention";
  if (/INTERVIEW/.test(type)) return "interview";
  if (/^OFFER|PLACEMENT_CONFIRMED|JOB/.test(type)) return "job";
  if (resourceType === "STUDENT_DOCUMENT") return "document";
  return ["INTERNSHIP_PLAN", "INTERNSHIP_WEEKLY_LOG"].includes(resourceType) ? "internship" : "application";
}

/** Items arrive newest first; returns the non-empty groups Hôm nay, Hôm qua, Trước đó. */
export function groupByDay(items, now = Date.now()) {
  const today = new Date(now).setHours(0, 0, 0, 0);
  const yesterday = new Date(today).setDate(new Date(today).getDate() - 1);
  const groups = [["Hôm nay", []], ["Hôm qua", []], ["Trước đó", []]];
  for (const item of items) {
    const at = new Date(item.createdAt).getTime();
    groups[at >= today ? 0 : at >= yesterday ? 1 : 2][1].push(item);
  }
  return groups.filter(([, entries]) => entries.length);
}
