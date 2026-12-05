import { useEffect, useState } from "react";
import { HourglassMedium, Info } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { AiFeedback } from "../shared/AiFeedback.jsx";
import { describeFactor, modelLabel, stalledFactorCopy } from "../shared/ml-copy.js";
import { Panel, Status } from "../shared/WorkspaceShell.jsx";

const levelCopy = { HIGH: ["Dễ bị bỏ quên", "urgent"], MEDIUM: ["Cần nhắc", "warning"], LOW: ["Bình thường", "neutral"] };

/** UIT: applications waiting on companies, most likely to stay undecided for 14 more days first (STALLED_APPLICATIONS). */
export function StalledApplications() {
  const { authorizedRequest } = useAuth();
  const [result, setResult] = useState(null);
  useEffect(() => {
    authorizedRequest("/uit/applications/stalled").then((response) => setResult(response.data)).catch(() => setResult(null));
  }, [authorizedRequest]);
  if (!result?.available) return null;
  const shown = result.items.filter((item) => item.level !== "LOW");
  return <Panel title="Hồ sơ dễ bị doanh nghiệp bỏ quên" className="stalled-panel"
    action={<Status tone="info">{result.waiting} hồ sơ đang chờ doanh nghiệp</Status>}>
    <p className="stalled-hint"><Info />Khả năng hồ sơ vẫn chưa được quyết định sau {result.horizonDays} ngày nữa. {modelLabel(result.model)}.</p>
    {!shown.length ? <p className="stalled-hint">Không có hồ sơ nào cần nhắc doanh nghiệp lúc này.</p>
      : <ul className="stalled-list">{shown.map((item) => {
        const [label, tone] = levelCopy[item.level];
        return <li key={item.applicationId}>
          <div className="stalled-head">
            <strong>{item.company}</strong><span>{item.jobTitle} · {item.studentName} ({item.studentCode})</span>
            <Status tone={tone}>{label} {Math.round(item.probability * 100)}%</Status>
          </div>
          {item.factors.length > 0 && <small>{item.factors.map((factor) => describeFactor(stalledFactorCopy, factor)).join(" · ")}</small>}
          <AiFeedback feature="STALLED_APPLICATIONS" subjectId={item.applicationId} modelVersion={result.model?.version} question="Cảnh báo này có đúng không?" />
        </li>;
      })}</ul>}
  </Panel>;
}
