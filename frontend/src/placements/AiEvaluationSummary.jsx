import { CircleNotch } from "@phosphor-icons/react";

import { AiResultFrame, useAiRequest } from "../internships/AiAssistant.jsx";

const consistencyCopy = {
  CONSISTENT: ["Hai phiếu thống nhất", "good"],
  MIXED: ["Hai phiếu khác nhau vài điểm", "action"],
  CONFLICTING: ["Hai phiếu mâu thuẫn", "bad"],
};
const lists = [["strengths", "Điểm mạnh"], ["improvements", "Cần cải thiện"], ["followUps", "UIT nên kiểm tra thêm"]];

/**
 * UIT: end-of-term AI summary from the questionnaires and weekly logs. The result is not saved to the placement;
 * the reviewer reads it and decides. {@code evaluationsKey} changes when a questionnaire arrives, marking an older
 * summary as stale.
 */
export function AiEvaluationSummary({ placementId, evaluationsKey }) {
  const { busy, suggestion, stale, error, run, dismiss } = useAiRequest(evaluationsKey);
  const result = suggestion?.result;
  const consistency = result?.consistency && consistencyCopy[result.consistency.level];
  return <div className="review-assist">
    <div className="review-assist__buttons"><button type="button" className="secondary-button" disabled={busy} onClick={() => void run(`/uit/placements/${placementId}/evaluation-summary`)}>
      {busy && <CircleNotch className="spin" size={18} />}{busy ? "AI đang đọc..." : "Tóm tắt bằng AI"}
    </button></div>
    <AiResultFrame suggestion={suggestion} stale={stale} error={error} onDismiss={dismiss}
      staleText="Đã có phiếu đánh giá mới sau lần tóm tắt này. Bấm “Tóm tắt bằng AI” để cập nhật.">
      {result && <>
        <p>{result.overview}</p>
        {consistency && <p><span className={`application-tag ${consistency[1]}`}>{consistency[0]}</span> {result.consistency.detail}</p>}
        {lists.filter(([key]) => result[key].length).map(([key, label]) => <div className="ai-block" key={key}><h4>{label}</h4><ul>{result[key].map((item, index) => <li key={index}>{item}</li>)}</ul></div>)}
      </>}
    </AiResultFrame>
  </div>;
}
