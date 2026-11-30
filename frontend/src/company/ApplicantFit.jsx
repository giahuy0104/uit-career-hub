import { useEffect, useState } from "react";
import { Sparkle } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { AiFeedback } from "../shared/AiFeedback.jsx";
import { applicantFactorCopy, describeFactor, modelLabel } from "../shared/ml-copy.js";
import "./applicant-fit.css";

/** Fit of every applicant of one job, keyed by application id. Nothing loads until a job is picked. */
export function useApplicantRanking(jobId, enabled, reload = 0) {
  const { authorizedRequest } = useAuth();
  const [state, setState] = useState({ jobId: "", data: null, error: "" });
  useEffect(() => {
    if (!jobId || !enabled) return undefined;
    let ignore = false;
    authorizedRequest(`/companies/me/jobs/${jobId}/applicant-ranking`)
      .then((response) => { if (!ignore) setState({ jobId, data: response.data, error: "" }); })
      .catch(() => { if (!ignore) setState({ jobId, data: null, error: "Chưa xếp được theo mức phù hợp. Danh sách vẫn theo thời gian cập nhật." }); });
    return () => { ignore = true; };
  }, [authorizedRequest, jobId, enabled, reload]);
  const current = state.jobId === jobId ? state : { data: null, error: "" };
  const byApplication = new Map((current.data?.items || []).map((item, index) => [item.applicationId, { ...item, rank: index + 1 }]));
  return { data: current.data, error: current.error, byApplication, loading: Boolean(jobId && enabled && state.jobId !== jobId) };
}

/** Toolbar switch: ranking needs one job, because fit is measured against that post. */
export function ApplicantFitToggle({ jobId, on, onChange }) {
  return <label className={`applicant-fit-toggle ${jobId ? "" : "disabled"}`} title={jobId ? undefined : "Chọn một vị trí để xếp theo mức phù hợp"}>
    <input type="checkbox" checked={on && Boolean(jobId)} disabled={!jobId} onChange={(event) => onChange(event.target.checked)} />
    <Sparkle weight="duotone" />Xếp theo mức phù hợp
  </label>;
}

export function ApplicantFitNote({ data, error, loading }) {
  if (error) return <p className="applicant-fit-note" role="status">{error}</p>;
  if (loading || !data) return <p className="applicant-fit-note" role="status">Đang tính mức phù hợp...</p>;
  return <p className="applicant-fit-note" role="status">
    {data.ranking === "MODEL"
      ? `Xếp bằng học máy (${modelLabel(data.model)}), so kỹ năng, nhóm ngành và loại cơ hội sinh viên khai với tin.`
      : "Xếp theo công thức điểm kỹ năng và nhóm ngành (nhà trường đang tắt xếp hạng học máy)."}
    {" "}Đây là gợi ý để đọc hồ sơ theo thứ tự; doanh nghiệp vẫn tự quyết định.
  </p>;
}

/** Badge and reasons on one applicant card. */
export function ApplicantFitBadge({ fit, modelVersion }) {
  if (!fit) return null;
  return <div className="applicant-fit">
    <div className="applicant-fit-head"><span className="applicant-fit-rank">#{fit.rank}</span><strong>Phù hợp {fit.score}%</strong></div>
    {fit.needsSkills
      ? <small>Sinh viên chưa khai kỹ năng nên chưa so được.</small>
      : <>
        {fit.matchedSkills.length > 0 && <small>Có: {fit.matchedSkills.slice(0, 4).join(", ")}</small>}
        {fit.missingSkills.length > 0 && <small className="missing">Thiếu: {fit.missingSkills.slice(0, 3).join(", ")}</small>}
        {fit.factors?.length > 0 && <ul>{fit.factors.map((factor) => <li key={factor.feature}>{describeFactor(applicantFactorCopy, factor)}</li>)}</ul>}
      </>}
    {fit.probability != null && <AiFeedback feature="APPLICANT_RANKER" subjectId={fit.applicationId} modelVersion={modelVersion} question="Thứ tự này hợp lý?" />}
  </div>;
}
