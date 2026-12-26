import { useEffect, useState } from "react";
import { Check, CircleNotch, ShieldCheck, Warning } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { companyInitials } from "../shared/company-initials.js";
import { WorkspaceShell } from "../shared/WorkspaceShell.jsx";
import { documentTypeLabels, formatBytes, formatDate, opportunityLabels, workModeLabels } from "./labels.js";
import { SkillTags, useMySkillIds } from "./SkillTags.jsx";
import "./apply.css";

const stepLabels = ["Hồ sơ và tài liệu", "Kiểm tra và gửi"];
const academicStatusLabels = { ACTIVE: "Đang học", SUSPENDED: "Tạm dừng", GRADUATED: "Đã tốt nghiệp", INACTIVE: "Không hoạt động" };

function Facts({ items }) {
  return <dl className="apply-facts">{items.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

function DocumentChoice({ type, document, checked, disabled = false, onChange, detail, tag, tone }) {
  return <label className={`apply-choice ${checked ? "checked" : ""} ${disabled ? "disabled" : ""}`}>
    <input type={type} name={type === "radio" ? "cv" : undefined} checked={checked} disabled={disabled} onChange={onChange} />
    <span><strong>{document.fileName}</strong><small>{detail}, {formatBytes(document.fileSizeBytes)}</small></span>
    {tag && <span className={`job-tag ${tone}`}>{tag}</span>}
  </label>;
}

export function ApplyScreen({ job, navigate, user, onLogout }) {
  const { authorizedRequest } = useAuth();
  const mySkillIds = useMySkillIds();
  const [step, setStep] = useState(1);
  const [profile, setProfile] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [selectedCv, setSelectedCv] = useState("");
  const [selectedSupport, setSelectedSupport] = useState([]);
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [commandId] = useState(() => globalThis.crypto?.randomUUID?.() || `${Date.now()}-0000-4000-8000-000000000000`);

  useEffect(() => {
    if (!job) { setLoading(false); return undefined; }
    let active = true;
    Promise.all([authorizedRequest("/students/me"), authorizedRequest("/students/me/documents")])
      .then(([profileResponse, documentResponse]) => {
        if (!active) return;
        setProfile(profileResponse.data);
        setDocuments(documentResponse.data);
        const verified = documentResponse.data.filter((document) => document.verificationStatus === "VERIFIED");
        const cvs = verified.filter((document) => document.documentType === "CV");
        setSelectedCv((cvs.find((document) => document.isDefault) || cvs[0])?.id || "");
        setSelectedSupport(verified.filter((document) => document.documentType !== "CV").map((document) => document.id));
      })
      .catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [authorizedRequest, job]);

  const shell = { role: "student", route: "jobs", navigate, user, onLogout };
  if (!job) return <WorkspaceShell {...shell} title="Ứng tuyển"><div className="apply-card apply-empty"><h2>Chưa chọn tin tuyển dụng</h2><p>Chọn “Ứng tuyển” tại một tin còn hạn để bắt đầu.</p><button type="button" className="primary-button" onClick={() => navigate("jobs")}>Xem việc làm</button></div></WorkspaceShell>;

  const verifiedCvs = documents.filter((document) => document.documentType === "CV" && document.verificationStatus === "VERIFIED");
  const supportDocuments = documents.filter((document) => document.documentType !== "CV");
  const cv = documents.find((document) => document.id === selectedCv);
  const support = supportDocuments.filter((document) => selectedSupport.includes(document.id));
  const goTo = (nextStep) => { setError(""); setStep(nextStep); window.scrollTo({ top: 0 }); };
  const toggleSupport = (id) => setSelectedSupport((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  const submit = async () => {
    setSubmitting(true);
    setError("");
    try {
      await authorizedRequest("/applications", {
        method: "POST",
        headers: { "Idempotency-Key": commandId },
        body: JSON.stringify({ jobId: job.id, documents: [selectedCv, ...selectedSupport].map((documentId) => ({ documentId })), consentToShare: consent }),
      });
      navigate("applications");
    } catch (requestError) {
      setError(requestError.message);
      setSubmitting(false);
    }
  };

  return <WorkspaceShell {...shell} title={`Ứng tuyển ${job.title}`} description={`${job.company.name}, hạn nộp ${formatDate(job.deadline)}`} back={{ label: "Việc làm", onClick: () => navigate("jobs") }}>
    <ol className="apply-steps" aria-label="Các bước nộp đơn">{stepLabels.map((label, index) => {
      const number = index + 1;
      return <li key={label} className={step === number ? "current" : step > number ? "done" : ""} aria-current={step === number ? "step" : undefined}><span>{step > number ? <Check size={15} weight="bold" aria-label="Đã xong" /> : number}</span>{label}</li>;
    })}</ol>
    <div className="apply-layout">
      <div className="apply-main">
        {loading
          ? <div className="apply-card portal-loading" role="status"><CircleNotch className="spin" size={22} />Đang tải hồ sơ...</div>
          : step === 1 ? <>
            {profile && <section className="apply-card">
              <header><div><h2>Thông tin của bạn</h2><p>Lấy từ hồ sơ UIT, bạn không cần nhập lại.</p></div><button type="button" className="link-button" onClick={() => navigate("profile")}>Xem hồ sơ</button></header>
              <Facts items={[
                ["Họ và tên", profile.fullName],
                ["Mã số sinh viên", profile.studentCode],
                ["Khoa", profile.faculty],
                ["Ngành", `${profile.major}, khóa ${profile.cohort}`],
                ["Email", profile.email],
                ["Tình trạng", academicStatusLabels[profile.academicStatus] || profile.academicStatus],
              ]} />
            </section>}
            {profile && <section className="apply-card">
              <header><div><h2>CV ứng tuyển</h2><p>Chọn một CV đã được UIT xác minh.</p></div></header>
              {verifiedCvs.length
                ? <div className="apply-choices" role="radiogroup" aria-label="CV ứng tuyển">{verifiedCvs.map((document) => <DocumentChoice key={document.id} type="radio" document={document} checked={selectedCv === document.id} onChange={() => setSelectedCv(document.id)}
                  detail={`Phiên bản ${document.version}`} tag={document.isDefault && "CV mặc định"} tone="plain" />)}</div>
                : <p className="apply-alert" role="alert"><Warning size={20} /><span>Bạn chưa có CV đã xác minh nên chưa nộp đơn được. Hãy tải CV lên ở mục Hồ sơ &amp; CV và chờ UIT xác minh.</span></p>}
            </section>}
            {profile && <section className="apply-card">
              <header><div><h2>Tài liệu hỗ trợ</h2><p>Không bắt buộc. Chỉ gửi được tài liệu UIT đã xác minh.</p></div></header>
              {supportDocuments.length
                ? <div className="apply-choices" role="group" aria-label="Tài liệu hỗ trợ">{supportDocuments.map((document) => {
                  const verified = document.verificationStatus === "VERIFIED";
                  return <DocumentChoice key={document.id} type="checkbox" document={document} checked={selectedSupport.includes(document.id)} disabled={!verified} onChange={() => toggleSupport(document.id)}
                    detail={documentTypeLabels[document.documentType] || documentTypeLabels.OTHER} tag={verified ? "Đã xác minh" : "Chưa xác minh"} tone={verified ? "have" : "miss"} />;
                })}</div>
                : <p className="apply-none">Bạn chưa có tài liệu nào khác trong hồ sơ.</p>}
            </section>}
          </> : <>
            <section className="apply-card">
              <header><div><h2>Đơn của bạn</h2></div><button type="button" className="secondary-button" onClick={() => goTo(1)}>Sửa</button></header>
              <dl className="apply-review">
                <div><dt>Vị trí</dt><dd>{job.title}</dd></div>
                <div><dt>Nơi nhận</dt><dd>{job.company.name}</dd></div>
                <div><dt>Người nộp</dt><dd>{profile.fullName}, {profile.studentCode}</dd></div>
                <div><dt>CV</dt><dd>{cv?.fileName}</dd></div>
                <div><dt>Tài liệu hỗ trợ</dt><dd>{support.length ? support.map((document) => <span key={document.id}>{document.fileName}</span>) : "Không có"}</dd></div>
              </dl>
            </section>
            <section className="apply-card">
              <header><div><h2>Sau khi gửi</h2></div></header>
              <ol className="apply-next">
                <li><span>1</span><div><strong>UIT kiểm tra hồ sơ</strong><small>Doanh nghiệp chưa nhận CV của bạn ở bước này.</small></div></li>
                <li><span>2</span><div><strong>Hồ sơ đạt thì chuyển cho doanh nghiệp</strong><small>Nếu thiếu giấy tờ, UIT sẽ báo bạn bổ sung.</small></div></li>
                <li><span>3</span><div><strong>Bạn theo dõi ở mục Đơn ứng tuyển</strong><small>Mỗi lần đơn đổi trạng thái, bạn sẽ nhận thông báo.</small></div></li>
              </ol>
            </section>
            <label className={`apply-card consent ${consent ? "checked" : ""}`}><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} /><span>Tôi đồng ý để UIT kiểm tra hồ sơ và chuyển các tài liệu đã chọn cho {job.company.name} nếu hồ sơ đạt.</span></label>
          </>}
        {error && <p className="apply-alert" role="alert"><Warning size={20} /><span>{error}</span></p>}
        <footer className="apply-footer">
          <button type="button" className="secondary-button" disabled={submitting} onClick={() => step === 1 ? navigate("jobs") : goTo(1)}>{step === 1 ? "Hủy" : "Quay lại"}</button>
          {step === 1
            ? <button type="button" className="primary-button" disabled={!profile || !selectedCv} onClick={() => goTo(2)}>Tiếp tục</button>
            : <button type="button" className="primary-button" disabled={submitting || !consent} onClick={() => void submit()}>{submitting ? <><CircleNotch className="spin" size={18} />Đang gửi...</> : "Gửi đơn ứng tuyển"}</button>}
        </footer>
      </div>
      <aside className="apply-card apply-job" aria-label="Tin đang ứng tuyển">
        <div className="apply-job__head"><span className="job-mark" aria-hidden="true">{companyInitials(job.company.name)}</span><div><h2>{job.title}</h2><p>{job.company.name}</p></div></div>
        <Facts items={[
          ["Địa điểm", job.location],
          ["Hình thức", workModeLabels[job.workMode]],
          ["Loại việc", `${opportunityLabels[job.opportunityType]}, ${job.positions} vị trí`],
          ["Hạn nộp", formatDate(job.deadline)],
        ]} />
        <section><h3>Kỹ năng cần có</h3><SkillTags skills={job.skills} mySkillIds={mySkillIds} /></section>
        <p className="apply-job__note"><ShieldCheck size={18} /><span>UIT kiểm tra hồ sơ trước. Chỉ hồ sơ đạt mới được chuyển cho doanh nghiệp.</span></p>
      </aside>
    </div>
  </WorkspaceShell>;
}
