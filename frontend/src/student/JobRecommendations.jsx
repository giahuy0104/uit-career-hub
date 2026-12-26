import { Check, CircleNotch, Sparkle, Warning } from "@phosphor-icons/react";

import { AiResultFrame, useAiRequest } from "../internships/AiAssistant.jsx";
import { AiFeedback } from "../shared/AiFeedback.jsx";
import { describeFactor, jobFactorCopy, modelLabel } from "../shared/ml-copy.js";

const criterionLabels = {
  REQUIRED_SKILLS: "Kỹ năng bắt buộc",
  OPTIONAL_SKILLS: "Kỹ năng thêm",
  CATEGORY: "Nhóm ngành",
  OPPORTUNITY_TYPE: "Loại cơ hội",
};

const points = (value) => value.toLocaleString("vi-VN", { maximumFractionDigits: 1 });

/** AI3: ranking computed by the system; the AI only adds an explanation when asked. */
export function JobRecommendations({ data, error, onRetry, selectedId, onSelect, onEditSkills }) {
  const items = data?.items || [];
  const { busy, suggestion, stale, error: aiError, run, dismiss } = useAiRequest(items.map((item) => item.job.id).join());
  const explained = suggestion?.result?.items || [];
  const titleOf = (jobId) => items.find((item) => item.job.id === jobId)?.job.title;
  const open = (jobId) => onSelect(jobId, items.findIndex((item) => item.job.id === jobId));

  return <section className="jobs-card" aria-label="Việc phù hợp với bạn">
    <header>
      <div><h2>Phù hợp với bạn</h2><p>{data?.ranking === "MODEL" ? "Mô hình học máy chấm theo hồ sơ của bạn." : "Xếp theo kỹ năng và mong muốn bạn đã chọn."}</p></div>
      <button type="button" className="secondary-button" onClick={onEditSkills}>{data?.needsSkills ? "Chọn kỹ năng" : "Sửa kỹ năng"}</button>
    </header>
    {error
      ? <div className="portal-error" role="alert"><Warning />{error}<button type="button" className="secondary-button" onClick={onRetry}>Thử lại</button></div>
      : !data
        ? <div className="portal-loading" role="status"><CircleNotch className="spin" />Đang tìm việc phù hợp...</div>
        : items.length === 0
          ? <div className="empty-state">{data.needsSkills
            ? <><strong>Bạn chưa chọn kỹ năng</strong><span>Chọn kỹ năng trong hồ sơ để nhận gợi ý việc làm.</span></>
            : <><strong>Chưa có tin phù hợp</strong><span>Các tin đang tuyển chưa trùng kỹ năng nào của bạn, hoặc bạn đã ứng tuyển rồi.</span></>}</div>
          : <>
            <ol>{items.map(({ job, score, matchedSkills, missingSkills, optionalSkills }) => <li key={job.id}>
              <button type="button" aria-pressed={selectedId === job.id} className={`job-row ${selectedId === job.id ? "selected" : ""}`} onClick={() => open(job.id)}>
                <span className="job-row__score"><strong>{score}</strong><small>/100</small></span>
                <span className="job-row__main">
                  <strong>{job.title}</strong><small>{job.company.name}</small>
                  <span className="job-tags">
                    {matchedSkills.map((name) => <span key={name} className="job-tag have">Có {name}</span>)}
                    {missingSkills.map((name) => <span key={name} className="job-tag miss">Thiếu {name}</span>)}
                    {optionalSkills.map((name) => <span key={name} className="job-tag">Nên có {name}</span>)}
                  </span>
                </span>
              </button>
            </li>)}</ol>
            <div className="ai-assist jobs-ai">
              <div className="ai-assist-bar">
                <span>AI có thể giải thích vì sao {Math.min(5, items.length)} tin đầu hợp và bạn nên chuẩn bị gì.</span>
                <button type="button" className="secondary-button ai-trigger" disabled={busy} onClick={() => void run("/students/me/job-recommendations/ai-explanation")}>
                  {busy ? <><CircleNotch className="spin" />AI đang đọc...</> : <><Sparkle size={18} />Nhờ AI giải thích</>}
                </button>
              </div>
              <AiResultFrame suggestion={suggestion} stale={stale} error={aiError} onDismiss={dismiss}
                staleText="Danh sách gợi ý đã đổi sau lần giải thích này. Bấm “Nhờ AI giải thích” để cập nhật.">
                <ul className="jobs-ai__list">{explained.filter((item) => titleOf(item.jobId)).map((item) => <li key={item.jobId}>
                  <button type="button" className="link-button" onClick={() => open(item.jobId)}>{titleOf(item.jobId)}</button>
                  <p>{item.why}</p>
                  {item.prepare && <p><strong>Nên chuẩn bị:</strong> {item.prepare}</p>}
                </li>)}</ul>
              </AiResultFrame>
            </div>
          </>}
  </section>;
}

/** Shown in the job detail when the open job is one of the recommendations. */
export function JobMatchReason({ item, model }) {
  const { job, score, ruleScore, factors, criteria } = item;
  return <section className="job-why">
    <h3>Vì sao hợp với bạn: {score}/100</h3>
    {model && factors.length > 0 && <ul>{factors.map((factor) => <li key={factor.feature}><Check size={16} weight="bold" />{describeFactor(jobFactorCopy, factor)}</li>)}</ul>}
    <details><summary>Cách tính điểm</summary>
      {model && <p>Mô hình {modelLabel(model)} dự đoán mức phù hợp {score}/100. Công thức cũ cho {ruleScore}/100, gồm:</p>}
      <ul>{criteria.map((criterion) => <li key={criterion.key}>{criterionLabels[criterion.key] || criterion.key}<span>{points(criterion.earned)} / {criterion.weight}</span></li>)}</ul>
    </details>
    {model && <AiFeedback key={job.id} feature="JOB_RANKER" subjectId={job.id} modelVersion={model.version} question="Gợi ý này hợp với bạn?" />}
  </section>;
}
