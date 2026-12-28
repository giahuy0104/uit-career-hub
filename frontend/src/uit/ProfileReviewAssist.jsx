import { useEffect, useState } from "react";
import { CheckCircle, CircleNotch, Warning } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { AiFeedback } from "../shared/AiFeedback.jsx";

const severityCopy = { HIGH: ["Nghiêm trọng", "bad"], MEDIUM: ["Nên xem", "action"], LOW: ["Lưu ý", "ended"] };

/** Findings of the automatic rules, most serious first. */
export function ReviewChecks({ checks, okText }) {
  if (!checks.length) return <p className="review-assist__note good" role="status"><CheckCircle size={20} />{okText}</p>;
  return <ul className="review-assist__checks">{checks.map((check) => {
    const [label, tone] = severityCopy[check.severity] || [check.severity, "ended"];
    return <li key={check.code}><span><span className={`application-tag ${tone}`}>{label}</span></span><p>{check.message}</p></li>;
  })}</ul>;
}

/** Profile gaps and how the CV compares with what the student declared. Read again for every application. */
export function useProfileReview(applicationId) {
  const { authorizedRequest } = useAuth();
  const [state, setState] = useState({ data: null, error: "" });
  useEffect(() => {
    let ignore = false;
    setState({ data: null, error: "" });
    authorizedRequest(`/uit/applications/${applicationId}/profile-review`)
      .then((response) => { if (!ignore) setState({ data: response.data, error: "" }); })
      .catch(() => { if (!ignore) setState({ data: null, error: "Chưa kiểm tra tự động được hồ sơ này." }); });
    return () => { ignore = true; };
  }, [authorizedRequest, applicationId]);
  return state;
}

/** The CV is read on the server and never sent to an AI provider; UIT still decides. */
export function ProfileReviewAssist({ applicationId, data, error }) {
  const problem = error || (data && !data.available ? data.message : "");
  return <section className="review-assist" aria-label="Kiểm tra tự động">
    <h3>Kiểm tra tự động</h3>
    {problem && <p className="review-assist__note" role="status"><Warning size={20} />{problem}</p>}
    {!data && !error && <p className="review-assist__note" role="status"><CircleNotch className="spin" size={20} />Đang đối chiếu hồ sơ với CV...</p>}
    {data?.available && <>
      <ReviewChecks checks={data.checks} okText="Hồ sơ và CV khớp nhau." />
      {data.cv?.read && <p>{data.cv.declaredFound.length ? `Kỹ năng đã khai có trong CV: ${data.cv.declaredFound.join(", ")}.` : "CV không nhắc đến kỹ năng nào sinh viên đã khai."}</p>}
      <p className="review-assist__privacy">CV được đọc ngay trên máy chủ, không gửi cho dịch vụ AI. Kết quả chỉ để tham khảo.</p>
      <AiFeedback feature="PROFILE_REVIEW" subjectId={applicationId} question="Kiểm tra này có giúp ích?" />
    </>}
  </section>;
}
