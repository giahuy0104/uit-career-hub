import { useEffect, useState } from "react";

import { useAuth } from "../auth/AuthContext.jsx";

/** Ids of the skills in the student's profile, or null when none are known. Only colours tags, so a failure is silent. */
export function useMySkillIds() {
  const { authorizedRequest } = useAuth();
  const [ids, setIds] = useState(null);
  useEffect(() => {
    let active = true;
    authorizedRequest("/students/me/job-preferences")
      .then(({ data }) => { if (active && data.skills.length) setIds(new Set(data.skills.map((skill) => skill.id))); })
      .catch(() => {});
    return () => { active = false; };
  }, [authorizedRequest]);
  return ids;
}

export function SkillTags({ skills, mySkillIds }) {
  if (!skills.length) return <p>Doanh nghiệp chưa gắn kỹ năng.</p>;
  const tone = (id) => !mySkillIds ? "" : mySkillIds.has(id) ? "have" : "miss";
  return <>
    <div className="job-tags">{skills.map((skill) => <span key={skill.id} className={`job-tag ${tone(skill.id)}`}>{skill.name}</span>)}</div>
    {mySkillIds && <p className="job-tags__hint">Xanh là kỹ năng bạn đã có, cam là kỹ năng còn thiếu.</p>}
  </>;
}

