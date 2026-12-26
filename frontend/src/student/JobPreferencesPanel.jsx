import { useEffect, useRef, useState } from "react";
import { Check, CheckCircle, CircleNotch, MagnifyingGlass, Plus, Warning, X } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { opportunityLabels } from "./labels.js";
import { ProfileTips } from "./ProfileTips.jsx";

const maxSkills = 30;
const maxCategories = 10;
const opportunityOptions = ["INTERNSHIP", "FRESHER", "FULL_TIME", "PART_TIME"].map((id) => ({ id, name: opportunityLabels[id] }));

const toForm = (preferences) => ({
  skillIds: preferences.skills.map((item) => item.id),
  categoryIds: preferences.categories.map((item) => item.id),
  opportunityTypes: preferences.opportunityTypes,
});

/** The chosen skills, and a search box whose list opens on focus and stays open until it is hidden. */
function SkillPicker({ options, value, disabled, onChange }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const input = useRef(null);
  const full = value.length >= maxSkills;
  const needle = query.trim().toLocaleLowerCase("vi");
  const found = options.filter((option) => !value.includes(option.id) && option.name.toLocaleLowerCase("vi").includes(needle));
  const add = (id) => {
    if (full) return;
    onChange([...value, id]);
    setQuery("");
    input.current?.focus();
  };

  return <fieldset disabled={disabled}>
    <legend>Kỹ năng của bạn</legend>
    <p>Đã chọn {value.length} trên tối đa {maxSkills}.{value.length > 0 && " Bấm vào kỹ năng để bỏ."}</p>
    {value.length > 0 && <div className="profile-chips">{options.filter((option) => value.includes(option.id)).map((option) => <button key={option.id} type="button" className="selected" aria-label={`Bỏ ${option.name}`}
      onClick={() => onChange(value.filter((id) => id !== option.id))}>{option.name}<X size={16} /></button>)}</div>}
    <label className="profile-skill-search"><MagnifyingGlass size={20} /><input ref={input} type="search" aria-label="Tìm kỹ năng để thêm" placeholder="Tìm kỹ năng để thêm" value={query}
      onFocus={() => setOpen(true)} onChange={(event) => { setQuery(event.target.value); setOpen(true); }}
      onKeyDown={(event) => {
        if (event.key === "Enter") { event.preventDefault(); if (needle && found[0]) add(found[0].id); }
        if (event.key === "Escape") setOpen(false);
      }} /></label>
    {open && <div className="profile-skill-results">
      {full
        ? <p role="status">Bạn đã chọn đủ {maxSkills} kỹ năng.</p>
        : found.length
          ? <div className="profile-chips">{found.map((option) => <button key={option.id} type="button" aria-label={`Thêm ${option.name}`} onClick={() => add(option.id)}><Plus size={16} />{option.name}</button>)}</div>
          : <p role="status">Không có kỹ năng nào khớp.</p>}
      <button type="button" className="link-button" onClick={() => { setOpen(false); setQuery(""); }}>Ẩn danh sách</button>
    </div>}
  </fieldset>;
}

function ToggleGroup({ label, hint, options, value, max = Infinity, disabled, onChange }) {
  return <fieldset disabled={disabled}>
    <legend>{label}</legend>
    <p>{hint}</p>
    <div className="profile-chips">{options.map((option) => {
      const on = value.includes(option.id);
      return <button key={option.id} type="button" aria-pressed={on} className={on ? "selected" : ""} disabled={!on && value.length >= max}
        onClick={() => onChange(on ? value.filter((id) => id !== option.id) : [...value, option.id])}>{on && <Check size={16} weight="bold" />}{option.name}</button>;
    })}</div>
  </fieldset>;
}

/** Skills and interests used to rank jobs for the student. */
export function JobPreferencesPanel() {
  const { authorizedRequest } = useAuth();
  const [options, setOptions] = useState(null);
  const [form, setForm] = useState(null);
  const [savedForm, setSavedForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let ignore = false;
    setError("");
    Promise.all([authorizedRequest("/taxonomy/options"), authorizedRequest("/students/me/job-preferences")])
      .then(([optionResponse, preferenceResponse]) => {
        if (ignore) return;
        setOptions(optionResponse.data);
        setForm(toForm(preferenceResponse.data));
        setSavedForm(toForm(preferenceResponse.data));
      })
      .catch((requestError) => { if (!ignore) setError(requestError?.message || "Không tải được kỹ năng."); });
    return () => { ignore = true; };
  }, [authorizedRequest, reload]);

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  // Order does not matter: taking a skill out and putting it back is not a change.
  const signature = (value) => JSON.stringify(value && Object.values(value).map((ids) => [...ids].sort()));
  const dirty = signature(form) !== signature(savedForm);

  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await authorizedRequest("/students/me/job-preferences", { method: "PUT", body: JSON.stringify(form) });
      setForm(toForm(response.data));
      setSavedForm(toForm(response.data));
    } catch (requestError) {
      setError(requestError?.message || "Không lưu được kỹ năng.");
    } finally {
      setBusy(false);
    }
  };

  return <section className="jobs-card profile-preferences">
    <header><div><h2>Kỹ năng và mong muốn</h2><p>Dùng để gợi ý việc phù hợp cho riêng bạn. Doanh nghiệp không nhìn thấy.</p></div></header>
    {!form ? error
      ? <div className="portal-error" role="alert"><Warning />{error}<button type="button" className="secondary-button" onClick={() => setReload((value) => value + 1)}>Thử lại</button></div>
      : <div className="portal-loading" role="status"><CircleNotch className="spin" />Đang tải kỹ năng...</div>
      : <>
        <div className="profile-preferences__body">
          <SkillPicker options={options.skills} value={form.skillIds} disabled={busy} onChange={(value) => update("skillIds", value)} />
          <ProfileTips savedKey={signature(savedForm)} skillIds={form.skillIds} disabled={busy || form.skillIds.length >= maxSkills} onAdd={(id) => update("skillIds", [...form.skillIds, id])} />
          <ToggleGroup label="Nhóm ngành quan tâm" hint="Để trống nếu chưa xác định." options={options.categories} value={form.categoryIds} max={maxCategories} disabled={busy} onChange={(value) => update("categoryIds", value)} />
          <ToggleGroup label="Loại việc mong muốn" hint="Để trống nếu loại nào cũng được." options={opportunityOptions} value={form.opportunityTypes} disabled={busy} onChange={(value) => update("opportunityTypes", value)} />
          {error && <p className="student-alert" role="alert"><Warning size={20} /><span>{error}</span></p>}
        </div>
        <footer>
          <span role="status" className={dirty ? "dirty" : ""}>{dirty ? "Có thay đổi chưa lưu" : savedForm.skillIds.length ? <><CheckCircle size={18} weight="fill" />Đã lưu</> : "Chọn ít nhất một kỹ năng để nhận gợi ý"}</span>
          <button type="button" className="primary-button" disabled={busy || !dirty} onClick={() => void save()}>{busy && <CircleNotch className="spin" size={18} />}Lưu thay đổi</button>
        </footer>
      </>}
  </section>;
}
