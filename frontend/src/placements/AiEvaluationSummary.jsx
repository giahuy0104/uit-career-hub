import { CircleNotch, Lightning, Sparkle } from "@phosphor-icons/react";

import { AiResultFrame, useAiRequest } from "../internships/AiAssistant.jsx";

const consistencyCopy = {
  CONSISTENT: ["Thống nhất", "low"],
  MIXED: ["Khác nhau vài điểm", "medium"],
  CONFLICTING: ["Mâu thuẫn", "high"],
};

/**
 * UIT: end-of-term AI summary from the questionnaires and weekly logs. The result is not saved to the placement;
 * the reviewer reads it and decides. {@code evaluationsKey} changes when a questionnaire arrives, marking an older
 * summary as stale.
 */
export function AiEvaluationSummary({ placementId, evaluationsKey }) {
  const { busy, suggestion, stale, error, run, dismiss } = useAiRequest(evaluationsKey);
  const result = suggestion?.result;
  const consistency = result?.consistency && consistencyCopy[result.consistency.level];
  return <div className="ai-assist">
    <div className="ai-assist-bar">
      <span><Sparkle weight="duotone" />Tổng kết nhanh từ phiếu đánh giá của doanh nghiệp, phản hồi của sinh viên và nhật ký tuần. AI không chấm điểm thay UIT.</span>
      <button type="button" className="secondary-button small ai-trigger" disabled={busy}
        onClick={() => void run(`/uit/placements/${placementId}/evaluation-summary`)}>
        {busy ? <><CircleNotch className="spin" />AI đang đọc...</> : <><Lightning />Tóm tắt bằng AI</>}
      </button>
    </div>
    <AiResultFrame suggestion={suggestion} stale={stale} error={error} onDismiss={dismiss}
      staleText="Đã có phiếu đánh giá mới sau lần tóm tắt này. Bấm “Tóm tắt bằng AI” để cập nhật.">
      {result && <>
        <p className="ai-overview">{result.overview}</p>
        {consistency && <p className={`ai-consistency ${consistency[1]}`}><strong>Mức thống nhất: {consistency[0]}.</strong> {result.consistency.detail}</p>}
        {result.strengths.length > 0 && <div className="ai-block"><h4>Điểm mạnh</h4><ul>{result.strengths.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
        {result.improvements.length > 0 && <div className="ai-block"><h4>Cần cải thiện</h4><ul>{result.improvements.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
        {result.followUps.length > 0 && <div className="ai-block"><h4>UIT nên kiểm tra thêm</h4><ul>{result.followUps.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
      </>}
    </AiResultFrame>
  </div>;
}
