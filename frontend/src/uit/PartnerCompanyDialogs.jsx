import { useEffect, useRef, useState } from "react";
import { CheckCircle } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { formatInterviewTime as formatDateTime } from "../company/candidate-view.js";
import { FormField } from "../company/FormField.jsx";
import { Dialog, DialogActions, DialogError } from "../student/Dialog.jsx";
import { companyErrors, companyForm, companyPayload, emptyRecruiter, recruiterErrors, recruiterPayload, takenField } from "./partner-company-view.js";

const endpoint = "/uit/companies";
const post = (body) => ({ method: "POST", body: body && JSON.stringify(body) });

/** Sends one change. Someone else's change or a changed state can only be fixed with fresh data, so that offers a reload. */
function useSend(onDone) {
  const { authorizedRequest } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const send = async (path, options) => {
    setBusy(true);
    setError(null);
    try {
      onDone((await authorizedRequest(path, options)).data);
    } catch (requestError) {
      setError(requestError);
      setBusy(false);
    }
  };
  const taken = takenField(error?.code);
  return { busy, send, error, taken, stale: error?.status === 409 && !taken };
}

function StaleActions({ onReload }) {
  return <DialogActions cancel="Đóng" confirm="Tải lại" onCancel={onReload} onConfirm={onReload} />;
}

const labels = {
  name: ["Tên hiển thị", 180],
  code: ["Mã doanh nghiệp", 30],
  legalName: ["Tên pháp lý", 255],
  taxCode: ["Mã số thuế", 50],
  industry: ["Lĩnh vực", 120],
  companySize: ["Quy mô", 80, "Ví dụ: 100-500"],
  website: ["Website", 500, "https://"],
  address: ["Địa chỉ", 500],
  fullName: ["Họ tên", 180],
  title: ["Chức danh", 120],
  email: ["Email", 254],
};
const required = new Set(["name", "code", "fullName", "email"]);

function Field({ name, form, errors, hint, type = "text", busy, onChange }) {
  const [label, maxLength, placeholder] = labels[name];
  return <FormField label={required.has(name) ? label : <>{label} <span className="partner-optional">(tùy chọn)</span></>} error={errors[name]} hint={hint}>
    {(props) => <input {...props} type={type} name={name} value={form[name]} maxLength={maxLength} placeholder={placeholder} autoComplete="off" disabled={busy} onChange={(event) => onChange(name, event.target.value)} />}
  </FormField>;
}

/** A dialog with fields: checks them on submit, and asks before throwing typed text away. */
function FormDialog({ title, initial, check, confirm, sending, onClose, onReload, onSubmit, children }) {
  const { busy, error, taken, stale } = sending;
  const [form, setForm] = useState(initial);
  const [checked, setChecked] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [edited, setEdited] = useState(false); // since the last answer: its "already used" note no longer applies
  const body = useRef(null);
  const errors = checked ? check(form) : {};
  if (taken && !edited) errors[taken] = error.message;
  const focusFirst = () => requestAnimationFrame(() => body.current?.querySelector('[aria-invalid="true"]')?.focus());
  useEffect(() => { if (taken) focusFirst(); }, [error]);

  const change = (name, value) => { setForm((current) => ({ ...current, [name]: value })); setEdited(true); setLeaving(false); };
  const close = () => JSON.stringify(form) === JSON.stringify(initial) ? onClose() : setLeaving(true);
  const submit = () => {
    setChecked(true);
    if (Object.keys(check(form)).length) return focusFirst();
    setEdited(false);
    onSubmit(form);
  };
  return <Dialog title={title} busy={busy} onClose={stale ? onReload : close}>
    <form className="partner-form" ref={body} noValidate onSubmit={(event) => { event.preventDefault(); if (!busy) submit(); }}>
      {children({ form, errors, busy, onChange: change })}
      <button type="submit" hidden disabled={busy} />
    </form>
    <DialogError>{!taken && error?.message}</DialogError>
    {stale ? <StaleActions onReload={onReload} />
      : leaving ? <><p role="alert">Bỏ những gì bạn vừa nhập?</p><DialogActions cancel="Viết tiếp" confirm="Bỏ nội dung" danger onCancel={() => setLeaving(false)} onConfirm={onClose} /></>
        : <DialogActions busy={busy} cancel="Hủy" confirm={confirm} onCancel={close} onConfirm={submit} />}
  </Dialog>;
}

function CompanyFields({ field }) {
  return <>
    <Field name="name" {...field} /><Field name="code" {...field} hint="Chữ in hoa, số, gạch ngang." />
    <Field name="legalName" {...field} /><Field name="taxCode" {...field} />
    <Field name="industry" {...field} /><Field name="companySize" {...field} />
    <Field name="website" type="url" {...field} /><Field name="address" {...field} />
  </>;
}

const newCompany = { ...companyForm(), ...emptyRecruiter };
export function CreateCompanyDialog({ onClose, onReload, onDone }) {
  const sending = useSend(onDone);
  const create = ({ fullName, title, email, ...company }) => sending.send(endpoint, post({ ...companyPayload(company), primaryRecruiter: recruiterPayload({ fullName, title, email }) }));
  return <FormDialog title="Thêm doanh nghiệp" initial={newCompany} check={(form) => ({ ...companyErrors(form), ...recruiterErrors(form) })} confirm="Tạo doanh nghiệp" sending={sending} onClose={onClose} onReload={onReload} onSubmit={create}>
    {(field) => <>
      <div className="wide"><h3>Hồ sơ doanh nghiệp</h3><p>Doanh nghiệp tự bổ sung các mục còn lại sau khi đăng nhập.</p></div>
      <CompanyFields field={field} />
      <div className="wide partner-form__next"><h3>Người phụ trách chính</h3><p>Nhận link kích hoạt và quản lý tuyển dụng cho doanh nghiệp.</p></div>
      <Field name="fullName" {...field} /><Field name="title" {...field} />
      <div className="wide"><Field name="email" type="email" {...field} /></div>
    </>}
  </FormDialog>;
}

export function EditCompanyDialog({ company, onClose, onReload, onDone }) {
  const sending = useSend((data) => onDone(data, "Đã lưu thông tin doanh nghiệp."));
  const [initial] = useState(() => companyForm(company));
  return <FormDialog title="Sửa thông tin" initial={initial} check={companyErrors} confirm="Lưu thay đổi" sending={sending} onClose={onClose} onReload={onReload}
    onSubmit={(form) => sending.send(`${endpoint}/${company.id}`, { method: "PATCH", body: JSON.stringify({ ...companyPayload(form), expectedVersion: company.version }) })}>
    {(field) => <>
      <CompanyFields field={field} />
      <div className="wide"><FormField label={<>Giới thiệu <span className="partner-optional">(tùy chọn)</span></>}>{(props) => <textarea {...props} name="description" rows={4} maxLength={5000} value={field.form.description} disabled={field.busy} onChange={(event) => field.onChange("description", event.target.value)} />}</FormField></div>
    </>}
  </FormDialog>;
}

export function AddRecruiterDialog({ company, onClose, onReload, onDone }) {
  const sending = useSend(({ company: next, activation, userId }) => onDone(next, "", { activation, person: next.recruiters.find((user) => user.userId === userId)?.fullName, title: "Đã tạo tài khoản" }));
  return <FormDialog title="Thêm tài khoản" initial={emptyRecruiter} check={recruiterErrors} confirm="Tạo tài khoản" sending={sending} onClose={onClose} onReload={onReload}
    onSubmit={(form) => sending.send(`${endpoint}/${company.id}/recruiters`, post(recruiterPayload(form)))}>
    {(field) => <>
      <p className="wide">Tài khoản tuyển dụng mới của <strong>{company.name}</strong>. Bạn sẽ nhận link kích hoạt để gửi cho người này.</p>
      {["fullName", "title", "email"].map((name) => <div className="wide" key={name}><Field name={name} type={name === "email" ? "email" : "text"} {...field} /></div>)}
    </>}
  </FormDialog>;
}

/** Pausing or restoring a company, or one of its accounts when `user` is given. The reason goes to the audit log. */
export function StateDialog({ company, user, restore, onClose, onReload, onDone }) {
  const subject = user ? "tài khoản" : "doanh nghiệp";
  const verb = restore ? "Kích hoạt lại" : "Tạm ngưng";
  const { busy, error, stale, send } = useSend((data) => onDone(data, `Đã ${verb.toLowerCase()} ${user ? user.fullName : data.name}.`));
  const [reason, setReason] = useState("");
  const [invalid, setInvalid] = useState(false);
  const submit = () => {
    const text = reason.trim();
    if (text.length < 5) return setInvalid(true);
    send(`${endpoint}/${company.id}${user ? `/recruiters/${user.userId}` : ""}/${restore ? "reactivate" : "suspend"}`, post(user ? { reason: text } : { reason: text, expectedVersion: company.version }));
  };
  const name = <strong>{user ? user.fullName : company.name}</strong>;
  return <Dialog title={`${verb} ${subject}?`} busy={busy} onClose={stale ? onReload : onClose}>
    <p>{user ? restore ? <>{name} sẽ đăng nhập lại được.</> : <>{name} sẽ bị đăng xuất và không đăng nhập được. Bạn có thể kích hoạt lại sau.</>
      : restore ? <>{name} và các tài khoản bị ngưng cùng lúc sẽ đăng nhập lại được. Tài khoản UIT đã ngưng riêng thì vẫn ngưng.</>
        : <><strong>{company.activeRecruiterCount} tài khoản</strong> của {name} sẽ bị đăng xuất. Bạn có thể kích hoạt lại sau.</>}</p>
    <FormField label="Lý do" error={invalid && "Nhập lý do ít nhất 5 ký tự."} hint="Lưu trong nhật ký hệ thống, doanh nghiệp không thấy.">
      {(props) => <textarea {...props} rows={3} maxLength={1000} value={reason} disabled={busy} onChange={(event) => { setReason(event.target.value); setInvalid(false); }} />}
    </FormField>
    <DialogError>{error?.message}</DialogError>
    {stale ? <StaleActions onReload={onReload} /> : <DialogActions busy={busy} cancel="Hủy" confirm={verb} danger={!restore} onCancel={onClose} onConfirm={submit} />}
  </Dialog>;
}

/** The old link stops working as soon as a new one is made, so ask first. */
export function NewLinkDialog({ company, user, onClose, onReload, onDone }) {
  const { busy, error, stale, send } = useSend(({ company: next, activation }) => onDone(next, "", { activation, person: user.fullName, title: "Link kích hoạt mới" }));
  return <Dialog title="Tạo link kích hoạt mới?" busy={busy} onClose={stale ? onReload : onClose}>
    <p>Link đã gửi cho <strong>{user.fullName}</strong> trước đây sẽ không dùng được nữa.</p>
    <DialogError>{error?.message}</DialogError>
    {stale ? <StaleActions onReload={onReload} /> : <DialogActions busy={busy} cancel="Hủy" confirm="Tạo link mới" onCancel={onClose} onConfirm={() => send(`${endpoint}/${company.id}/recruiters/${user.userId}/activation-link`, post())} />}
  </Dialog>;
}

export function ActivationDialog({ title, person, activation, onClose }) {
  const [copy, setCopy] = useState("");
  const link = `${window.location.origin}/?activationToken=${encodeURIComponent(activation.token)}`;
  const copyLink = () => navigator.clipboard.writeText(link).then(() => setCopy("done"), () => setCopy("failed"));
  return <Dialog title={title} onClose={onClose}>
    <p>Gửi link này cho <strong>{person}</strong> để đặt mật khẩu. Hệ thống chưa tự gửi email.</p>
    <code className="partner-link">{link}</code>
    <p>Link dùng một lần, hết hạn lúc {formatDateTime(activation.expiresAt)}. Đóng hộp này thì không xem lại được, nhưng bạn có thể tạo link mới.</p>
    <p className={`partner-copied ${copy}`} role="status">{copy === "done" && <><CheckCircle size={18} weight="fill" />Đã sao chép link.</>}{copy === "failed" && "Trình duyệt không cho sao chép. Hãy bôi đen link ở trên rồi sao chép."}</p>
    <DialogActions cancel="Đóng" confirm="Sao chép link" onCancel={onClose} onConfirm={() => void copyLink()} />
  </Dialog>;
}
