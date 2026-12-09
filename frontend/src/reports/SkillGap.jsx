import { useEffect, useState } from "react";
import { ChartBar, CircleNotch, Info, Warning } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { Panel } from "../shared/WorkspaceShell.jsx";

const percent = (value) => `${Math.round(value * 100)}%`;

/**
 * UIT: skills recent job posts ask for more often than students list them (SKILL_GAP), for the faculty and cohort
 * chosen in the report filters. Statistics only, computed on the server.
 */
export function SkillGap({ faculty, cohort }) {
  const { authorizedRequest } = useAuth();
  const [state, setState] = useState({ loading: true, data: null, error: "" });

  useEffect(() => {
    let ignore = false;
    setState((current) => ({ ...current, loading: true, error: "" }));
    const params = new URLSearchParams();
    if (faculty) params.set("faculty", faculty);
    if (cohort) params.set("cohort", cohort);
    authorizedRequest(`/uit/reports/skill-gap?${params}`)
      .then((response) => { if (!ignore) setState({ loading: false, data: response.data, error: "" }); })
      .catch((error) => { if (!ignore) setState({ loading: false, data: null, error: error?.message || "Không tải được phân tích kỹ năng." }); });
    return () => { ignore = true; };
  }, [authorizedRequest, faculty, cohort]);

  const { loading, data, error } = state;
  const scope = [faculty && `khoa ${faculty}`, cohort && `khoá ${cohort}`].filter(Boolean).join(", ") || "toàn trường";
  return <Panel title="Khoảng trống kỹ năng" className="skill-gap-panel">
    {loading && <p className="skill-gap-note"><CircleNotch className="spin" />Đang tính...</p>}
    {error && <p className="form-error" role="alert"><Warning />{error}</p>}
    {data && !data.available && <p className="skill-gap-note"><Info />{data.message}</p>}
    {data?.available && <>
      <p className="skill-gap-note"><ChartBar />So {data.jobs} tin tuyển dụng trong {data.windowDays} ngày gần đây với {data.studentsWithSkills} sinh viên ({scope}) đã khai báo kỹ năng.</p>
      {data.fewStudents && <p className="skill-gap-note warn"><Warning />Mới có {data.studentsWithSkills} sinh viên khai báo kỹ năng nên tỉ lệ còn dao động mạnh, chỉ nên xem để tham khảo.</p>}
      {data.shortages.length === 0 ? <p className="skill-gap-note">Chưa thấy kỹ năng nào doanh nghiệp cần nhiều hơn mức sinh viên đang có.</p> : <>
        <h4>Doanh nghiệp cần nhiều hơn sinh viên đang có</h4>
        <ul className="skill-gap-list">
          {data.shortages.map((row) => <li key={row.skillId}>
            <strong>{row.name}</strong>
            <span className="skill-gap-bars" aria-label={`${percent(row.demandShare)} tin cần, ${percent(row.supplyShare)} sinh viên có`}>
              <i className="demand" style={{ width: percent(row.demandShare) }} />
              <i className="supply" style={{ width: percent(row.supplyShare) }} />
            </span>
            <small>{percent(row.demandShare)} tin cần · {percent(row.supplyShare)} sinh viên có</small>
          </li>)}
        </ul>
        <p className="skill-gap-legend"><i className="demand" />Tỉ lệ tin cần <i className="supply" />Tỉ lệ sinh viên có</p>
      </>}
      {data.noStudentHas.length > 0 && <p className="skill-gap-note warn"><Warning />Chưa sinh viên nào khai báo: {data.noStudentHas.join(", ")}.</p>}
      {data.plentiful.length > 0 && <p className="skill-gap-note">Sinh viên đã có nhiều: {data.plentiful.map((row) => row.name).join(", ")}.</p>}
    </>}
  </Panel>;
}
