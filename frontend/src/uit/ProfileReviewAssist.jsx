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

/** One automatic check, read again whenever `path` changes. */
export function useAutoCheck(path, failText) {
  const { authorizedRequest } = useAuth();
  const [state, setState] = useState({ data: null, error: "" });
  useEffect(() => {
    let ignore = false;
    setState({ data: null, error: "" });
    authorizedRequest(path)
      .then((response) => { if (!ignore) setState({ data: response.data, error: "" }); })
      .catch(() => { if (!ignore) setState({ data: null, error: failText }); });
    return () => { ignore = true; };
  }, [authorizedRequest, path, failText]);
  return state;
}

/** Profile gaps and how the CV compares with what the student declared. */
export const useProfileReview = (applicationId) => useAutoCheck(`/uit/applications/${applicationId}/profile-review`, "Chưa kiểm tra tự động được hồ sơ này.");

/** The file is read on the server and never sent to an AI provider; UIT still decides. */
export function CheckSection({ data, error, loadingText, okText, privacy, feature, subjectId, question, children }) {
  const problem = error || (data && !data.available ? data.message : "");
  return <section className="review-assist" aria-label="Kiểm tra tự động">
    <h3>Kiểm tra tự động</h3>
    {problem && <p className="review-assist__note" role="status"><Warning size={20} />{problem}</p>}
    {!data && !error && <p className="review-assist__note" role="status"><CircleNotch className="spin" size={20} />{loadingText}</p>}
    {data?.available && <>
      <ReviewChecks checks={data.checks} okText={okText} />
      {children}
      <p className="review-assist__privacy">{privacy} được đọc ngay trên máy chủ, không gửi cho dịch vụ AI. Kết quả chỉ để tham khảo.</p>
      <AiFeedback feature={feature} subjectId={subjectId} question={question} />
    </>}
  </section>;
}

export function ProfileReviewAssist({ applicationId, data, error }) {
  return <CheckSection data={data} error={error} loadingText="Đang đối chiếu hồ sơ với CV..." okText="Hồ sơ và CV khớp nhau." privacy="CV"
    feature="PROFILE_REVIEW" subjectId={applicationId} question="Kiểm tra này có giúp ích?">
    {data?.cv?.read && <p>{data.cv.declaredFound.length ? `Kỹ năng đã khai có trong CV: ${data.cv.declaredFound.join(", ")}.` : "CV không nhắc đến kỹ năng nào sinh viên đã khai."}</p>}
  </CheckSection>;
}
