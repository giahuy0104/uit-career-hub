import { useRef, useState } from "react";
import { Check, CircleNotch, Warning } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { AiPlanReview } from "../internships/AiAssistant.jsx";
import { Facts, Field, focusField, History, SaveError, Tag } from "./InternshipParts.jsx";
import { missingFields, planFields, planStatus, planSteps, planTags } from "./internship-view.js";
import { formatDate } from "./labels.js";

const historyLabels = {
  SUBMIT: "Bạn đã nộp kế hoạch",
  COMPANY_CONFIRM: "Doanh nghiệp đã xác nhận",
  COMPANY_REQUEST_REVISION: "Doanh nghiệp yêu cầu chỉnh sửa",
  UIT_APPROVE: "UIT đã phê duyệt",
  UIT_REQUEST_REVISION: "UIT yêu cầu chỉnh sửa",
  CANCEL: "Kế hoạch đã hủy",
};
const revisionTitles = {
  COMPANY_REVISION_REQUIRED: "Doanh nghiệp cần bạn sửa kế hoạch",
  UIT_REVISION_REQUIRED: "UIT cần bạn sửa kế hoạch",
};
const fields = [
  { name: "title", label: "Tên kế hoạch", maxLength: 200 },
  { name: "department", label: "Bộ phận thực tập", maxLength: 200, placeholder: "Ví dụ: Phòng Phát triển phần mềm" },
  { name: "companySupervisorName", label: "Người hướng dẫn tại doanh nghiệp", maxLength: 200, placeholder: "Họ và tên" },
  { name: "companySupervisorEmail", label: "Email người hướng dẫn", type: "email", maxLength: 320 },
  { name: "startDate", label: "Ngày bắt đầu", type: "date" },
  { name: "endDate", label: "Ngày kết thúc", type: "date" },
  { name: "objectives", label: "Mục tiêu thực tập", hint: "Kiến thức, kỹ năng và kết quả bạn muốn đạt.", maxLength: 4000, rows: 3 },
  { name: "expectedTasks", label: "Công việc dự kiến", hint: "Việc chính theo từng giai đoạn.", maxLength: 6000, rows: 3 },
  { name: "expectedSkills", label: "Kỹ năng muốn phát triển", hint: "Kỹ năng chuyên môn và kỹ năng làm việc.", maxLength: 4000, rows: 2 },
];

function toForm({ plan, placement }) {
  const form = Object.fromEntries(planFields.map((name) => [name, plan?.[name] || ""]));
  return plan ? form : { ...form, startDate: placement.expectedStartDate || "" };
}

function Steps({ plan }) {
  return <ol className="application-steps" aria-label="Các bước duyệt kế hoạch">{planSteps(plan).map(({ label, state, at, note }, index) => <li key={label} className={state} aria-current={state === "current" || state === "action" ? "step" : undefined}>
    <span aria-hidden="true">{state === "done" ? <Check size={14} weight="bold" /> : index + 1}</span>
    <div><strong>{label}</strong>{(at || note) && <small>{at ? formatDate(at) : note}</small>}</div>
  </li>)}</ol>;
}

export function InternshipPlan({ item, onItem, onReload }) {
  const { authorizedRequest } = useAuth();
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState(null);
  const [missing, setMissing] = useState([]);
  const root = useRef(null);
  const { plan, placement } = item;
  const status = planStatus(plan);
  const form = draft || toForm(item);
  const editable = item.availableActions.includes("SAVE");
  const endpoint = `/student/internships/${placement.id}/plan`;

  const change = (name, value) => {
    setDraft({ ...form, [name]: value });
    setMissing((current) => current.filter((field) => field !== name));
  };
  const save = async (text) => {
    const { data } = await authorizedRequest(endpoint, { method: "PUT", body: JSON.stringify({ ...form, expectedVersion: plan?.version || null }) });
    setDraft(null);
    onItem(data, text);
    return data.plan;
  };
  const run = async (name, action) => {
    setBusy(name);
    setError(null);
    try {
      await action();
    } catch (requestError) {
      setError(requestError);
    } finally {
      setBusy("");
    }
  };
  const submit = () => {
    const empty = missingFields(form, planFields);
    setMissing(empty);
    if (empty.length) return focusField(root.current, empty[0]);
    return run("submit", async () => {
      const { version } = draft || !plan ? await save("") : plan;
      const { data } = await authorizedRequest(`${endpoint}/submit`, {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ expectedVersion: version }),
      });
      onItem(data, data.plan.status === "PENDING_UIT_REVIEW" ? "Đã nộp kế hoạch đến UIT." : "Đã nộp kế hoạch đến doanh nghiệp.");
    });
  };

  if (!plan && !editable) return <div className="jobs-card empty-state"><strong>Không có kế hoạch</strong><span>Kỳ thực tập này đã kết thúc mà chưa có kế hoạch nào.</span></div>;
  return <section className="jobs-card internship-plan internship-body" ref={root} aria-label="Kế hoạch thực tập">
    <div className="internship-head">
      <div><h2>Kế hoạch thực tập</h2><p>{plan ? `Phiên bản ${plan.version}, ${plan.currentSubmissionNo ? `lần nộp ${plan.currentSubmissionNo}` : "chưa nộp"}` : "Điền xong rồi nộp, doanh nghiệp và UIT sẽ duyệt."}</p></div>
      <Tag tag={planTags[status] || [status, "ended"]} />
    </div>
    {status !== "CANCELLED" && <Steps plan={plan} />}
    {revisionTitles[status] && <section className="application-callout"><h3><Warning size={20} />{revisionTitles[status]}</h3>{plan.latestNote && <p>{plan.latestNote}</p>}</section>}
    {editable ? <>
      <div className="internship-form">{fields.map((field) => <Field key={field.name} {...field} form={form} onChange={change} readOnly={Boolean(busy)} invalid={missing.includes(field.name)}
        placeholder={field.name === "title" ? placement.job.title : field.placeholder} min={field.name === "endDate" ? form.startDate || undefined : undefined} />)}</div>
      <AiPlanReview placementId={placement.id} form={form} />
      <SaveError error={error} onReload={() => { setDraft(null); setError(null); onReload(); }} />
      <div className="internship-actions-bar">
        <span>Khi nộp, nội dung đang viết được lưu luôn.</span>
        <button type="button" className="secondary-button" disabled={Boolean(busy)} onClick={() => void run("save", () => save("Đã lưu bản nháp kế hoạch."))}>{busy === "save" && <CircleNotch className="spin" />}Lưu nháp</button>
        <button type="button" className="primary-button" disabled={Boolean(busy)} onClick={() => void submit()}>{busy === "submit" && <CircleNotch className="spin" />}Nộp kế hoạch</button>
      </div>
    </> : <Facts items={[
      ["Tên kế hoạch", plan.title],
      ["Bộ phận", plan.department],
      ["Người hướng dẫn", [plan.companySupervisorName, plan.companySupervisorEmail].filter(Boolean).join(", ")],
      ["Thời gian", `${formatDate(plan.startDate)} – ${formatDate(plan.endDate)}`],
      ["Mục tiêu", plan.objectives],
      ["Công việc dự kiến", plan.expectedTasks],
      ["Kỹ năng muốn phát triển", plan.expectedSkills],
    ]} />}
    <History title="Lịch sử duyệt" history={plan?.history} labels={historyLabels} />
  </section>;
}
