import { CopySimple, Info } from "@phosphor-icons/react";

import { Status } from "../shared/WorkspaceShell.jsx";

/** UIT: weekly logs of this placement worded nearly the same as another student's log or an earlier week (LOG_SIMILARITY). */
export function LogSimilarityCard({ result, placementId }) {
  if (!result?.available) return null;
  const pairs = result.pairs.filter((pair) => pair.first.placementId === placementId || pair.second.placementId === placementId);
  if (!pairs.length) return null;
  return <section className="risk-card medium log-similarity-card" aria-label="Nhật ký giống nhau">
    <header>
      <span className="risk-card-icon"><CopySimple weight="duotone" /></span>
      <div><h3>Nhật ký có nội dung gần giống</h3><small>So khớp cụm 3 từ, ngưỡng {Math.round(result.threshold * 100)}%</small></div>
      <Status tone="warning">{pairs.length} cặp</Status>
    </header>
    <ul className="log-similarity-list">{pairs.map((pair) => {
      const [own, other] = pair.first.placementId === placementId ? [pair.first, pair.second] : [pair.second, pair.first];
      return <li key={`${own.logId}-${other.logId}`}>
        <strong>{Math.round(pair.similarity * 100)}%</strong>
        <span>Tuần {own.week} giống {pair.kind === "SAME_STUDENT" ? `tuần ${other.week} của chính sinh viên này` : `tuần ${other.week} của ${other.studentName} (${other.studentCode}, ${other.company})`}</span>
      </li>;
    })}</ul>
    <p className="risk-note"><Info />Chỉ là dấu hiệu để đọc lại hai nhật ký, không phải kết luận sao chép.</p>
  </section>;
}
