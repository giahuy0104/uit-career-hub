import { useEffect, useState } from "react";
import { ChartLineUp, CircleNotch, Warning } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { Panel } from "../shared/WorkspaceShell.jsx";
import { modelLabel } from "../shared/ml-copy.js";
import "./placement-forecast.css";

const whole = (value) => Math.round(value);
const percent = (value) => `${Math.round(value * 100)}%`;
const factorCopy = {
  applications: (v) => `${whole(v)} hồ sơ đã nộp`,
  active_applications: (v) => `${whole(v)} hồ sơ còn đang xét`,
  interviews: (v) => `${whole(v)} hồ sơ đã tới phỏng vấn`,
  offers: (v) => `${whole(v)} offer`,
  rejections: (v) => `${whole(v)} hồ sơ không đạt`,
  best_stage: (v) => ["Chưa nộp", "Mới nộp", "Đã chuyển doanh nghiệp", "Đã phỏng vấn", "Đã có offer", "Đã có chỗ"][whole(v)] || "",
  weeks_left: (v) => `Còn ${whole(v)} tuần`,
  skills: (v) => `Khai ${whole(v)} kỹ năng`,
  has_verified_cv: (v) => v ? "Có CV đã xác minh" : "Chưa có CV đã xác minh",
};
const defaultEnd = () => {
  const date = new Date();
  date.setDate(date.getDate() + 84);
  return date.toISOString().slice(0, 10);
};

/** UIT reports: expected placements by an end date, and the students least likely to make it (to support first). */
export function PlacementForecast() {
  const { authorizedRequest } = useAuth();
  const [endDate, setEndDate] = useState(defaultEnd);
  const [state, setState] = useState({ data: null, error: "", loading: true });
  useEffect(() => {
    let ignore = false;
    setState((current) => ({ ...current, loading: true }));
    authorizedRequest(`/uit/reports/placement-forecast?endDate=${endDate}`)
      .then((response) => { if (!ignore) setState({ data: response.data, error: "", loading: false }); })
      .catch((error) => { if (!ignore) setState({ data: null, error: error?.message || "Chưa dự báo được.", loading: false }); });
    return () => { ignore = true; };
  }, [authorizedRequest, endDate]);

  const { data, error, loading } = state;
  const min = new Date().toISOString().slice(0, 10);
  return <Panel title="Dự báo số sinh viên có chỗ thực tập" action={<label className="forecast-date">Đến ngày
    <input type="date" value={endDate} min={min} onChange={(event) => event.target.value && setEndDate(event.target.value)} /></label>}>
    {loading && <p className="forecast-note"><CircleNotch className="spin" />Đang dự báo...</p>}
    {!loading && error && <p className="forecast-note" role="alert"><Warning />{error}</p>}
    {!loading && data && !data.available && <p className="forecast-note"><Warning />{data.message}</p>}
    {!loading && data?.available && <div className="placement-forecast">
      <div className="forecast-headline">
        <ChartLineUp weight="duotone" />
        <div>
          <strong>Khoảng {whole(data.expected)} / {data.students} sinh viên</strong>
          <span>90% khả năng trong khoảng {whole(data.low)}–{whole(data.high)} · đã có chỗ: {data.placed}</span>
        </div>
      </div>
      <p className="forecast-note">Tính cho sinh viên đã nộp hồ sơ trong 120 ngày qua, bằng {modelLabel(data.model)}; kiểm tra trên dữ liệu mô phỏng: khoảng 90% chứa đúng số thật {percent(data.test?.intervalCoverage90 ?? 0)} số lần. Chỉ để lập kế hoạch hỗ trợ, không đánh giá sinh viên.</p>
      {data.needSupport.length > 0 && <>
        <h4>Nên hỗ trợ trước</h4>
        <ul className="forecast-students">{data.needSupport.map((student) => <li key={student.studentProfileId}>
          <span><strong>{student.fullName}</strong><small>{student.studentCode}</small></span>
          <span className="forecast-probability">{percent(student.probability)}</span>
          <small>{student.factors.map((factor) => factorCopy[factor.feature]?.(factor.value)).filter(Boolean).join(" · ")}</small>
        </li>)}</ul>
      </>}
    </div>}
  </Panel>;
}
