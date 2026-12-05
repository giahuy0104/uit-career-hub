import { ChatCircleText, CircleNotch, Lightning } from "@phosphor-icons/react";

import { AiResultFrame, useAiRequest } from "../internships/AiAssistant.jsx";

const kindCopy = { TECHNICAL: "Kỹ thuật", EXPERIENCE: "Kinh nghiệm", BEHAVIORAL: "Cách làm việc" };

/**
 * Company: Gemini drafts interview questions from the job and the skills this applicant declared (matched and missing).
 * No name or contact of the student is sent; the interviewer picks what to ask.
 */
export function InterviewQuestions({ applicationId }) {
  const { busy, suggestion, stale, error, run, dismiss } = useAiRequest(applicationId);
  const result = suggestion?.result;
  return <div className="ai-assist interview-questions">
    <div className="ai-assist-bar">
      <span><ChatCircleText weight="duotone" />Gợi ý câu hỏi phỏng vấn theo tin tuyển dụng và kỹ năng ứng viên đã khai báo. Bạn tự chọn câu hỏi phù hợp.</span>
      <button type="button" className="secondary-button small ai-trigger" disabled={busy}
        onClick={() => void run(`/companies/me/applications/${applicationId}/interview-questions`)}>
        {busy ? <><CircleNotch className="spin" />AI đang soạn...</> : <><Lightning />Gợi ý câu hỏi</>}
      </button>
    </div>
    <AiResultFrame suggestion={suggestion} stale={stale} error={error} onDismiss={dismiss} staleText="">
      {result && <>
        {result.focusAreas.length > 0 && <div className="ai-block"><h4>Nên tập trung</h4><ul>{result.focusAreas.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
        <ol className="interview-question-list">{result.questions.map((item, index) => <li key={index}>
          <strong>{item.question}</strong>
          <small>{kindCopy[item.kind] || item.kind}{item.skill ? ` · ${item.skill}` : ""}</small>
          {item.listenFor && <span>Câu trả lời tốt: {item.listenFor}</span>}
        </li>)}</ol>
      </>}
    </AiResultFrame>
  </div>;
}
