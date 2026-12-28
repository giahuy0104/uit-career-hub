import { ArrowRight } from "@phosphor-icons/react";

import { DashboardState, Empty, Panel, useLiveDashboard } from "../dashboard/LiveDashboards.jsx";
import { companyInitials } from "../shared/company-initials.js";
import { adminPortalConfig } from "./portal-config.js";
import { dashboardHeading, funnelRows, queueRows } from "./uit-dashboard-view.js";
import "./uit-dashboard.css";

const icons = Object.fromEntries(adminPortalConfig.navigation.map(({ key, Icon }) => [key, Icon]));

function Header({ title, text }) {
  return <header className="student-dashboard__header"><div><h1>{title}</h1><p>{text}</p></div></header>;
}

export function UitDashboard({ navigate }) {
  const state = useLiveDashboard("/uit/dashboard");
  const data = state.data;
  if (!data) return <div className="student-dashboard uit-overview"><Header title="Tổng quan vận hành" text="Theo dõi việc UIT cần xử lý và hoạt động tuyển dụng." /><DashboardState {...state} /></div>;

  const { metrics, handledToday, topCompanies } = data;
  const rows = queueRows(data.queues);

  return <div className="student-dashboard uit-overview">
    <Header {...dashboardHeading(rows)} />
    <Panel title="Cần UIT xử lý">
      <ul className="uit-queue">{rows.map(({ key, route, title, detail, total, tag, tone }) => {
        const Icon = icons[route];
        return <li key={key}><button type="button" onClick={() => navigate(route)}>
          <span className={`uit-queue__icon ${tone}`} aria-hidden="true"><Icon size={22} /></span>
          <span className="uit-queue__name"><strong>{title}</strong><small>{detail}</small></span>
          <span className="uit-queue__tag"><b className={tone}>{tag}</b></span>
          <strong className={`uit-queue__total${total ? "" : " none"}`}>{total}</strong>
          <ArrowRight size={18} aria-hidden="true" />
        </button></li>;
      })}</ul>
    </Panel>
    <dl className="student-metrics" aria-label="Chỉ số vận hành">
      <div><dt>Chờ doanh nghiệp phản hồi</dt><dd>{metrics.awaitingCompany}</dd><dd>Đang xem xét hoặc phỏng vấn</dd></div>
      <div><dt>Yêu cầu mới hôm nay</dt><dd>{handledToday.incoming}</dd><dd>Hồ sơ và tin vừa gửi đến</dd></div>
      <div><dt>UIT đã xử lý hôm nay</dt><dd>{handledToday.completed}</dd><dd>Lượt xử lý hồ sơ và tin</dd></div>
      <div><dt>Sinh viên nhận việc</dt><dd>{metrics.hiresThisMonth}</dd><dd>Trong tháng này</dd></div>
    </dl>
    <div className="uit-overview__columns">
      <Panel title="Đơn ứng tuyển theo bước">
        <ul className="uit-funnel">{funnelRows(data.applicationFunnel).map(({ status, label, count, width }) => <li key={status} className={status === "CLOSED" ? "closed" : undefined}>
          <span>{label}<b>{count}</b></span><i aria-hidden="true"><i style={{ width: `${width}%` }} /></i>
        </li>)}</ul>
      </Panel>
      <Panel title="Doanh nghiệp nhiều đơn nhất" action={topCompanies.length > 0 && <button type="button" className="link-button" onClick={() => navigate("admin-companies")}>Xem tất cả</button>}>
        {topCompanies.length ? <ul className="uit-companies">{topCompanies.map((company) => <li key={company.companyId}>
          <span className="student-opportunities__mark" aria-hidden="true">{companyInitials(company.companyName)}</span>
          <div><strong>{company.companyName}</strong><small>{company.recruitingJobs ? `${company.recruitingJobs} tin đang tuyển` : "Không có tin đang tuyển"}</small></div>
          <b>{company.applications} đơn</b>
        </li>)}</ul> : <Empty title="Chưa có dữ liệu" text="Số liệu sẽ có khi doanh nghiệp đăng tin và sinh viên nộp đơn." />}
      </Panel>
    </div>
  </div>;
}
