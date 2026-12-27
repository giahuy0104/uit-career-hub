import { CircleNotch, Lightning, PencilLine } from "@phosphor-icons/react";

import { AiResultFrame, useAiRequest } from "../internships/AiAssistant.jsx";

/**
 * Company: Gemini drafts a polite "not suitable" note from the job and the applicant's matched / missing skills,
 * built around the reason the company already typed (if any). The company edits it before sending.
 */
export function RejectionNote({ applicationId, stage, hint, onUse }) {
  const { busy, suggestion, stale, error, run, dismiss } = useAiRequest(`${applicationId}:${stage}`);
  const result = suggestion?.result;
  return <div className="ai-assist rejection-note">
    <div className="ai-assist-bar">
      <span><PencilLine weight="duotone" />{hint.trim() ? "AI viết lại lý do cho lịch sự, kèm góp ý cho sinh viên." : "AI soạn lời nhắn lịch sự, kèm góp ý cho sinh viên."}</span>
      <button type="button" className="secondary-button small ai-trigger" disabled={busy}
        onClick={() => void run(`/companies/me/applications/${applicationId}/rejection-note`, { stage, hint: hint.trim().slice(0, 300) || null })}>
        {busy ? <><CircleNotch className="spin" />AI đang soạn...</> : <><Lightning />Soạn lời nhắn</>}
      </button>
    </div>
    <AiResultFrame suggestion={suggestion} stale={stale} error={error} onDismiss={dismiss} staleText="">
      {result && <>
        <p className="rejection-note-text">{result.note}</p>
        {result.improvements.length > 0 && <div className="ai-block"><h4>Gợi ý học thêm</h4><ul>{result.improvements.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
        <button type="button" className="secondary-button small" onClick={() => onUse(result.note)}>Dùng lời nhắn này</button>
      </>}
    </AiResultFrame>
  </div>;
}
