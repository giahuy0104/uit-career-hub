import { useEffect, useState } from "react";
import { CheckCircle, CircleNotch, Lightning, Sparkle, Warning } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { AiResultFrame } from "../internships/AiAssistant.jsx";
import "./job-review-assist.css";

const severityCopy = { HIGH: ["Nghiêm trọng", "high"], MEDIUM: ["Nên xem", "medium"], LOW: ["Lưu ý", "low"] };
const issueCopy = {
  VAGUE: "Mô tả chung chung",
  SCAM_SIGNAL: "Dấu hiệu lừa đảo",
  MISLEADING: "Không khớp nội dung",
  DISCRIMINATION: "Yêu cầu phân biệt",
  INCONSISTENT: "Mâu thuẫn",
  MISSING_INFO: "Thiếu thông tin",
};
const riskCopy = { LOW: "Rủi ro thấp", MEDIUM: "Cần hỏi lại doanh nghiệp", HIGH: "Rủi ro cao" };

/**
 * UIT job review: rule checks load with the post (no AI), and the reviewer may ask Gemini to read it.
 * Both only advise; the approve / revise / reject buttons stay the reviewer's decision.
 */
export function JobReviewAssist({ jobId, version }) {
  const { authorizedRequest } = useAuth();
  const key = `${jobId}:${version}`;
  const [checks, setChecks] = useState({ key: "", items: null, error: "" });
  const [ai, setAi] = useState({ key: "", suggestion: null, error: "", busy: false });

  useEffect(() => {
    let ignore = false;
    authorizedRequest(`/uit/jobs/${jobId}/checks`)
      .then((response) => { if (!ignore) setChecks({ key, items: response.data.checks, error: "" }); })
      .catch(() => { if (!ignore) setChecks({ key, items: null, error: "Chưa kiểm tra tự động được tin này." }); });
    return () => { ignore = true; };
  }, [authorizedRequest, jobId, key]);

  const askAi = async () => {
    setAi({ key, suggestion: null, error: "", busy: true });
    try {
      const response = await authorizedRequest(`/uit/jobs/${jobId}/ai-review`, { method: "POST" });
      setChecks({ key, items: response.data.checks, error: "" });
      setAi({ key, suggestion: response.data.ai, error: "", busy: false });
    } catch (requestError) {
      setAi({ key, suggestion: null, error: requestError?.message || "Không thể kết nối đến hệ thống.", busy: false });
    }
  };

  const items = checks.key === key ? checks.items : null;
  const current = ai.key === key ? ai : { suggestion: null, error: "", busy: false };
  const result = current.suggestion?.result;
  return <section className="job-review-assist" aria-label="Kiểm tra hỗ trợ duyệt tin">
    <header>
      <h3>Kiểm tra tự động</h3>
      <button type="button" className="secondary-button small ai-trigger" disabled={current.busy} onClick={() => void askAi()}>
        {current.busy ? <><CircleNotch className="spin" />AI đang đọc...</> : <><Lightning />Nhờ AI đọc tin</>}
      </button>
    </header>
    {checks.key === key && checks.error && <p className="job-review-note" role="status"><Warning />{checks.error}</p>}
    {!items && !checks.error && <p className="job-review-note" role="status"><CircleNotch className="spin" />Đang kiểm tra...</p>}
    {items && (items.length === 0
      ? <p className="job-review-ok" role="status"><CheckCircle weight="fill" />Không thấy vấn đề theo các quy tắc kiểm tra. UIT vẫn cần đọc nội dung.</p>
      : <ul className="job-review-checks">{items.map((check) => {
        const [label, tone] = severityCopy[check.severity] || [check.severity, "low"];
        return <li key={check.code} className={tone}><span>{label}</span>{check.message}</li>;
      })}</ul>)}
    <AiResultFrame suggestion={current.suggestion} error={current.error} stale={false}
      onDismiss={() => setAi({ key: "", suggestion: null, error: "", busy: false })}>
      {result && <>
        <p className={`job-review-risk ${result.riskLevel.toLowerCase()}`}><Sparkle weight="fill" />{riskCopy[result.riskLevel]}: {result.summary}</p>
        {result.issues.length > 0 && <ul className="job-review-issues">{result.issues.map((issue, index) => <li key={index}>
          <strong>{issueCopy[issue.type] || issue.type}</strong> {issue.detail}{issue.quote && <q>{issue.quote}</q>}
        </li>)}</ul>}
        {result.questions.length > 0 && <div className="ai-block"><h4>Câu hỏi có thể gửi doanh nghiệp</h4><ul>{result.questions.map((question, index) => <li key={index}>{question}</li>)}</ul></div>}
      </>}
    </AiResultFrame>
  </section>;
}
