import { useEffect, useId, useRef, useState } from "react";
import { CircleNotch } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { TagPicker } from "../shared/TagPicker.jsx";
import { TagSuggestions } from "../shared/TagSuggestions.jsx";
import { DialogError } from "../student/Dialog.jsx";
import { opportunityLabels, workModeLabels } from "../student/labels.js";
import { JobDraftReview } from "./JobDraftReview.jsx";
import { emptyJobForm, jobFormErrors } from "./job-post-view.js";
import "../student/internship.css";
import "./job-posts.css";

/** A labelled control; `children` receives the props that tie the label and the error to it. */
function Field({ label, error, children }) {
  const id = useId();
  return <div className="post-field">
    <label htmlFor={id}>{label}</label>
    {children({ id, "aria-invalid": Boolean(error), "aria-describedby": error ? `${id}-error` : undefined })}
    {error && <small id={`${id}-error`}>{error}</small>}
  </div>;
}

/**
 * Create or edit a post. `dirtyRef` tells the portal whether leaving would lose text.
 * `onDone(jobId, message)` runs after a successful save.
 */
export function JobPostEditor({ job = null, dirtyRef, onDone }) {
  const { authorizedRequest } = useAuth();
  const [form, setForm] = useState(() => emptyJobForm(job));
  const [baseline, setBaseline] = useState(() => JSON.stringify(emptyJobForm(job)));
  const [saved, setSaved] = useState(job); // the post as last stored, so a retry updates it instead of creating another one
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [options, setOptions] = useState({ skills: [], categories: [] });
  const [optionsError, setOptionsError] = useState("");
  const [tags, setTags] = useState({ result: null, busy: false, error: "" });
  const [submitKey] = useState(() => crypto.randomUUID());
  const formRef = useRef(null);

  const errors = showErrors ? jobFormErrors(form) : {};
  const dirty = JSON.stringify(form) !== baseline;
  useEffect(() => {
    dirtyRef.current = dirty;
    if (!dirty) return undefined;
    const warn = (event) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => { dirtyRef.current = false; window.removeEventListener("beforeunload", warn); };
  }, [dirty, dirtyRef]);

  useEffect(() => {
    let active = true;
    authorizedRequest("/taxonomy/options")
      .then((response) => { if (active) setOptions(response.data); })
      .catch((requestError) => { if (active) setOptionsError(requestError.message); });
    return () => { active = false; };
  }, [authorizedRequest]);

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const input = (key) => ({ value: form[key], disabled: Boolean(busy), onChange: (event) => update(key, event.target.value) });
  const addTag = (key, id) => setForm((current) => current[key].includes(id) ? current : { ...current, [key]: [...current[key], id] });

  const suggestTags = async () => {
    setTags((current) => ({ ...current, busy: true, error: "" }));
    try {
      const response = await authorizedRequest("/companies/me/jobs/tag-suggestions", { method: "POST",
        body: JSON.stringify({ title: form.title.trim() || "Tin tuyển dụng", description: form.description, requirements: form.requirements }) });
      setTags({ result: response.data, busy: false, error: "" });
    } catch (requestError) {
      setTags((current) => ({ ...current, busy: false, error: requestError.message }));
    }
  };

  const save = async (submit) => {
    if (busy) return;
    setError("");
    if (Object.keys(jobFormErrors(form)).length) {
      setShowErrors(true);
      requestAnimationFrame(() => formRef.current?.querySelector('[aria-invalid="true"]')?.focus());
      return;
    }
    setBusy(submit ? "submit" : "draft");
    try {
      const response = await authorizedRequest(saved ? `/companies/me/jobs/${saved.id}` : "/companies/me/jobs", {
        method: saved ? "PATCH" : "POST",
        body: JSON.stringify({ ...form, positions: Number(form.positions), benefits: form.benefits.trim() || null, ...(saved ? { expectedVersion: saved.version } : {}) }),
      });
      setSaved(response.data);
      setBaseline(JSON.stringify(form));
      if (submit) await authorizedRequest(`/companies/me/jobs/${response.data.id}/submit`, { method: "POST", headers: { "Idempotency-Key": submitKey } });
      dirtyRef.current = false;
      onDone(response.data.id, submit ? "Đã gửi tin cho UIT duyệt." : "Đã lưu bản nháp.");
    } catch (requestError) {
      setError(requestError.message);
      setBusy("");
    }
  };

  const hasText = (form.description + form.requirements).trim().length >= 30;
  return <div className="job-editor" ref={formRef}>
    {job?.status === "REVISION_REQUIRED" && job.latestReview?.note && <section className="post-revision"><h2>UIT cần bạn sửa</h2><p>{job.latestReview.note}</p></section>}
    <div className="job-editor__columns">
      <div className="job-editor__main">
        <section className="post-card"><h2>Thông tin cơ bản</h2>
          <Field label="Tên vị trí" error={errors.title}>{(props) => <input {...props} {...input("title")} maxLength={180} placeholder="Ví dụ: Thực tập sinh Backend" />}</Field>
          <div className="post-pair">
            <Field label="Loại cơ hội">{(props) => <select {...props} {...input("opportunityType")}>{["INTERNSHIP", "FRESHER", "FULL_TIME", "PART_TIME"].map((key) => <option key={key} value={key}>{opportunityLabels[key]}</option>)}</select>}</Field>
            <Field label="Hình thức làm việc">{(props) => <select {...props} {...input("workMode")}>{["ONSITE", "HYBRID", "REMOTE"].map((key) => <option key={key} value={key}>{workModeLabels[key]}</option>)}</select>}</Field>
          </div>
          <Field label="Địa điểm" error={errors.location}>{(props) => <input {...props} {...input("location")} maxLength={255} placeholder="Quận, thành phố hoặc địa chỉ làm việc" />}</Field>
          <div className="post-pair">
            <Field label="Số lượng tuyển" error={errors.positions}>{(props) => <input {...props} {...input("positions")} type="number" min="1" max="1000" />}</Field>
            <Field label="Hạn ứng tuyển" error={errors.deadline}>{(props) => <input {...props} {...input("deadline")} type="date" />}</Field>
          </div>
        </section>
        <section className="post-card"><h2>Nội dung tin</h2>
          <Field label="Mô tả công việc" error={errors.description}>{(props) => <textarea {...props} {...input("description")} rows={6} maxLength={20000} placeholder="Nhiệm vụ, phạm vi công việc và cách phối hợp" />}</Field>
          <Field label="Yêu cầu ứng viên" error={errors.requirements}>{(props) => <textarea {...props} {...input("requirements")} rows={5} maxLength={20000} placeholder="Kiến thức, kỹ năng, thời gian có thể làm việc" />}</Field>
          <Field label="Quyền lợi (không bắt buộc)">{(props) => <textarea {...props} {...input("benefits")} rows={3} maxLength={10000} placeholder="Phụ cấp, người hướng dẫn, cơ hội phát triển" />}</Field>
        </section>
        <section className="post-card"><h2>Kỹ năng và nhóm ngành</h2>
          {optionsError ? <DialogError>Chưa tải được danh mục kỹ năng: {optionsError}</DialogError> : <>
            <TagSuggestions {...tags} canRun={hasText} onRun={() => void suggestTags()} skillIds={form.skillIds} categoryIds={form.categoryIds} onAddSkill={(id) => addTag("skillIds", id)} onAddCategory={(id) => addTag("categoryIds", id)} />
            <TagPicker label="Kỹ năng yêu cầu" hint="Dùng để gợi ý tin cho sinh viên phù hợp, tối đa 20 mục." options={options.skills} value={form.skillIds} max={20} disabled={Boolean(busy)} onChange={(value) => update("skillIds", value)} />
            <TagPicker label="Nhóm ngành" hint="Tối đa 5 mục." options={options.categories} value={form.categoryIds} max={5} disabled={Boolean(busy)} onChange={(value) => update("categoryIds", value)} />
          </>}
        </section>
        <footer className="job-editor__bar">
          <DialogError>{error}</DialogError>
          {!error && Object.keys(errors).length > 0 && <DialogError>Còn {Object.keys(errors).length} mục cần sửa.</DialogError>}
          <button type="button" className="secondary-button" disabled={Boolean(busy)} onClick={() => void save(false)}>{busy === "draft" && <CircleNotch className="spin" size={18} />}Lưu bản nháp</button>
          <button type="button" className="primary-button" disabled={Boolean(busy)} onClick={() => void save(true)}>{busy === "submit" && <CircleNotch className="spin" size={18} />}Gửi UIT duyệt</button>
        </footer>
      </div>
      <JobDraftReview form={form} jobId={saved?.id} hasText={hasText} onApply={update} />
    </div>
  </div>;
}
