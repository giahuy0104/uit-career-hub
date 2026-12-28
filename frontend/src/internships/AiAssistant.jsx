import { useState } from "react";
import { CheckCircle, CircleNotch, Info, Lightning, Sparkle, Warning, X } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { Status } from "../shared/WorkspaceShell.jsx";
import { AiFeedback } from "../shared/AiFeedback.jsx";
import "./ai-assistant.css";

const planFieldLabel = {
  objectives: "Mục tiêu",
  expectedTasks: "Công việc dự kiến",
  expectedSkills: "Kỹ năng dự kiến",
  general: "Chung",
};

const severityCopy = {
  HIGH: ["Quan trọng", "urgent"],
  MEDIUM: ["Nên sửa", "warning"],
  LOW: ["Gợi ý thêm", "neutral"],
};

const flagCopy = {
  TOO_SHORT: ["Nội dung quá ngắn", "warning"],
  REPEATED: ["Lặp lại tuần trước", "warning"],
  NEEDS_SUPPORT: ["Cần hỗ trợ", "urgent"],
};

const roleBase = {
  company: "/company/internships",
  admin: "/uit/internship-supervision",
};

const dateTimeFormatter = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" });

function formatTime(value) {
  return value ? dateTimeFormatter.format(new Date(value)) : "";
}

/**
 * Calls an AI endpoint on demand and keeps the last answer, together with the input it was made
 * from. When `inputKey` no longer matches that input the answer is marked stale, so nobody mistakes
 * it for feedback on the current content.
 */
export function useAiRequest(inputKey) {
  const { authorizedRequest } = useAuth();
  const [busy, setBusy] = useState(false);
  const [suggestion, setSuggestion] = useState(null);
  const [answeredKey, setAnsweredKey] = useState(null);
  const [error, setError] = useState("");

  const run = async (path, body) => {
    if (busy) return;
    const requestKey = inputKey;
    setBusy(true);
    setError("");
    try {
      const response = await authorizedRequest(path, { method: "POST", body: JSON.stringify(body || {}) });
      setSuggestion(response.data);
      setAnsweredKey(requestKey);
    } catch (requestError) {
      setSuggestion(null);
      setError(requestError?.message || "Không thể kết nối đến hệ thống.");
    } finally {
      setBusy(false);
    }
  };

  const stale = Boolean(suggestion) && answeredKey !== inputKey;
  return { busy, suggestion, stale, error, run, dismiss: () => { setSuggestion(null); setError(""); } };
}

/** Frame shared by every AI result: clear label, disclaimer and a way to ignore it. */
export function AiResultFrame({ suggestion, stale, staleText, error, onDismiss, children }) {
  if (error) return <div className="ai-card ai-card-muted" role="alert"><Warning />{error}</div>;
  if (!suggestion) return null;
  // A "no suggestion" notice about old input is just noise once the input changed.
  if (!suggestion.available) return stale ? null : <div className="ai-card ai-card-muted" role="status"><Info /><span><strong>Chưa có gợi ý.</strong> {suggestion.message}</span></div>;
  return <section className={`ai-card ${stale ? "ai-card-stale" : ""}`} aria-label="Gợi ý từ AI">
    {stale && <p className="ai-stale-note" role="status"><Warning />{staleText}</p>}
    <header className="ai-card-header">
      <span className="ai-badge"><Sparkle weight="fill" />Gợi ý từ AI</span>
      <small>{suggestion.status === "CACHED" ? "Kết quả đã lưu" : "Vừa tạo"} · {formatTime(suggestion.generatedAt)}</small>
      <button type="button" className="ai-dismiss" aria-label="Bỏ qua gợi ý" onClick={onDismiss}><X /></button>
    </header>
    {children}
    {!stale && <AiFeedback feature={suggestion.feature} subjectId={suggestion.suggestionId} />}
    <p className="ai-disclaimer">Nội dung do AI tạo chỉ để tham khảo, có thể chưa chính xác và không được lưu vào hồ sơ. Mọi quyết định do người dùng đưa ra.</p>
  </section>;
}

/** AI1: student asks for feedback on the plan currently in the form (no need to save first). */
export function AiPlanReview({ placementId, form }) {
  const planKey = JSON.stringify([form.objectives, form.expectedTasks, form.expectedSkills].map((value) => value?.trim() || ""));
  const { busy, suggestion, stale, error, run, dismiss } = useAiRequest(planKey);
  const hasContent = [form.objectives, form.expectedTasks, form.expectedSkills].some((value) => value?.trim());
  const result = suggestion?.result;

  return <div className="ai-assist">
    <div className="ai-assist-bar">
      <span><Sparkle weight="duotone" />AI có thể soát kế hoạch và chỉ ra chỗ còn thiếu trước khi bạn nộp. Sửa hay không là do bạn.</span>
      <button type="button" className="secondary-button small ai-trigger" disabled={busy || !hasContent}
        title={hasContent ? undefined : "Nhập mục tiêu, công việc hoặc kỹ năng trước"}
        onClick={() => void run(`/student/internships/${placementId}/plan/ai-review`, {
          objectives: form.objectives, expectedTasks: form.expectedTasks, expectedSkills: form.expectedSkills,
        })}>
        {busy ? <><CircleNotch className="spin" />AI đang đọc...</> : <><Lightning />Nhờ AI soát</>}
      </button>
    </div>
    <AiResultFrame suggestion={suggestion} stale={stale} error={error} onDismiss={dismiss}
      staleText="Kế hoạch đã thay đổi sau lần góp ý này. Bấm “Nhờ AI soát” để nhận góp ý cho nội dung mới.">
      {result && <>
        <p className="ai-overview">{result.overall}</p>
        {result.strengths?.length > 0 && <div className="ai-block"><h4>Điểm đã tốt</h4><ul className="ai-list ai-list-good">{result.strengths.map((item, index) => <li key={index}><CheckCircle weight="fill" />{item}</li>)}</ul></div>}
        {result.issues?.length > 0
          ? <div className="ai-block"><h4>Điểm nên xem lại</h4><ol className="ai-issues">{result.issues.map((issue, index) => {
            const [label, tone] = severityCopy[issue.severity] || severityCopy.MEDIUM;
            return <li key={index}>
              <div className="ai-issue-head"><Status tone={tone}>{label}</Status><small>{planFieldLabel[issue.field] || "Chung"}</small></div>
              <p>{issue.comment}</p>
              {issue.suggestion && <p className="ai-suggestion"><strong>Gợi ý:</strong> {issue.suggestion}</p>}
            </li>;
          })}</ol></div>
          : <p className="ai-empty">AI không thấy điểm nào cần sửa thêm.</p>}
      </>}
    </AiResultFrame>
  </div>;
}

/**
 * AI2: company/UIT reviewer asks for a summary of the weekly logs as last submitted.
 * `logsKey` changes whenever a log is submitted again or reviewed, which marks an older summary stale.
 */
export function AiWeeklyLogSummary({ role, placementId, logsKey, onSelectWeek }) {
  const { busy, suggestion, stale, error, run, dismiss } = useAiRequest(logsKey);
  const result = suggestion?.result;

  return <div className="ai-assist">
    <div className="ai-assist-bar">
      <span><Sparkle weight="duotone" />{role === "admin" ? "AI tóm tắt các tuần và đánh dấu tuần nên xem kỹ." : "Tóm tắt nội dung lần nộp gần nhất của các tuần và đánh dấu tuần cần xem kỹ. Phần sinh viên đang sửa nhưng chưa nộp lại không được tính. AI không duyệt thay bạn."}</span>
      <button type="button" className="secondary-button small ai-trigger" disabled={busy}
        onClick={() => void run(`${roleBase[role]}/${placementId}/weekly-logs/ai-summary`)}>
        {busy ? <><CircleNotch className="spin" />AI đang đọc...</> : <><Lightning />Tóm tắt bằng AI</>}
      </button>
    </div>
    <AiResultFrame suggestion={suggestion} stale={stale} error={error} onDismiss={dismiss}
      staleText="Nhật ký đã có thay đổi (nộp lại hoặc được xử lý) sau lần tóm tắt này. Bấm “Tóm tắt bằng AI” để cập nhật.">
      {result && <>
        <p className="ai-overview">{result.overview}</p>
        {result.keyPoints?.length > 0 && <div className="ai-block"><h4>Ý chính ({result.weekCount} tuần)</h4><ul className="ai-list">{result.keyPoints.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
        <div className="ai-block"><h4>Tuần cần xem kỹ</h4>
          {result.flags?.length > 0
            ? <ul className="ai-flags">{result.flags.map((flag, index) => {
              const [label, tone] = flagCopy[flag.type] || [flag.type, "neutral"];
              return <li key={index}>
                <button type="button" className="ai-week-link" onClick={() => onSelectWeek?.(flag.weekNumber)}>Tuần {flag.weekNumber}</button>
                <Status tone={tone}>{label}</Status>
                <span>{flag.detail}</span>
              </li>;
            })}</ul>
            : <p className="ai-empty">Không có tuần nào cần chú ý đặc biệt.</p>}
        </div>
      </>}
    </AiResultFrame>
  </div>;
}
