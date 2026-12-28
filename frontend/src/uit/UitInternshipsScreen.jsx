import { InternshipsScreen } from "../internships/InternshipsScreen.jsx";
import { AiFeedback } from "../shared/AiFeedback.jsx";
import { describeFactor, riskFactorCopy } from "../shared/ml-copy.js";
import { Tag } from "../student/InternshipParts.jsx";
import { logTag } from "../student/internship-view.js";
import { groupUitInternships, riskTags, uitFirstTab, uitPlanSteps, uitPlanTag, uitRowNote, uitRowTags, withSignals } from "./uit-internship-view.js";

const endpoint = "/uit/internship-supervision";

/** The list needs only the first request; without the others there is just no early warning. */
async function load(request) {
  const [list, ...extras] = await Promise.allSettled(["", "/risk", "/log-similarity", "/overdue"].map((path) => request(`${endpoint}${path}`)));
  if (list.status === "rejected") throw list.reason;
  const [risk, similarity, overdue] = extras.map(({ value }) => value?.data);
  return withSignals(list.value.data, { risk, similarity, overdue });
}

function Risk({ risk }) {
  const tag = riskTags[risk.level] || riskTags.INSUFFICIENT_DATA;
  const scored = risk.level !== "INSUFFICIENT_DATA";
  return <div className={tag[1]}>
    <header><h3>Cảnh báo sớm</h3><Tag tag={tag} /></header>
    {scored ? <p><strong>{Math.round(risk.probability * 100)}%</strong> khả năng kỳ thực tập kết thúc không tốt, dựa trên {risk.submittedWeeks} trên {risk.dueWeeks} tuần nhật ký.</p>
      : <p>Cần ít nhất 2 tuần nhật ký đã nộp để đánh giá, hiện có {risk.submittedWeeks}.</p>}
    {risk.factors.length > 0 && <ul>{risk.factors.map((factor) => <li key={factor.feature}>{describeFactor(riskFactorCopy, factor)}</li>)}</ul>}
  </div>;
}

function Signals({ item: { risk, riskModel, similarLogs } }) {
  if (!risk && !similarLogs.length) return null;
  const scored = risk && risk.level !== "INSUFFICIENT_DATA";
  return <section className="internship-signals" aria-label="Dấu hiệu cần theo dõi">
    {risk && <Risk risk={risk} />}
    {similarLogs.length > 0 && <div><h3>Nhật ký gần giống nhau</h3><ul>{similarLogs.map(({ key, text }) => <li key={key}>{text}</li>)}</ul></div>}
    {(scored || similarLogs.length > 0) && <p className="internship-signals__note">Do máy tính ước lượng từ nhật ký{scored && riskModel?.trainedOn === "simulated" && ", mô hình học trên dữ liệu mô phỏng"}. Chỉ để ưu tiên theo dõi, không phải kết luận.</p>}
    {scored && <AiFeedback feature="INTERNSHIP_RISK" subjectId={risk.placementId} modelVersion={riskModel?.version} question="Cảnh báo này có đúng thực tế?" labels={["Đúng", "Chưa đúng"]} />}
  </section>;
}

const view = {
  role: "admin",
  className: "uit-internships",
  endpoint,
  load,
  showsCompany: true,
  empty: { text: "Sinh viên hiện ở đây sau khi UIT xác nhận nơi thực tập.", route: "admin-placements", button: "Xem Kết quả tuyển dụng" },
  groups: groupUitInternships,
  rowTags: uitRowTags,
  rowNote: uitRowNote,
  firstTab: uitFirstTab,
  Signals,
  logsTabTag: (item, summary) => {
    const overdue = summary ? summary.overdue : item.overdueLogs;
    return overdue > 0 && [`${overdue} quá hạn`, "bad"];
  },
  reviewsLogs: false,
  logTag,
  needsAttention: (log) => log.overdue,
  planTag: uitPlanTag,
  planSteps: uitPlanSteps,
  noPlanText: "Bạn sẽ nhận thông báo khi doanh nghiệp đã xác nhận kế hoạch.",
  revisionTitles: { COMPANY_REVISION_REQUIRED: "Doanh nghiệp yêu cầu sinh viên sửa kế hoạch", UIT_REVISION_REQUIRED: "UIT đã yêu cầu sửa kế hoạch" },
  planAction: "APPROVE",
  planLabel: "Phê duyệt kế hoạch",
  planNextText: "Doanh nghiệp đã xác nhận. Đây là bước duyệt cuối cùng.",
  planConfirmText: "sẽ được duyệt. Sinh viên và doanh nghiệp đều nhận được thông báo. Quyết định này không đổi lại được.",
  planConfirmLabel: "Phê duyệt",
  planRevisionText: "sẽ nhận góp ý này, sửa và nộp lại thẳng cho UIT.",
  planDone: "Đã phê duyệt kế hoạch và báo cho sinh viên, doanh nghiệp.",
};

export const UitInternshipsScreen = (props) => <InternshipsScreen view={view} {...props} />;
