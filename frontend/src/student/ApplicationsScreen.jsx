import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Briefcase, Check, CheckCircle, CircleNotch, DownloadSimple, FileText, MagnifyingGlass, Warning, X } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { InternshipEvaluationPanel } from "../placements/InternshipEvaluationPanel.jsx";
import { companyInitials } from "../shared/company-initials.js";
import { WorkspaceShell } from "../shared/WorkspaceShell.jsx";
import { OfferDialog, SupplementDialog, WithdrawDialog } from "./ApplicationDialogs.jsx";
import { applicationProgress, applicationStatusLabels, applicationStatusNotes, applicationTone, describeEvent, groupApplications } from "./application-view.js";
import { documentTypeLabels, formatBytes, formatDate } from "./labels.js";
import { filterStudentApplications, resolveVisibleSelection } from "./list-state.js";
import "./jobs.css";
import "./applications.css";

function StatusTag({ status, className = "" }) {
  return <span className={`application-tag ${applicationTone(status)} ${className}`}>{applicationStatusLabels[status] || status}</span>;
}

function OfferFacts({ application }) {
  const { authorizedRequest } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { startDate, offerDocument } = application.recruitmentResult;
  const openDocument = async () => {
    setBusy(true);
    setError("");
    try {
      const response = await authorizedRequest(`/applications/${application.id}/offer-document/download`, { method: "POST" });
      window.location.assign(response.data.downloadUrl);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };
  return <>
    <dl>
      <div><dt>Ngày bắt đầu dự kiến</dt><dd>{formatDate(startDate)}</dd></div>
      <div><dt>Thư mời</dt><dd>{offerDocument
        ? <button type="button" className="link-button" disabled={busy} onClick={() => void openDocument()}>{busy ? <CircleNotch className="spin" size={18} /> : <DownloadSimple size={18} />}<span>{offerDocument.fileName}</span></button>
        : "Không có tệp đính kèm"}</dd></div>
    </dl>
    {error && <p className="student-alert" role="alert"><Warning size={20} /><span>{error}</span></p>}
  </>;
}

function Progress({ application }) {
  return <ol className="application-steps" aria-label="Tiến trình đơn">{applicationProgress(application).map(({ label, state, at, note }, index) => <li key={label} className={state} aria-current={state === "current" ? "step" : undefined}>
    <span aria-hidden="true">{state === "done" ? <Check size={14} weight="bold" /> : state === "stopped" ? <X size={14} weight="bold" /> : index + 1}</span>
    <div><strong>{label}</strong>{(at || note) && <small>{at ? formatDate(at) : note}</small>}</div>
  </li>)}</ol>;
}

function ApplicationDetail({ application, navigate, openDialog }) {
  const { job, status, recruitmentResult } = application;
  const history = application.timeline.slice().reverse();
  const supplementRequest = status === "NEEDS_SUPPLEMENT" ? history.find((event) => event.toStatus === "NEEDS_SUPPLEMENT") : null;
  const can = (action) => application.availableActions.includes(action);
  const offered = recruitmentResult?.outcome === "PASS";

  return <>
    <div className="job-detail__head application-head">
      <span className="job-mark" aria-hidden="true">{companyInitials(job.company.name)}</span>
      <div><h2>{job.title}</h2><p>{job.company.name}, nộp ngày {formatDate(application.submittedAt)}</p></div>
      <StatusTag status={status} className="application-status" />
    </div>

    {status === "NEEDS_SUPPLEMENT" && <section className="application-callout">
      <h3><Warning size={20} />UIT cần bạn bổ sung hồ sơ</h3>
      {supplementRequest?.note && <p>{supplementRequest.note}</p>}
      {supplementRequest && <dl>
        <div><dt>Cần nộp</dt><dd>{(supplementRequest.metadata?.requiredDocumentTypes || []).map((type) => documentTypeLabels[type] || type).join(", ") || "Xem ghi chú của UIT"}</dd></div>
        <div><dt>Hạn nộp</dt><dd>{formatDate(supplementRequest.metadata?.dueAt)}</dd></div>
      </dl>}
      {can("RESUBMIT") && <footer><button type="button" className="primary-button" onClick={() => openDialog("supplement")}>Chọn tài liệu</button></footer>}
    </section>}

    {status === "OFFER_PENDING_STUDENT" && <section className="application-callout good">
      <h3><Briefcase size={20} />Bạn được mời nhận việc</h3>
      <p>{job.company.name} đang chờ câu trả lời của bạn. Nhận lời xong, UIT sẽ xác nhận nơi thực tập.</p>
      {offered && <OfferFacts application={application} />}
      <footer><button type="button" className="primary-button" onClick={() => openDialog("accept")}>Nhận lời mời</button><button type="button" className="secondary-button" onClick={() => openDialog("decline")}>Từ chối</button></footer>
    </section>}

    {applicationStatusNotes[status] && <div className={`application-note ${applicationTone(status)}`}>
      <p>{applicationStatusNotes[status]}</p>
      {status === "INTERVIEW_INVITED" && <button type="button" className="secondary-button" onClick={() => navigate("interviews")}>Xem lịch phỏng vấn</button>}
    </div>}

    <section><h3>Tiến trình</h3><Progress application={application} /></section>

    {offered && status !== "OFFER_PENDING_STUDENT" && <section className="application-offer"><h3>Lời mời nhận việc</h3><OfferFacts application={application} /></section>}
    {status === "HIRED" && <InternshipEvaluationPanel role="student" applicationId={application.id} />}

    <section><h3>Hồ sơ đã nộp</h3>{application.documents.length
      ? <ul className="application-files">{application.documents.map((document) => <li key={document.id}><FileText size={20} /><div><strong>{document.fileName}</strong><small>{documentTypeLabels[document.documentType] || documentTypeLabels.OTHER}, {formatBytes(document.fileSizeBytes)}</small></div></li>)}</ul>
      : <p>Đơn này không có tài liệu nào.</p>}</section>

    <section><h3>Lịch sử xử lý</h3><ol className="application-history">{history.map((event, index) => {
      const { label, actor } = describeEvent(event, job.company.name);
      return <li key={`${event.createdAt}-${index}`}><strong>{label}</strong><small>{formatDate(event.createdAt)}{actor && `, ${actor}`}</small>{event.note && <p>{event.note}</p>}</li>;
    })}</ol></section>

    {can("WITHDRAW") && <div className="application-leave"><p>Không muốn ứng tuyển vị trí này nữa? Bạn có thể rút đơn.</p><button type="button" className="secondary-button danger" onClick={() => openDialog("withdraw")}>Rút đơn</button></div>}
    {can("CANCEL_INTERVIEW") && <div className="application-leave"><p>Không thể tham gia phỏng vấn? Hủy tham gia cũng sẽ rút đơn này.</p><button type="button" className="secondary-button danger" onClick={() => openDialog("cancel-interview")}>Hủy tham gia</button></div>}
  </>;
}

export function ApplicationsScreen({ navigate, user, onLogout, targetApplicationId = null }) {
  const { authorizedRequest } = useAuth();
  const [items, setItems] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false); // only matters on narrow screens
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadVersion, setReloadVersion] = useState(0);
  const [dialog, setDialog] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    authorizedRequest("/applications?page=1&pageSize=100").then(({ data }) => {
      if (!active) return;
      setItems(data);
      setLoadError("");
      if (data.some((application) => application.id === targetApplicationId)) {
        setSelectedId(targetApplicationId);
        setDetailOpen(true);
      }
    }).catch((error) => { if (active) setLoadError(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [authorizedRequest, targetApplicationId, reloadVersion]);

  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => setMessage(""), 6000);
    return () => clearTimeout(timer);
  }, [message]);

  const groups = useMemo(() => groupApplications(filterStudentApplications(items, query, statusFilter)), [items, query, statusFilter]);
  const selected = resolveVisibleSelection(groups.flatMap((group) => group.items), selectedId);
  const usedStatuses = Object.keys(applicationStatusLabels).filter((status) => status === statusFilter || items.some((item) => item.status === status));

  const select = (application) => {
    setSelectedId(application.id);
    setDetailOpen(true);
  };
  const finish = (updated, text) => {
    setItems((current) => current.map((application) => application.id === updated.id ? updated : application));
    setSelectedId(updated.id); // the application may move to another group
    setDialog("");
    setMessage(text);
  };
  const dialogProps = { application: selected, onClose: () => setDialog(""), onDone: finish };

  return <WorkspaceShell role="student" route="applications" navigate={navigate} title="Đơn ứng tuyển" description="Xem đơn đang ở bước nào và việc bạn cần làm." user={user} onLogout={onLogout}>
    <div className="jobs-screen applications">
      {message && <div className="toast" role="status"><CheckCircle weight="fill" />{message}</div>}
      {loading ? <div className="jobs-card portal-loading" role="status"><CircleNotch className="spin" size={22} />Đang tải đơn ứng tuyển...</div>
        : loadError ? <div className="portal-error" role="alert"><Warning size={21} /><span>{loadError}</span><button type="button" className="secondary-button" onClick={() => setReloadVersion((value) => value + 1)}>Thử lại</button></div>
          : !items.length ? <div className="jobs-card empty-state"><strong>Bạn chưa có đơn ứng tuyển</strong><span>Hãy chọn một cơ hội phù hợp để bắt đầu.</span><button type="button" className="primary-button" onClick={() => navigate("jobs")}>Xem việc làm</button></div>
            : <>
              <div className="jobs-search" role="search">
                <label><MagnifyingGlass size={20} /><input type="search" aria-label="Tìm đơn ứng tuyển" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm vị trí hoặc công ty" /></label>
                <select aria-label="Lọc theo trạng thái" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="">Tất cả trạng thái</option>{usedStatuses.map((status) => <option key={status} value={status}>{applicationStatusLabels[status]}</option>)}</select>
              </div>
              {!selected ? <div className="jobs-card empty-state"><strong>Không có đơn khớp bộ lọc</strong><span>Đổi từ khóa hoặc trạng thái để xem các đơn khác.</span><button type="button" className="secondary-button" onClick={() => { setQuery(""); setStatusFilter(""); }}>Xóa bộ lọc</button></div>
                : <div className="jobs-columns">
                  <div className="jobs-column">{groups.map((group) => <section className="jobs-card" key={group.key} aria-label={group.label}>
                    <header><h2>{group.label}</h2><span>{group.items.length} đơn</span></header>
                    <ul>{group.items.map((application) => <li key={application.id}><button type="button" className={`job-row application-row ${application.id === selected.id ? "selected" : ""}`} aria-pressed={application.id === selected.id} onClick={() => select(application)}>
                      <span className="job-mark" aria-hidden="true">{companyInitials(application.job.company.name)}</span>
                      <span className="job-row__main"><strong>{application.job.title}</strong><small>{application.job.company.name}</small><span className="application-row__meta"><StatusTag status={application.status} /><time dateTime={application.submittedAt}>Nộp {formatDate(application.submittedAt)}</time></span></span>
                    </button></li>)}</ul>
                  </section>)}</div>
                  <aside className={`job-detail application-detail ${detailOpen ? "open" : ""}`} aria-label="Chi tiết đơn" key={selected.id}>
                    <button type="button" className="job-detail__close" onClick={() => setDetailOpen(false)}><ArrowLeft size={20} />Danh sách đơn</button>
                    <ApplicationDetail application={selected} navigate={navigate} openDialog={(name) => { setMessage(""); setDialog(name); }} />
                  </aside>
                </div>}
            </>}
      {selected && dialog === "supplement" && <SupplementDialog {...dialogProps} request={selected.timeline.findLast((event) => event.toStatus === "NEEDS_SUPPLEMENT")} />}
      {selected && dialog === "withdraw" && <WithdrawDialog {...dialogProps} />}
      {selected && dialog === "cancel-interview" && <WithdrawDialog {...dialogProps} interview />}
      {selected && dialog === "accept" && <OfferDialog {...dialogProps} />}
      {selected && dialog === "decline" && <OfferDialog {...dialogProps} decline />}
    </div>
  </WorkspaceShell>;
}
