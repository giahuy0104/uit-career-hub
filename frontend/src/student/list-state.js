export function filterStudentJobs(items, query, internOnly) {
  const normalizedQuery = query.trim().toLocaleLowerCase("vi-VN");

  return items.filter((job) => {
    const haystack = [
      job.title,
      job.company?.name,
      ...(job.skills || []).map((skill) => skill.name),
    ].filter(Boolean).join(" ").toLocaleLowerCase("vi-VN");

    return haystack.includes(normalizedQuery)
      && (!internOnly || job.opportunityType === "INTERNSHIP");
  });
}

export function filterStudentApplications(items, query, status) {
  const normalizedQuery = query.trim().toLocaleLowerCase("vi-VN");

  return items.filter((application) => {
    const haystack = [
      application.job?.title,
      application.job?.company?.name,
    ].filter(Boolean).join(" ").toLocaleLowerCase("vi-VN");

    return haystack.includes(normalizedQuery)
      && (!status || application.status === status);
  });
}

export function resolveVisibleSelection(items, selectedId) {
  return items.find((item) => item.id === selectedId) || items[0] || null;
}

// Same list as the backend's countActive: a withdrawn, rejected or declined application
// does not stop the student from applying to that job again.
const ACTIVE_APPLICATION_STATUSES = new Set([
  "UIT_REVIEWING", "NEEDS_SUPPLEMENT", "FORWARDED_TO_COMPANY", "COMPANY_REVIEWING",
  "INTERVIEW_INVITED", "OFFER_PENDING_STUDENT", "ACCEPTED_PENDING_UIT_CONFIRMATION", "HIRED",
]);

export function activeAppliedJobIds(applications) {
  return new Set(applications
    .filter((application) => ACTIVE_APPLICATION_STATUSES.has(application.status))
    .map((application) => application.job?.id)
    .filter(Boolean));
}
