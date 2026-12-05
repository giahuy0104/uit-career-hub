import { CircleNotch, Lightning, Sparkle } from "@phosphor-icons/react";

import { AiResultFrame, useAiRequest } from "../internships/AiAssistant.jsx";

/**
 * UIT: Gemini reads the report totals for the current filters and writes the main points, concerns and next steps.
 * Only aggregates leave the server. {@code filters} are the applied filters; changing them marks an answer as stale.
 */
export function ReportNarrative({ filters, disabled }) {
  const key = JSON.stringify(filters);
  const { busy, suggestion, stale, error, run, dismiss } = useAiRequest(key);
  const result = suggestion?.result;
  return <div className="ai-assist report-narrative">
    <div className="ai-assist-bar">
      <span><Sparkle weight="duotone" />Nhờ AI đọc số liệu theo bộ lọc đang chọn và viết nhận xét. Chỉ số liệu tổng hợp được gửi đi, không có tên sinh viên.</span>
      <button type="button" className="secondary-button small ai-trigger" disabled={busy || disabled}
        onClick={() => void run("/uit/reports/narrative", filters)}>
        {busy ? <><CircleNotch className="spin" />AI đang đọc...</> : <><Lightning />Nhận xét bằng AI</>}
      </button>
    </div>
    <AiResultFrame suggestion={suggestion} stale={stale} error={error} onDismiss={dismiss}
      staleText="Bộ lọc đã đổi sau lần nhận xét này. Bấm “Nhận xét bằng AI” để cập nhật.">
      {result && <>
        <p className="ai-overview"><strong>{result.headline}</strong></p>
        {result.findings.length > 0 && <div className="ai-block"><h4>Nhận xét chính</h4><ul>{result.findings.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
        {result.concerns.length > 0 && <div className="ai-block"><h4>Điểm đáng lo</h4><ul>{result.concerns.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
        {result.actions.length > 0 && <div className="ai-block"><h4>Việc nên làm tiếp</h4><ul>{result.actions.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
      </>}
    </AiResultFrame>
  </div>;
}
