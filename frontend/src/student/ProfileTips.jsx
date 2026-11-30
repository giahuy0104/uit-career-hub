import { useEffect, useState } from "react";
import { Lightbulb, Plus } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { AiFeedback } from "../shared/AiFeedback.jsx";
import { modelLabel } from "../shared/ml-copy.js";

const basedOnCopy = {
  INTEREST: (n) => `${n} tin bạn đã xem hoặc ứng tuyển gần đây`,
  CATEGORIES: (n) => `${n} tin đang tuyển trong nhóm ngành bạn quan tâm`,
  OPEN_JOBS: (n) => `${n} tin đang tuyển`,
};

/**
 * Skills worth adding, measured with the job ranker on the jobs the student looks at. Clicking "Thêm" only puts the
 * skill in the form; the student still saves it. Reloads after every save ({@code savedKey}).
 */
export function ProfileTips({ savedKey, skillIds, onAdd }) {
  const { authorizedRequest } = useAuth();
  const [data, setData] = useState(null);
  useEffect(() => {
    let ignore = false;
    authorizedRequest("/students/me/profile-tips")
      .then((response) => { if (!ignore) setData(response.data); })
      .catch(() => { if (!ignore) setData(null); });
    return () => { ignore = true; };
  }, [authorizedRequest, savedKey]);

  if (!data?.available) return null;
  const tips = data.tips.filter((tip) => !skillIds.includes(tip.skillId));
  return <div className="profile-tips" aria-label="Gợi ý hoàn thiện hồ sơ">
    <h4><Lightbulb weight="duotone" />Gợi ý hoàn thiện hồ sơ</h4>
    {tips.length === 0
      ? <p className="profile-tips-note">Chưa có kỹ năng nào đáng bổ sung từ {basedOnCopy[data.basedOn]?.(data.jobsConsidered) || "các tin hiện có"}.</p>
      : <>
        <p className="profile-tips-note">
          Tính từ {basedOnCopy[data.basedOn]?.(data.jobsConsidered)}
          {data.method === "MODEL" ? `, bằng mô hình xếp hạng (${modelLabel(data.model)})` : ""}. Chỉ thêm kỹ năng bạn thật sự có.
        </p>
        <ul>{tips.map((tip) => <li key={tip.skillId}>
          <div>
            <strong>{tip.name}</strong>
            <small>
              {tip.gainPoints > 0 && <>Mức phù hợp tăng trung bình +{tip.gainPoints} điểm · </>}
              {tip.askedBy} trong {data.jobsConsidered} tin này yêu cầu{tip.newMatches > 0 && <> · thêm {tip.newMatches} tin đang tuyển phù hợp</>}
            </small>
            {tip.examples?.length > 0 && <small className="examples">Ví dụ: {tip.examples.join("; ")}</small>}
          </div>
          <button type="button" className="secondary-button small" onClick={() => onAdd(tip.skillId)}><Plus />Thêm</button>
          <AiFeedback feature="PROFILE_TIPS" subjectId={tip.skillId} modelVersion={data.model?.version} question="Gợi ý này hữu ích?" />
        </li>)}</ul>
      </>}
  </div>;
}
