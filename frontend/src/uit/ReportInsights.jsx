import { useEffect, useState } from "react";
import { CircleNotch, Warning } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { AiFeedback } from "../shared/AiFeedback.jsx";
import { describeFactor, stalledFactorCopy } from "../shared/ml-copy.js";
import { userInitials } from "../shared/WorkspaceShell.jsx";
import { Tag } from "../student/InternshipParts.jsx";
import { dayFromNow, forecastReasons, needsReminder, percent, stalledTag } from "./report-view.js";

/** Reads `path`, again whenever it changes; the last answer stays on screen meanwhile. */
export function useReport(path) {
  const { authorizedRequest } = useAuth();
  const [state, setState] = useState({ response: null, error: "", loading: true });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    setState((current) => ({ ...current, error: "", loading: true }));
    authorizedRequest(path)
      .then((response) => { if (active) setState({ response, error: "", loading: false }); })
      .catch((requestError) => { if (active) setState({ response: null, error: requestError.message, loading: false }); });
    return () => { active = false; };
  }, [authorizedRequest, path, version]);
  return { ...state, reload: () => setVersion((value) => value + 1) };
}

/** Loading, failure and "this feature is off" for one report; otherwise the content. */
export function ReportState({ report, loadingText, children }) {
  const { response, error, loading, reload } = report;
  if (error) return <div className="portal-error" role="alert"><Warning size={21} /><span>{error}</span><button type="button" className="secondary-button" onClick={reload}>Thử lại</button></div>;
  if (!response) return <div className="jobs-card portal-loading" role="status"><CircleNotch className="spin" size={22} />{loadingText}</div>;
  if (response.data.available === false) return <div className="jobs-card empty-state"><strong>Chưa có dữ liệu</strong><span>{response.data.message}</span></div>;
  return <div className="report-body" aria-busy={loading}>{children(response)}</div>;
}

export function ReportCard({ title, note, action, className = "", children }) {
  return <section className={`jobs-card report-card ${className}`} aria-label={title}>
    <header><div><h2>{title}</h2>{note && <p>{note}</p>}</div>{action}</header>
    {children}
  </section>;
}

const Bar = ({ label, share, longest, tone }) => <span className={`report-bar ${tone}`}>
  <i style={{ width: `calc((100% - 50px) * ${share / longest})` }} /><span><span className="sr-only">{label} </span>{percent(share)}</span>
</span>;
const Skills = ({ names }) => <p className="report-skills">{names.map((name) => <Tag key={name} tag={[name, "ended"]} />)}</p>;

/** Skills job posts ask for more often than students list them (SKILL_GAP). */
export function SkillGap({ options }) {
  const [scope, setScope] = useState({ faculty: "", cohort: "" });
  const params = new URLSearchParams(Object.entries(scope).filter(([, value]) => value));
  const report = useReport(`/uit/reports/skill-gap?${params}`);
  const select = (key, label, all, items) => <select aria-label={label} value={scope[key]} onChange={(event) => setScope({ ...scope, [key]: event.target.value })}><option value="">{all}</option>{items.map((item) => <option key={item} value={item}>{item}</option>)}</select>;
  return <>
    <div className="report-scope">{select("faculty", "Khoa", "Tất cả khoa", options.faculties)}{select("cohort", "Khóa", "Tất cả khóa", options.cohorts)}</div>
    <ReportState report={report} loadingText="Đang so kỹ năng...">{({ data }) => {
      const longest = Math.max(...data.shortages.flatMap((row) => [row.demandShare, row.supplyShare]), .01);
      return <>
        {data.fewStudents && <p className="report-warning">Mới có {data.studentsWithSkills} sinh viên khai kỹ năng nên tỷ lệ còn dao động mạnh, chỉ nên xem để tham khảo.</p>}
        <div className="report-columns skills">
          <ReportCard title="Doanh nghiệp cần nhiều hơn sinh viên đang có" note={`So ${data.jobs} tin tuyển dụng trong ${data.windowDays} ngày với ${data.studentsWithSkills} sinh viên đã khai kỹ năng.`}>
            {data.shortages.length ? <>
              <p className="report-legend" aria-hidden="true"><span className="demand">Tin tuyển dụng cần</span><span className="supply">Sinh viên có</span></p>
              <ul className="report-gap">{data.shortages.map((row) => <li key={row.skillId}><strong>{row.name}</strong><div><Bar label="Tin cần" share={row.demandShare} longest={longest} tone="demand" /><Bar label="Sinh viên có" share={row.supplyShare} longest={longest} tone="supply" /></div></li>)}</ul>
            </> : <p>Chưa thấy kỹ năng nào doanh nghiệp cần nhiều hơn mức sinh viên đang có.</p>}
          </ReportCard>
          {(data.noStudentHas.length > 0 || data.plentiful.length > 0) && <div className="report-body">
            {data.noStudentHas.length > 0 && <ReportCard title="Chưa sinh viên nào khai" note="Doanh nghiệp đang cần những kỹ năng này."><Skills names={data.noStudentHas} /></ReportCard>}
            {data.plentiful.length > 0 && <ReportCard title="Sinh viên đã có nhiều"><Skills names={data.plentiful.map(({ name }) => name)} /></ReportCard>}
          </div>}
        </div>
      </>;
    }}</ReportState>
  </>;
}

/** Expected placements by a date, and the students least likely to make it (PLACEMENT_FORECAST). */
export function PlacementForecast() {
  const [endDate, setEndDate] = useState(() => dayFromNow(84));
  const report = useReport(`/uit/reports/placement-forecast?endDate=${endDate}`);
  const at = (value, students) => `${Math.min(100, value / Math.max(students, 1) * 100)}%`;
  return <>
    <label className="report-date">Dự báo đến ngày<input type="date" value={endDate} min={dayFromNow(0)} onChange={(event) => event.target.value && setEndDate(event.target.value)} /></label>
    <ReportState report={report} loadingText="Đang dự báo...">{({ data }) => {
      const [expected, low, high] = [data.expected, data.low, data.high].map(Math.round);
      return <>
        <ReportCard title="Sinh viên sẽ có chỗ thực tập">
          <p className="report-headline">Khoảng {expected} trong {data.students} sinh viên</p>
          <div className="report-range" role="img" aria-label={`${data.placed} sinh viên đã có chỗ, dự báo khoảng ${expected}, từ ${low} đến ${high} trên ${data.students} sinh viên`}>
            <i className="range" style={{ left: at(low, data.students), width: at(high - low, data.students) }} /><i className="placed" style={{ width: at(data.placed, data.students) }} /><i className="expected" style={{ left: at(expected, data.students) }} />
          </div>
          <p className="report-legend"><span className="demand">Đã có chỗ: {data.placed}</span><span className="expected">Dự báo: {expected}</span><span className="range">Khoảng dự báo: {low} đến {high}</span></p>
          <p className="report-note">Tính cho sinh viên đã nộp hồ sơ trong 120 ngày qua. {data.model?.trainedOn === "simulated" ? "Mô hình học từ dữ liệu mô phỏng, nên chỉ" : "Chỉ"} dùng để lên kế hoạch hỗ trợ, không để đánh giá sinh viên.</p>
        </ReportCard>
        {data.needSupport.length > 0 && <ReportCard title="Nên hỗ trợ trước" note="Những sinh viên có khả năng tìm được chỗ thấp nhất đến ngày đã chọn." className="rows">
          <ul>{data.needSupport.map((student) => <li className="report-student" key={student.studentProfileId}>
            <span className="candidate-mark" aria-hidden="true">{userInitials(student.fullName)}</span>
            <div><strong>{student.fullName}</strong><small>{student.studentCode}</small><p>{forecastReasons(student.factors)}</p></div>
            <span><strong>{percent(student.probability)}</strong><small>khả năng</small></span>
          </li>)}</ul>
        </ReportCard>}
      </>;
    }}</ReportState>
  </>;
}

/** Applications waiting on companies, most likely to stay undecided first (STALLED_APPLICATIONS). */
export function StalledApplications({ report }) {
  return <ReportState report={report} loadingText="Đang xem các hồ sơ chờ doanh nghiệp...">{({ data }) => {
    const items = needsReminder(data.items);
    if (!items.length) return <div className="jobs-card empty-state"><strong>Không có hồ sơ nào cần nhắc</strong><span>{data.waiting ? `${data.waiting} hồ sơ đang chờ doanh nghiệp đều còn trong thời gian bình thường.` : "Hiện không có hồ sơ nào đang chờ doanh nghiệp."}</span></div>;
    return <ReportCard title="Hồ sơ dễ bị doanh nghiệp bỏ quên" className="rows" note={`Khả năng hồ sơ vẫn chưa có quyết định sau ${data.horizonDays} ngày nữa. Nên liên hệ doanh nghiệp theo thứ tự này.`} action={<span>{items.length} trong {data.waiting} hồ sơ đang chờ</span>}>
      <ul>{items.map((item) => <li className="report-stalled" key={item.applicationId}>
        <div><strong>{item.company}</strong><small>{item.jobTitle}</small><small>{item.studentName}, {item.studentCode}</small></div>
        <Tag tag={stalledTag(item)} />
        {item.factors.length > 0 && <p>{item.factors.map((factor) => `${describeFactor(stalledFactorCopy, factor)}.`).join(" ")}</p>}
        <AiFeedback feature="STALLED_APPLICATIONS" subjectId={item.applicationId} modelVersion={data.model?.version} question="Cảnh báo này có đúng không?" labels={["Đúng", "Không đúng"]} />
      </li>)}</ul>
    </ReportCard>;
  }}</ReportState>;
}
