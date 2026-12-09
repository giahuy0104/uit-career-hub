import { useState } from "react";
import { ArrowsClockwise, CheckCircle, CircleNotch, Lightning, ListChecks, Warning } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { AiResultFrame } from "../internships/AiAssistant.jsx";
import "../uit/job-review-assist.css";

const severityCopy = { HIGH: ["Nghiêm trọng", "high"], MEDIUM: ["Nên sửa", "medium"], LOW: ["Lưu ý", "low"] };
const fieldCopy = { title: "Tiêu đề", description: "Mô tả", requirements: "Yêu cầu", benefits: "Quyền lợi", general: "Chung" };

/**
 * Company: before sending a post to UIT, run the same rule checks UIT uses and, if wanted, let Gemini suggest fixes and a
 * clearer rewrite. Nothing is saved; "Dùng bản gợi ý" only fills the form, and the company still edits and sends it.
 */
export function JobDraftReview({ form, jobId, onApply }) {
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
  const hasText = (form.description + form.requirements).trim().length >= 30;
  return <section className="job-review-assist" aria-label="Kiểm tra tin trước khi gửi">
    <header>
      <h3><ListChecks /> Kiểm tra trước khi gửi UIT</h3>
      <span className="job-review-buttons">
        <button type="button" className="secondary-button small" disabled={Boolean(state.busy)} onClick={() => void run(false)}>
          {state.busy === "rules" ? <><CircleNotch className="spin" />Đang kiểm tra...</> : <>{stale ? <ArrowsClockwise /> : <ListChecks />}Kiểm tra nhanh</>}
        </button>
        <button type="button" className="secondary-button small ai-trigger" disabled={Boolean(state.busy) || !hasText}
          title={hasText ? undefined : "Viết mô tả và yêu cầu trước"} onClick={() => void run(true)}>
          {state.busy === "ai" ? <><CircleNotch className="spin" />AI đang đọc...</> : <><Lightning />AI góp ý & viết lại</>}
        </button>
      </span>
    </header>
    {state.error && <p className="job-review-note" role="alert"><Warning />{state.error}</p>}
    {stale && <p className="job-review-note" role="status"><Warning />Tin đã sửa sau lần kiểm tra này. Bấm kiểm tra lại để cập nhật.</p>}
    {state.checks && (state.checks.length === 0
      ? <p className="job-review-ok" role="status"><CheckCircle weight="fill" />Không thấy vấn đề theo các quy tắc UIT dùng khi duyệt.</p>
      : <ul className="job-review-checks">{state.checks.map((check) => {
        const [label, tone] = severityCopy[check.severity] || [check.severity, "low"];
        return <li key={check.code} className={tone}><span>{label}</span>{check.message}</li>;
      })}</ul>)}
    <AiResultFrame suggestion={state.ai} error="" stale={false} onDismiss={() => setState((current) => ({ ...current, ai: null }))}>
      {result && <>
        <p className="ai-overview">{result.overall}</p>
        {result.issues.length > 0 && <ul className="job-review-issues">{result.issues.map((issue, index) => <li key={index}>
          <strong>{fieldCopy[issue.field] || issue.field}:</strong> {issue.comment}{issue.suggestion && <q>{issue.suggestion}</q>}
        </li>)}</ul>}
        {["description", "requirements"].filter((field) => result[field]).map((field) => <div className="ai-block job-draft-rewrite" key={field}>
          <h4>{field === "description" ? "Mô tả công việc gợi ý" : "Yêu cầu ứng viên gợi ý"}</h4>
          <pre>{result[field]}</pre>
          <button type="button" className="secondary-button small" onClick={() => onApply(field, result[field])}>Dùng bản gợi ý</button>
        </div>)}
      </>}
    </AiResultFrame>
  </section>;
}
