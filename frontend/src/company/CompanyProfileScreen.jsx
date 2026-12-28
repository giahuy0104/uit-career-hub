import { useEffect, useRef, useState } from "react";
import { ArrowSquareOut, CheckCircle, CircleNotch, Warning } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { companyInitials } from "../shared/company-initials.js";
import { userInitials } from "../shared/WorkspaceShell.jsx";
import { companySizeLabel, companyWebsite } from "../student/company-view.js";
import { SaveError, Tag } from "../student/InternshipParts.jsx";
import { formatDate } from "../student/labels.js";
import { FormField } from "./FormField.jsx";
import { missingFields, profileErrors, profileForm, profilePayload, statusTag } from "./company-profile-view.js";
import "../student/jobs.css";
import "../student/applications.css";
import "../student/internship.css";
import "./candidates.css";
import "./company-profile.css";

function PublicProfile({ company, editRef, onEdit }) {
  const website = companyWebsite(company.website);
  const missing = missingFields(company);
  const none = <span className="profile-none">Chưa có</span>;
  return <section className="jobs-card" aria-labelledby="profile-public">
    <header><h2 id="profile-public">Thông tin công khai</h2>{onEdit && <button type="button" ref={editRef} className="secondary-button" onClick={onEdit}>Chỉnh sửa</button>}</header>
    <div className="profile-body">
      {missing && onEdit && <p className="profile-missing">Hồ sơ còn thiếu {missing}. Bấm "Chỉnh sửa" để bổ sung.</p>}
      <div className="profile-name"><span className="candidate-mark" aria-hidden="true">{companyInitials(company.name)}</span><div><h3>{company.name}</h3><p>{company.industry || none}</p></div></div>
      <div className="profile-about"><h3>Giới thiệu</h3><p>{company.description || none}</p></div>
      <dl className="profile-facts">
        <div><dt>Địa chỉ</dt><dd>{company.address || none}</dd></div>
        <div><dt>Quy mô</dt><dd>{company.companySize ? companySizeLabel(company.companySize) : none}</dd></div>
        <div><dt>Website</dt><dd>{website ? <a href={website.href} target="_blank" rel="noreferrer">{website.label}<ArrowSquareOut size={16} /></a> : company.website || none}</dd></div>
      </dl>
    </div>
  </section>;
}

function ProfileForm({ company, dirtyRef, onCancel, onSaved, onReload }) {
  const { authorizedRequest } = useAuth();
  const [form, setForm] = useState(() => profileForm(company));
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const formRef = useRef(null);
  const errors = showErrors ? profileErrors(form) : {};
  const dirty = JSON.stringify(form) !== JSON.stringify(profileForm(company));

  useEffect(() => { formRef.current?.querySelector("input")?.focus(); }, []);
  useEffect(() => {
    dirtyRef.current = dirty;
    if (!dirty) return undefined;
    const warn = (event) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => { dirtyRef.current = false; window.removeEventListener("beforeunload", warn); };
  }, [dirty, dirtyRef]);

  const input = (key, maxLength) => ({ value: form[key], maxLength, disabled: busy, onChange: (event) => setForm((current) => ({ ...current, [key]: event.target.value })) });
  const save = async (event) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (Object.keys(profileErrors(form)).length) {
      setShowErrors(true);
      requestAnimationFrame(() => formRef.current?.querySelector('[aria-invalid="true"]')?.focus());
      return;
    }
    if (!dirty) { onCancel(); return; }
    setBusy(true);
    try {
      const { data } = await authorizedRequest("/companies/me/profile", { method: "PATCH", body: JSON.stringify(profilePayload(form, company.version)) });
      onSaved(data);
    } catch (requestError) {
      setError(requestError);
      setBusy(false);
    }
  };

  return <section className="jobs-card" aria-labelledby="profile-edit">
    <header><h2 id="profile-edit">Sửa thông tin công khai</h2></header>
    <form className="profile-body profile-form" ref={formRef} noValidate onSubmit={(event) => void save(event)}>
      <FormField label="Tên doanh nghiệp" error={errors.name}>{(props) => <input {...props} {...input("name", 180)} />}</FormField>
      <div className="profile-pair">
        <FormField label="Lĩnh vực">{(props) => <input {...props} {...input("industry", 120)} placeholder="Ví dụ: Dịch vụ phần mềm" />}</FormField>
        <FormField label="Quy mô (số người)">{(props) => <input {...props} {...input("companySize", 80)} placeholder="Ví dụ: 100-500" />}</FormField>
      </div>
      <FormField label="Website" error={errors.website}>{(props) => <input {...props} {...input("website", 500)} type="url" placeholder="https://" />}</FormField>
      <FormField label="Địa chỉ">{(props) => <input {...props} {...input("address", 500)} />}</FormField>
      <FormField label="Giới thiệu" hint="Sản phẩm, đội ngũ và điều sinh viên sẽ học được. Tối đa 5.000 ký tự.">{(props) => <textarea {...props} {...input("description", 5000)} rows={6} />}</FormField>
      <SaveError error={error} onReload={onReload} />
      <footer>
        <button type="button" className="secondary-button" disabled={busy} onClick={onCancel}>Hủy</button>
        <button type="submit" className="primary-button" disabled={busy}>{busy && <CircleNotch className="spin" size={18} />}Lưu thay đổi</button>
      </footer>
    </form>
  </section>;
}

/** `dirtyRef` tells the portal whether leaving would lose text. */
export function CompanyProfileScreen({ dirtyRef }) {
  const { authorizedRequest } = useAuth();
  const [company, setCompany] = useState(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState("");
  const editRef = useRef(null);

  useEffect(() => {
    let active = true;
    setCompany(null);
    setError("");
    authorizedRequest("/companies/me/profile")
      .then(({ data }) => { if (active) setCompany(data); })
      .catch((requestError) => { if (active) setError(requestError.message); });
    return () => { active = false; };
  }, [authorizedRequest, reload]);
  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => setMessage(""), 6000);
    return () => clearTimeout(timer);
  }, [message]);

  if (error) return <div className="jobs-screen"><div className="portal-error" role="alert"><Warning size={20} /><span>{error}</span><button type="button" className="secondary-button" onClick={() => setReload((value) => value + 1)}>Thử lại</button></div></div>;
  if (!company) return <div className="jobs-screen"><div className="jobs-card portal-loading" role="status"><CircleNotch className="spin" size={20} />Đang tải hồ sơ doanh nghiệp...</div></div>;

  const close = () => {
    setEditing(false);
    requestAnimationFrame(() => editRef.current?.focus());
  };
  const { recruiters } = company;
  return <div className="jobs-screen company-profile">
    {message && <div className="toast" role="status"><CheckCircle weight="fill" />{message}</div>}
    <div className="jobs-columns">
      {editing
        ? <ProfileForm company={company} dirtyRef={dirtyRef} onCancel={close} onSaved={(next) => { setCompany(next); setMessage("Đã lưu hồ sơ doanh nghiệp."); close(); }} onReload={() => { setEditing(false); setReload((value) => value + 1); }} />
        : <PublicProfile company={company} editRef={editRef} onEdit={company.partnerStatus === "ACTIVE" ? () => { setMessage(""); setEditing(true); } : null} />}
      <div className="jobs-column">
        <section className="jobs-card" aria-labelledby="profile-partner">
          <header><h2 id="profile-partner">Hợp tác với UIT</h2><Tag tag={statusTag(company.partnerStatus)} /></header>
          <div className="profile-body">
            <dl className="profile-facts one">
              <div><dt>Tên pháp lý</dt><dd>{company.legalName || "Chưa cập nhật"}</dd></div>
              <div><dt>Mã số thuế</dt><dd>{company.taxCode || "Chưa cập nhật"}</dd></div>
              <div><dt>Mã đối tác</dt><dd>{company.code}</dd></div>
              {company.verifiedAt && <div><dt>Hợp tác từ</dt><dd>{formatDate(company.verifiedAt)}</dd></div>}
            </dl>
            <p className="profile-note">Phần này do UIT quản lý. Cần sửa, hãy liên hệ UIT.</p>
          </div>
        </section>
        <section className="jobs-card" aria-labelledby="profile-recruiters">
          <header><h2 id="profile-recruiters">Tài khoản tuyển dụng</h2><span>{recruiters.length} người</span></header>
          <ul>{recruiters.map((recruiter) => <li key={recruiter.userId} className="profile-recruiter">
            <span className="candidate-mark" aria-hidden="true">{userInitials(recruiter.fullName)}</span>
            <div>
              <strong>{recruiter.fullName}</strong><small>{recruiter.title || "Nhà tuyển dụng"}</small><small>{recruiter.email}</small>
              <div><Tag tag={statusTag(recruiter.status)} />{recruiter.isPrimary && <Tag tag={["Liên hệ chính", ""]} />}</div>
            </div>
          </li>)}</ul>
        </section>
      </div>
    </div>
  </div>;
}
