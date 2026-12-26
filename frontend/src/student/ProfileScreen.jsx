import { useEffect, useState } from "react";
import { Check, CheckCircle, CircleNotch, DownloadSimple, FileText, Plus, Trash, Warning } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { userInitials } from "../shared/WorkspaceShell.jsx";
import { DeleteDocumentDialog, PhoneDialog, UploadDialog } from "./ProfileDialogs.jsx";
import { JobPreferencesPanel } from "./JobPreferencesPanel.jsx";
import { documentTypeLabels, formatBytes, formatDate } from "./labels.js";
import { profileCompletion } from "./profile-view.js";
import "./jobs.css";
import "./applications.css";
import "./profile.css";

const verificationTags = {
  VERIFIED: ["Đã xác minh", "good"],
  PENDING: ["Chờ UIT xác minh", "action"],
  REJECTED: ["Chưa đạt", "bad"],
};
const academicStatusLabels = { ACTIVE: "đang học", GRADUATED: "đã tốt nghiệp", INACTIVE: "không hoạt động" };
const requiredPapers = ["TRANSCRIPT", "STUDENT_CONFIRMATION"];

function DocumentRow({ document, onDocuments, onDelete }) {
  const { authorizedRequest } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isCv = document.documentType === "CV";
  const [statusLabel, tone] = verificationTags[document.verificationStatus] || [document.verificationStatus, "ended"];

  const run = async (action) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };
  const download = () => run(async () => {
    const { data } = await authorizedRequest(`/students/me/documents/${document.id}/download`, { method: "POST" });
    window.location.assign(data.downloadUrl);
  });
  const makeDefault = () => run(async () => {
    const { data } = await authorizedRequest(`/students/me/documents/${document.id}/default`, { method: "POST" });
    onDocuments(data, `Đã đặt ${document.fileName} làm CV mặc định.`);
  });

  return <li className="profile-document">
    <span className="profile-document__icon"><FileText size={22} /></span>
    <div className="profile-document__main">
      <strong>{document.fileName}</strong>
      <small>{isCv ? `Phiên bản ${document.version}` : documentTypeLabels[document.documentType] || documentTypeLabels.OTHER}, {formatBytes(document.fileSizeBytes)}, tải lên {formatDate(document.createdAt)}</small>
      {document.verificationStatus === "REJECTED" && <p>UIT chưa chấp nhận tệp này. Bạn tải lên bản khác nhé.</p>}
      <div>{document.isDefault && <span className="application-tag">CV mặc định</span>}<span className={`application-tag ${tone}`}>{statusLabel}</span></div>
    </div>
    <div className="profile-document__actions">
      {isCv && document.verificationStatus === "VERIFIED" && !document.isDefault && <button type="button" className="secondary-button" disabled={busy} onClick={() => void makeDefault()}>Đặt mặc định</button>}
      <button type="button" className="secondary-button icon-only" title="Tải xuống" aria-label={`Tải xuống ${document.fileName}`} disabled={busy} onClick={() => void download()}>{busy ? <CircleNotch className="spin" size={20} /> : <DownloadSimple size={20} />}</button>
      {!document.isDefault && <button type="button" className="secondary-button icon-only danger" title="Xóa" aria-label={`Xóa ${document.fileName}`} disabled={busy} onClick={() => onDelete(document)}><Trash size={20} /></button>}
    </div>
    {error && <p className="student-alert" role="alert"><Warning size={20} /><span>{error}</span></p>}
  </li>;
}

function Completion({ completion, onAction }) {
  return <section className="jobs-card profile-completion">
    <h2>Hồ sơ hoàn thiện {completion.percent}%</h2>
    <div role="progressbar" aria-label="Mức độ hoàn thiện hồ sơ" aria-valuemin={0} aria-valuemax={100} aria-valuenow={completion.percent}><span style={{ width: `${completion.percent}%` }} /></div>
    <ul>{completion.items.map((item) => <li key={item.key} className={item.done ? "done" : ""}>
      <span aria-hidden="true">{item.done && <Check size={14} weight="bold" />}</span>
      <div>
        <strong>{item.label}<span className="sr-only">{item.done ? ", đã xong" : ", còn thiếu"}</span></strong>
        {item.hint && <small>{item.hint}</small>}
        {item.action && <button type="button" className="link-button" onClick={() => onAction(item.key)}>{item.action}</button>}
      </div>
    </li>)}</ul>
  </section>;
}

function StudyInfo({ profile, onEditPhone }) {
  const facts = [
    ["Khoa", profile.faculty],
    ["Ngành", profile.major],
    ["Khóa", profile.cohort],
    ["GPA", profile.gpa === null ? "Chưa có" : `${profile.gpa.toLocaleString("vi-VN")} / 4,0`],
    ["Email UIT", profile.email],
    ["Số điện thoại", profile.phone || "Chưa có"],
  ];
  return <section className="jobs-card profile-info">
    <header>
      <span aria-hidden="true">{userInitials(profile.fullName)}</span>
      <div><h2>{profile.fullName}</h2><p>{profile.studentCode}, {academicStatusLabels[profile.academicStatus] || profile.academicStatus}</p></div>
    </header>
    <dl>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <p>Thông tin học tập do UIT quản lý. Bạn chỉ sửa được số điện thoại.</p>
    <button type="button" className="secondary-button" onClick={onEditPhone}>{profile.phone ? "Sửa số điện thoại" : "Thêm số điện thoại"}</button>
  </section>;
}

export function ProfileScreen() {
  const { authorizedRequest } = useAuth();
  const [profile, setProfile] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [message, setMessage] = useState("");
  const [dialog, setDialog] = useState(null); // { name: "phone" | "upload" | "delete", ... }

  useEffect(() => {
    let active = true;
    setError("");
    Promise.all([authorizedRequest("/students/me"), authorizedRequest("/students/me/documents")])
      .then(([profileResponse, documentResponse]) => {
        if (!active) return;
        setProfile(profileResponse.data);
        setDocuments(documentResponse.data);
      })
      .catch((requestError) => { if (active) setError(requestError.message); });
    return () => { active = false; };
  }, [authorizedRequest, reload]);

  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => setMessage(""), 6000);
    return () => clearTimeout(timer);
  }, [message]);

  if (!profile) return error
    ? <div className="portal-error" role="alert"><Warning />{error}<button type="button" className="secondary-button" onClick={() => setReload((value) => value + 1)}>Thử lại</button></div>
    : <div className="portal-loading" role="status"><CircleNotch className="spin" />Đang tải hồ sơ...</div>;

  const upload = (type) => setDialog({ name: "upload", type });
  const closeDialog = () => setDialog(null);
  const applyDocuments = (data, text) => {
    setDocuments(data);
    setMessage(text);
    setDialog(null);
  };
  const byDefaultFirst = (left, right) => Number(right.isDefault) - Number(left.isDefault);
  const cvs = documents.filter((document) => document.documentType === "CV").sort(byDefaultFirst);
  const papers = documents.filter((document) => document.documentType !== "CV");
  const missing = requiredPapers.filter((type) => !papers.some((document) => document.documentType === type));
  const row = (document) => <DocumentRow key={document.id} document={document} onDocuments={applyDocuments} onDelete={(target) => setDialog({ name: "delete", document: target })} />;

  return <div className="jobs-screen profile-screen">
    {message && <div className="toast" role="status"><CheckCircle weight="fill" />{message}</div>}
    <div className="jobs-column">
      <section className="jobs-card">
        <header>
          <div><h2>CV của bạn</h2><p>CV mặc định được chọn sẵn khi bạn ứng tuyển. Muốn xóa nó, hãy đặt CV khác làm mặc định trước.</p></div>
          <button type="button" className="secondary-button" onClick={() => upload("CV")}><Plus size={18} />Thêm CV</button>
        </header>
        {cvs.length ? <ul>{cvs.map(row)}</ul> : <div className="empty-state"><strong>Bạn chưa có CV</strong><p>Tải lên CV dạng PDF. UIT xác minh xong là bạn ứng tuyển được.</p></div>}
      </section>
      <section className="jobs-card">
        <header>
          <div><h2>Giấy tờ xác minh</h2><p>Đơn ứng tuyển chỉ dùng được giấy tờ UIT đã xác minh.</p></div>
          <button type="button" className="secondary-button" onClick={() => upload(missing[0] || "OTHER")}><Plus size={18} />Thêm giấy tờ</button>
        </header>
        <ul>
          {papers.map(row)}
          {missing.map((type) => <li key={type} className="profile-document missing">
            <span className="profile-document__icon"><Warning size={22} /></span>
            <div className="profile-document__main"><strong>{documentTypeLabels[type]}</strong><small>Hồ sơ chưa có giấy này.</small></div>
            <div className="profile-document__actions"><button type="button" className="secondary-button" aria-label={`Tải lên ${documentTypeLabels[type]}`} onClick={() => upload(type)}>Tải lên</button></div>
          </li>)}
        </ul>
      </section>
      <JobPreferencesPanel />
    </div>
    <aside className="jobs-column" aria-label="Tóm tắt hồ sơ">
      <Completion completion={profileCompletion(profile, documents)} onAction={(key) => key === "PHONE" ? setDialog({ name: "phone" }) : upload(key)} />
      <StudyInfo profile={profile} onEditPhone={() => setDialog({ name: "phone" })} />
    </aside>
    {dialog?.name === "phone" && <PhoneDialog phone={profile.phone} onClose={closeDialog} onSaved={(data) => { setProfile(data); setMessage("Đã lưu số điện thoại."); setDialog(null); }} />}
    {dialog?.name === "upload" && <UploadDialog initialType={dialog.type} onClose={closeDialog} onUploaded={(data, fileName) => applyDocuments(data, `Đã tải lên ${fileName}. UIT sẽ xác minh tệp này.`)} />}
    {dialog?.name === "delete" && <DeleteDocumentDialog document={dialog.document} onClose={closeDialog} onDeleted={(data, fileName) => applyDocuments(data, `Đã xóa ${fileName}.`)} />}
  </div>;
}
