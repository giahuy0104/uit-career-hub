import { useEffect, useState } from "react";

import { useAuth } from "../auth/AuthContext.jsx";
import { AiFeedback } from "../shared/AiFeedback.jsx";
import { applicantFactorCopy, describeFactor, modelLabel } from "../shared/ml-copy.js";

/** Fit of every applicant of one job, keyed by application id. Nothing loads until a job is picked. */
export function useApplicantRanking(jobId, enabled) {
  const { authorizedRequest } = useAuth();
  const [state, setState] = useState({ jobId: "", data: null, error: "" });
  useEffect(() => {
    if (!jobId || !enabled) return undefined;
    let ignore = false;
    authorizedRequest(`/companies/me/jobs/${jobId}/applicant-ranking`)
      .then((response) => { if (!ignore) setState({ jobId, data: response.data, error: "" }); })
      .catch(() => { if (!ignore) setState({ jobId, data: null, error: "Chưa xếp được theo mức phù hợp. Danh sách vẫn theo thời gian chờ." }); });
    return () => { ignore = true; };
  }, [authorizedRequest, jobId, enabled]);
  const current = state.jobId === jobId ? state : { data: null, error: "" };
  const byApplication = new Map((enabled && current.data?.items || []).map((item, index) => [item.applicationId, { ...item, rank: index + 1 }]));
  return { data: current.data, error: current.error, byApplication, loading: Boolean(jobId && enabled && state.jobId !== jobId) };
}

export function ApplicantFitNote({ data, error, loading }) {
  return <p className="jobs-note" role="status">{error || (loading || !data ? "Đang tính mức phù hợp..." : data.ranking === "MODEL"
    ? `Xếp bằng học máy (${modelLabel(data.model)}). Đây là gợi ý thứ tự đọc, bạn vẫn là người quyết định.`
    : "Xếp theo điểm kỹ năng và nhóm ngành, vì UIT đang tắt xếp hạng học máy.")}</p>;
}

/** Why the open applicant got this fit. */
export function ApplicantFitDetail({ fit, modelVersion }) {
  return <section className="candidate-fit">
    <h3>Phù hợp {fit.score}% với tin này</h3>
    {fit.needsSkills
      ? <p>Sinh viên chưa khai kỹ năng nên chưa so được.</p>
      : <>
        {[["Đã có", fit.matchedSkills, "have"], ["Còn thiếu", fit.missingSkills, ""]].map(([label, skills, tone]) => skills.length > 0
          && <div className="candidate-skills" key={label}><span>{label}</span><div className="job-tags">{skills.map((skill) => <span className={`job-tag ${tone}`} key={skill}>{skill}</span>)}</div></div>)}
        {fit.factors?.length > 0 && <ul>{fit.factors.map((factor) => <li key={factor.feature}>{describeFactor(applicantFactorCopy, factor)}</li>)}</ul>}
      </>}
    {fit.probability != null && <AiFeedback key={fit.applicationId} feature="APPLICANT_RANKER" subjectId={fit.applicationId} modelVersion={modelVersion} question="Thứ tự này hợp lý?" />}
  </section>;
}
