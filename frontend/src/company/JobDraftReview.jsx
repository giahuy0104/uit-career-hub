import { useState } from "react";
import { CheckCircle, CircleNotch, Lightning, Warning } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { AiResultFrame } from "../internships/AiAssistant.jsx";

const severityCopy = { HIGH: ["Nghiêm trọng", "high"], MEDIUM: ["Nên sửa", "medium"], LOW: ["Lưu ý", "low"] };
const fieldCopy = { title: "Tiêu đề", description: "Mô tả", requirements: "Yêu cầu", benefits: "Quyền lợi", general: "Chung" };

/**
 * Company: before sending a post to UIT, run the same rule checks UIT uses and, if wanted, let Gemini suggest fixes and a
 * clearer rewrite. Nothing is saved; "Dùng bản gợi ý" only fills the form, and the company still edits and sends it.
 */
export function JobDraftReview({ form, jobId, hasText, onApply }) {
  const { authorizedRequest } = useAuth();
  const key = JSON.stringify(form);
  const [state, setState] = useState({ key: "", checks: null, ai: null, error: "", busy: "" });

  const run = async (withAi) => {
    setState((current) => ({ ...current, busy: withAi ? "ai" : "rules", error: "" }));
    try {
      const response = await authorizedRequest("/companies/me/jobs/draft-review", { method: "POST", body: JSON.stringify({
        jobId: jobId || null, title: form.title, opportunityType: form.opportunityType, workMode: form.workMode, location: form.location,
        positions: Number(form.positions) || null, deadline: form.deadline || null, description: form.description,
        requirements: form.requirements, benefits: form.benefits, skillIds: form.skillIds, categoryIds: form.categoryIds, withAi,
      }) });
      setState((current) => ({ key, checks: response.data.checks, ai: withAi ? response.data.ai : current.ai, error: "", busy: "" }));
    } catch (requestError) {
      setState((current) => ({ ...current, error: requestError?.message || "Không thể kết nối đến hệ thống.", busy: "" }));
    }
  };

  const stale = state.checks && state.key !== key;
  const result = state.ai?.result;
  return <section className="post-card post-check" aria-label="Kiểm tra trước khi gửi">
    <div><h2>Kiểm tra trước khi gửi</h2><p>Dùng cùng quy tắc UIT dùng khi duyệt.</p></div>
    <div className="post-check__buttons">
      <button type="button" className="secondary-button" disabled={Boolean(state.busy)} onClick={() => void run(false)}>{state.busy === "rules" && <CircleNotch className="spin" size={18} />}Kiểm tra nhanh</button>
      <button type="button" className="secondary-button" disabled={Boolean(state.busy) || !hasText} onClick={() => void run(true)}>{state.busy === "ai" ? <CircleNotch className="spin" size={18} /> : <Lightning size={18} />}{state.busy === "ai" ? "AI đang đọc..." : "AI góp ý và viết lại"}</button>
    </div>
    {!hasText && <p>Viết mô tả và yêu cầu trước để AI góp ý được.</p>}
    {state.error && <p className="student-alert" role="alert"><Warning size={20} /><span>{state.error}</span></p>}
    {stale && <p role="status">Tin đã sửa sau lần kiểm tra này. Bấm kiểm tra lại để cập nhật.</p>}
    {state.checks && (state.checks.length === 0
      ? <p className="post-check__ok" role="status"><CheckCircle size={20} weight="fill" />Không thấy vấn đề nào theo quy tắc của UIT.</p>
      : <ul className="post-check__list">{state.checks.map((check) => {
        const [label, tone] = severityCopy[check.severity] || severityCopy.LOW;
        return <li key={check.code} className={tone}><strong>{label}</strong>{check.message}</li>;
      })}</ul>)}
    <AiResultFrame suggestion={state.ai} error="" stale={false} onDismiss={() => setState((current) => ({ ...current, ai: null }))}>
      {result && <>
        <p className="ai-overview">{result.overall}</p>
        {result.issues.length > 0 && <ul className="post-check__issues">{result.issues.map((issue, index) => <li key={index}>
          <strong>{fieldCopy[issue.field] || issue.field}:</strong> {issue.comment}{issue.suggestion && <q>{issue.suggestion}</q>}
        </li>)}</ul>}
        {["description", "requirements"].filter((field) => result[field]).map((field) => <div className="ai-block" key={field}>
          <h4>{field === "description" ? "Mô tả gợi ý" : "Yêu cầu gợi ý"}</h4>
          <p className="post-check__rewrite">{result[field]}</p>
          <button type="button" className="secondary-button" onClick={() => onApply(field, result[field])}>Dùng bản gợi ý</button>
        </div>)}
      </>}
    </AiResultFrame>
  </section>;
}
