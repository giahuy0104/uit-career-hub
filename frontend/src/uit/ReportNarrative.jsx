import { CircleNotch } from "@phosphor-icons/react";

import { useAiRequest } from "../internships/AiAssistant.jsx";
import { AiFeedback } from "../shared/AiFeedback.jsx";
import { DialogError } from "../student/Dialog.jsx";
import { ReportCard } from "./ReportInsights.jsx";

const parts = [["findings", "Nhận xét chính"], ["concerns", "Điểm đáng lo"], ["actions", "Việc nên làm tiếp"]];

/** AI comments on the totals for the filters in use (REPORT_NARRATIVE). Only totals leave the server. */
export function ReportNarrative({ filters }) {
  const { busy, suggestion, stale, error, run } = useAiRequest(JSON.stringify(filters));
  const result = suggestion?.available ? suggestion.result : null;
  return <ReportCard title="Nhận xét bằng AI" className="report-narrative" note="Theo bộ lọc đang chọn. AI chỉ nhận số liệu tổng hợp, không có tên sinh viên."
    action={<button type="button" className="secondary-button" disabled={busy} onClick={() => void run("/uit/reports/narrative", filters)}>{busy && <CircleNotch className="spin" size={18} />}{busy ? "AI đang viết..." : result ? "Viết lại" : "Viết nhận xét"}</button>}>
    <DialogError>{error}</DialogError>
    {suggestion && !suggestion.available && !stale && <p role="status">{suggestion.message}</p>}
    {stale && result && <p className="report-warning" role="status">Bộ lọc đã đổi, nhận xét này viết cho số liệu cũ. Bấm "Viết lại" để cập nhật.</p>}
    {result && <div aria-live="polite">
      <p><strong>{result.headline}</strong></p>
      {parts.map(([key, title]) => result[key].length > 0 && <div key={key}><h3>{title}</h3><ul>{result[key].map((item, index) => <li key={index}>{item}</li>)}</ul></div>)}
      <p className="report-note">AI viết từ số liệu tổng hợp, hãy đối chiếu trước khi dùng.</p>
      {!stale && <AiFeedback feature={suggestion.feature} subjectId={suggestion.suggestionId} question="Nhận xét này có hữu ích không?" labels={["Có", "Không"]} />}
    </div>}
  </ReportCard>;
}
