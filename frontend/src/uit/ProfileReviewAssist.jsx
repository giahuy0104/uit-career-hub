import { useEffect, useState } from "react";
import { CheckCircle, CircleNotch, FileMagnifyingGlass, Warning } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { AiFeedback } from "../shared/AiFeedback.jsx";
import "./job-review-assist.css";

const severityCopy = { HIGH: ["Nghiêm trọng", "high"], MEDIUM: ["Nên xem", "medium"], LOW: ["Lưu ý", "low"] };

/**
 * UIT application review: profile gaps and how the CV compares with what the student declared. The CV is read on
 * the server and never sent to an AI provider; UIT still decides to forward, ask for more, or reject.
 */
export function ProfileReviewAssist({ applicationId }) {
  const { authorizedRequest } = useAuth();
  const [state, setState] = useState({ data: null, error: "" });

  useEffect(() => {
    let ignore = false;
    authorizedRequest(`/uit/applications/${applicationId}/profile-review`)
      .then((response) => { if (!ignore) setState({ data: response.data, error: "" }); })
      .catch(() => { if (!ignore) setState({ data: null, error: "Chưa kiểm tra tự động được hồ sơ này." }); });
    return () => { ignore = true; };
  }, [authorizedRequest, applicationId]);

  const { data, error } = state;
  return <section className="job-review-assist" aria-label="Kiểm tra hồ sơ và CV">
    <header><h3><FileMagnifyingGlass /> Kiểm tra hồ sơ và CV</h3></header>
    {error && <p className="job-review-note" role="status"><Warning />{error}</p>}
    {!data && !error && <p className="job-review-note" role="status"><CircleNotch className="spin" />Đang đối chiếu hồ sơ với CV...</p>}
    {data && !data.available && <p className="job-review-note" role="status"><Warning />{data.message}</p>}
    {data?.available && <>
      {data.checks.length === 0
        ? <p className="job-review-ok" role="status"><CheckCircle weight="fill" />Hồ sơ và CV khớp nhau theo các quy tắc kiểm tra.</p>
        : <ul className="job-review-checks">{data.checks.map((check) => {
          const [label, tone] = severityCopy[check.severity] || [check.severity, "low"];
          return <li key={check.code} className={tone}><span>{label}</span>{check.message}</li>;
        })}</ul>}
      {data.cv?.read && <p className="profile-review-cv">
        Đọc được CV ({data.cv.words} từ). Kỹ năng khai có trong CV: {data.cv.declaredFound.length ? data.cv.declaredFound.join(", ") : "không có"}.
      </p>}
      <p className="profile-review-privacy">CV được đọc ngay trên máy chủ để đối chiếu, không gửi cho dịch vụ AI và không lưu lại nội dung.</p>
      <AiFeedback feature="PROFILE_REVIEW" subjectId={applicationId} question="Kiểm tra này có giúp ích?" />
    </>}
  </section>;
}
