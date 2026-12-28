import { InternshipsScreen } from "../internships/InternshipsScreen.jsx";
import { awaitingLogs, companyLogTag, companyPlanSteps, companyPlanTag, firstTab, groupInternships, internshipTags } from "./company-internship-view.js";

const view = {
  role: "company",
  endpoint: "/company/internships",
  load: async (request) => (await request("/company/internships")).data,
  empty: { text: "Sinh viên hiện ở đây sau khi nhận offer và được UIT xác nhận.", route: "company-candidates", button: "Xem ứng viên" },
  groups: groupInternships,
  rowTags: internshipTags,
  firstTab,
  logsTabTag: (item, summary) => {
    const awaiting = summary ? summary.awaitingCompany : awaitingLogs(item);
    return awaiting > 0 && [`${awaiting} chờ xác nhận`, "action"];
  },
  reviewsLogs: true,
  logTag: companyLogTag,
  needsAttention: (log) => log.availableActions.includes("CONFIRM"),
  planTag: companyPlanTag,
  planSteps: companyPlanSteps,
  noPlanText: "Bạn sẽ nhận thông báo khi có kế hoạch cần xác nhận.",
  revisionTitles: { COMPANY_REVISION_REQUIRED: "Bạn đã yêu cầu sửa kế hoạch", UIT_REVISION_REQUIRED: "UIT yêu cầu sinh viên sửa kế hoạch" },
  planAction: "CONFIRM",
  planLabel: "Xác nhận kế hoạch",
  planNextText: "Xác nhận xong, kế hoạch được chuyển đến UIT.",
  planConfirmText: "sẽ được chuyển đến UIT phê duyệt.",
  planConfirmLabel: "Xác nhận",
  planRevisionText: "sẽ nhận góp ý này và nộp lại.",
  planDone: "Đã xác nhận và chuyển kế hoạch đến UIT.",
};

export const CompanyInternshipsScreen = (props) => <InternshipsScreen view={view} {...props} />;
