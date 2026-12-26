import { useEffect, useState } from "react";
import { Plus } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { AiFeedback } from "../shared/AiFeedback.jsx";
import { modelLabel } from "../shared/ml-copy.js";

const basedOnCopy = {
  INTEREST: (n) => `${n} tin bạn đã xem hoặc ứng tuyển gần đây`,
  CATEGORIES: (n) => `${n} tin đang tuyển trong nhóm ngành bạn quan tâm`,
  OPEN_JOBS: (n) => `${n} tin đang tuyển`,
};
const initiallyShown = 3;

function reasons(tip, jobCount) {
  return [
    `${tip.askedBy} trong ${jobCount} tin yêu cầu${tip.examples?.length ? `, ví dụ ${tip.examples.join("; ")}` : ""}.`,
    tip.gainPoints > 0 && `Mức phù hợp tăng trung bình ${tip.gainPoints.toLocaleString("vi-VN")} điểm.`,
    tip.newMatches > 0 && `Thêm ${tip.newMatches} tin đang tuyển phù hợp.`,
  ].filter(Boolean).join(" ");
}

/**
 * Skills worth adding, measured with the job ranker on the jobs the student looks at. Clicking "Thêm" only puts the
 * skill in the form; the student still saves it. Reloads after every save ({@code savedKey}).
 */
export function ProfileTips({ savedKey, skillIds, disabled, onAdd }) {
  const { authorizedRequest } = useAuth();
  const [data, setData] = useState(null);
  const [showAll, setShowAll] = useState(false);
  useEffect(() => {
    let ignore = false;
    authorizedRequest("/students/me/profile-tips")
      .then((response) => { if (!ignore) setData(response.data); })
      .catch(() => { if (!ignore) setData(null); });
    return () => { ignore = true; };
  }, [authorizedRequest, savedKey]);

  if (!data?.available) return null;
  const tips = data.tips.filter((tip) => !skillIds.includes(tip.skillId));
  const visible = showAll ? tips : tips.slice(0, initiallyShown);
  const source = basedOnCopy[data.basedOn]?.(data.jobsConsidered) || "các tin hiện có";
  return <section className="profile-tips">
    <h3>Kỹ năng nên bổ sung</h3>
    {tips.length === 0
      ? <p>Chưa có kỹ năng nào đáng bổ sung từ {source}.</p>
      : <>
        <p>Tính từ {source}{data.method === "MODEL" ? `, bằng mô hình ${modelLabel(data.model)}` : ""}. Chỉ thêm kỹ năng bạn thật sự có.</p>
        <ul>{visible.map((tip) => <li key={tip.skillId}>
          <div><strong>{tip.name}</strong><small>{reasons(tip, data.jobsConsidered)}</small></div>
          <button type="button" className="secondary-button" aria-label={`Thêm ${tip.name}`} disabled={disabled} onClick={() => onAdd(tip.skillId)}><Plus size={18} />Thêm</button>
          <AiFeedback feature="PROFILE_TIPS" subjectId={tip.skillId} modelVersion={data.model?.version} question="Gợi ý này hữu ích?" />
        </li>)}</ul>
        {tips.length > visible.length && <button type="button" className="link-button" onClick={() => setShowAll(true)}>Xem thêm {tips.length - visible.length} gợi ý</button>}
      </>}
  </section>;
}
