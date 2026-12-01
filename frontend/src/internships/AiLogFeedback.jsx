import { CheckCircle, CircleNotch, Lightning, Sparkle } from "@phosphor-icons/react";

import { AiResultFrame, useAiRequest } from "./AiAssistant.jsx";

const fieldLabel = {
  workSummary: "Công việc đã làm",
  outcomes: "Kết quả",
  difficulties: "Khó khăn",
  nextPlan: "Kế hoạch tuần sau",
  general: "Chung",
};
const severityLabel = { HIGH: "Nên sửa", MEDIUM: "Cân nhắc", LOW: "Gợi ý" };

/** Student: feedback on the weekly log draft in the form, before submitting. The log itself is never changed. */
export function AiLogFeedback({ placementId, weekNumber, form }) {
  const draftKey = JSON.stringify([weekNumber, form.workSummary, form.outcomes, form.difficulties, form.nextPlan]);
  const { busy, suggestion, stale, error, run, dismiss } = useAiRequest(draftKey);
  const hasContent = [form.workSummary, form.outcomes, form.difficulties, form.nextPlan].some((value) => value?.trim());
  const result = suggestion?.result;
  return <div className="ai-assist">
    <div className="ai-assist-bar">
      <span><Sparkle weight="duotone" />Nhờ AI đọc bản nháp trước khi nộp: chỗ còn chung chung, kết quả chưa đo được, nội dung lặp tuần trước. Bạn tự quyết định có sửa hay không.</span>
      <button type="button" className="secondary-button small ai-trigger" disabled={busy || !hasContent}
        title={hasContent ? undefined : "Viết nhật ký trước"}
        onClick={() => void run(`/student/internships/${placementId}/weekly-logs/ai-feedback`, {
          weekNumber, workSummary: form.workSummary, outcomes: form.outcomes, difficulties: form.difficulties, nextPlan: form.nextPlan,
        })}>
        {busy ? <><CircleNotch className="spin" />AI đang đọc...</> : <><Lightning />Nhờ AI góp ý</>}
      </button>
    </div>
    <AiResultFrame suggestion={suggestion} stale={stale} error={error} onDismiss={dismiss}
      staleText="Nhật ký đã thay đổi sau lần góp ý này. Bấm “Nhờ AI góp ý” để nhận góp ý cho nội dung mới.">
      {result && <>
        <p className="ai-overview">{result.overall}</p>
        {result.strengths?.length > 0 && <div className="ai-block"><h4>Điểm đã tốt</h4><ul className="ai-list ai-list-good">{result.strengths.map((item, index) => <li key={index}><CheckCircle weight="fill" />{item}</li>)}</ul></div>}
        {result.issues?.length > 0 && <div className="ai-block"><h4>Có thể viết rõ hơn</h4><ul className="ai-list">{result.issues.map((issue, index) => <li key={index}>
          <strong>{fieldLabel[issue.field] || issue.field} · {severityLabel[issue.severity] || issue.severity}:</strong> {issue.comment}
          {issue.suggestion && <small> Gợi ý: {issue.suggestion}</small>}
        </li>)}</ul></div>}
      </>}
    </AiResultFrame>
  </div>;
}
