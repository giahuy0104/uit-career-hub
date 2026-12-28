import { useEffect, useRef, useState } from "react";
import { CheckCircle, CircleNotch, Warning } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { FormField } from "../company/FormField.jsx";
import { Dialog, DialogActions, DialogError } from "../student/Dialog.jsx";
import { formatDate } from "../student/labels.js";
import { FormDialog, useSend } from "./FormDialog.jsx";
import { aiTotals, featureDetails, featureLine, groupFeatures, howItRuns, limitErrors, usesGemini } from "./ai-settings-view.js";
import "../student/jobs.css";
import "../student/applications.css";
import "../student/internship.css";
import "./ai-settings.css";

const settingsPath = "/uit/ai/settings";
const put = (body) => ({ method: "PUT", body: JSON.stringify(body) });

function Switch({ label, on, busy, disabled, onChange }) {
  return <button type="button" className="ai-toggle" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={onChange}>
    <i aria-hidden="true" />{busy ? <CircleNotch className="spin" size={18} aria-label="Đang lưu" /> : <span>{on ? "Bật" : "Tắt"}</span>}
  </button>;
}

function Details({ row, days }) {
  return <>
    <p>{row.does} {howItRuns(row)}</p>
    {featureDetails(row, days).map(({ title, facts, note }) => <section className="ai-facts" key={title}>
      <h3>{title}</h3>
      <dl>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {note && <p>{note}</p>}
    </section>)}
  </>;
}

/** What one feature does and how it is doing; features that call Gemini can also get their own daily limit. */
function FeatureDialog({ row, data, onClose, onSaved }) {
  const sending = useSend(onSaved);
  if (!usesGemini(row)) return <Dialog title={row.name} onClose={onClose}>
    <Details row={row} days={data.usageWindowDays} />
    <footer><button type="button" className="primary-button" onClick={onClose}>Đóng</button></footer>
  </Dialog>;
  const general = data.dailyLimitPerUser > 0 ? `Để trống nếu chỉ áp dụng hạn mức chung ${data.dailyLimitPerUser} lượt.` : "Để trống nếu không giới hạn.";
  return <FormDialog title={row.name} className="ai-form" initial={{ limit: String(row.dailyLimitPerUser ?? "") }} check={limitErrors} confirm="Lưu hạn mức" sending={sending} onClose={onClose} onReload={onClose}
    onSubmit={({ limit }) => void sending.send(`/uit/ai/features/${row.feature}`, put({ enabled: row.enabled, dailyLimitPerUser: limit === "" ? null : Number(limit) }))}>
    {({ form, errors, busy, onChange }) => <>
      <Details row={row} days={data.usageWindowDays} />
      <FormField label="Hạn mức riêng mỗi người trong ngày" error={errors.limit} hint={general}>{(props) =>
        <input {...props} inputMode="numeric" maxLength={4} autoComplete="off" value={form.limit} disabled={busy} onChange={(event) => onChange("limit", event.target.value.trim())} />}</FormField>
    </>}
  </FormDialog>;
}

function TurnOffDialog({ count, onClose, onDone }) {
  const { busy, error, send } = useSend(onDone);
  return <Dialog title="Tắt trợ lý AI?" busy={busy} onClose={onClose}>
    <p>Cả {count} chức năng AI sẽ dừng với mọi người dùng, kể cả xếp hạng việc làm và cảnh báo sớm thực tập.</p>
    <p>Các bước nộp hồ sơ, duyệt và thực tập vẫn chạy bình thường. Bật lại lúc nào cũng được, cài đặt từng chức năng được giữ nguyên.</p>
    <DialogError>{error?.message}</DialogError>
    <DialogActions busy={busy} cancel="Hủy" confirm="Tắt trợ lý AI" onCancel={onClose} onConfirm={() => void send(settingsPath, put({ enabled: false }))} />
  </Dialog>;
}

function StatusCard({ data, error, busy, saving, onToggle }) {
  const gemini = data.features.filter(usesGemini).length;
  const text = !data.enabled ? `Cả ${data.features.length} chức năng đều dừng. Nộp hồ sơ, duyệt và thực tập vẫn chạy bình thường, cài đặt từng chức năng được giữ nguyên.`
    : data.configured ? "Sinh viên, doanh nghiệp và UIT đang dùng được các chức năng bên dưới."
      : `Hiện chỉ dùng được ${data.features.length - gemini} chức năng chạy ngay trên máy chủ của trường.`;
  return <section className="jobs-card ai-status" aria-label="Trạng thái">
    <div><div><h2>Trợ lý AI đang {data.enabled ? "bật" : "tắt"}</h2><p>{text}</p></div>
      <Switch label="Trợ lý AI" on={data.enabled} busy={saving} disabled={busy} onChange={onToggle} /></div>
    <DialogError>{error}</DialogError>
    {!data.configured && <p className="ai-warning"><strong>Máy chủ chưa có khóa Gemini.</strong> {gemini} chức năng dùng Gemini chưa trả lời được. Người quản trị máy chủ cần thêm khóa GEMINI_API_KEY rồi khởi động lại.</p>}
    <dl>
      <div><dt>Mô hình</dt><dd>{data.model}</dd></div>
      <div><dt>Hạn mức chung</dt><dd>{data.dailyLimitPerUser > 0 ? `${data.dailyLimitPerUser} lượt mỗi người trong ngày` : "Không giới hạn"}</dd></div>
      {data.updatedAt && <div><dt>Thay đổi gần nhất</dt><dd>{[data.updatedBy, formatDate(data.updatedAt)].filter(Boolean).join(", ")}</dd></div>}
    </dl>
  </section>;
}

/** UIT: the switch for every AI feature, their own switches and limits, and how much they are used. */
export function AiSettingsScreen() {
  const { authorizedRequest } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null); // { key, message }, shown next to the switch that failed
  const [saving, setSaving] = useState(""); // the switch being saved: a feature, or "all"
  const [tab, setTab] = useState("student");
  const [open, setOpen] = useState(null); // a feature, or "off" for the question before turning everything off
  const [toast, setToast] = useState("");
  const tabs = useRef(null);

  const request = async (path, options, key) => {
    setSaving(key);
    setError(null);
    try {
      setData((await authorizedRequest(path, options)).data);
    } catch (requestError) {
      setError({ key, message: requestError.message });
    } finally {
      setSaving("");
    }
  };
  useEffect(() => { void request(settingsPath, undefined, ""); }, []);
  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(""), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  if (!data) return <div className="jobs-screen applications ai-screen">{error
    ? <div className="portal-error" role="alert"><Warning size={21} /><span>{error.message}</span><button type="button" className="secondary-button" onClick={() => void request(settingsPath, undefined, "")}>Thử lại</button></div>
    : <div className="jobs-card portal-loading" role="status"><CircleNotch className="spin" size={22} />Đang tải cài đặt AI...</div>}</div>;

  const totals = aiTotals(data);
  const groups = groupFeatures(data.features);
  const rows = groups.find(({ key }) => key === tab).rows;
  const row = groups.flatMap((group) => group.rows).find(({ feature }) => feature === open);
  const saved = (message) => (next) => { setData(next); setOpen(null); setToast(message); };
  const moveTab = (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = groups[(groups.findIndex(({ key }) => key === tab) + step + groups.length) % groups.length].key;
    setTab(next);
    tabs.current.querySelector(`[data-tab="${next}"]`).focus();
  };

  return <div className="jobs-screen applications ai-screen">
    <StatusCard data={data} error={error?.key === "all" && error.message} busy={Boolean(saving)} saving={saving === "all"} onToggle={() => data.enabled ? setOpen("off") : void request(settingsPath, put({ enabled: true }), "all")} />
    <dl className="jobs-card ai-totals">
      {[[`Lượt dùng trong ${data.usageWindowDays} ngày`, totals.total], ["Lượt trả lời được", totals.answered], ["Thời gian trả lời", totals.time], ["Đánh giá hữu ích", totals.helpful]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
    <div className="internship-tabs" role="tablist" aria-label="Người dùng chức năng" ref={tabs} onKeyDown={moveTab}>{groups.map(({ key, label, rows: { length } }) =>
      <button key={key} type="button" role="tab" data-tab={key} id={`ai-tab-${key}`} aria-controls="ai-panel" aria-selected={tab === key} tabIndex={tab === key ? 0 : -1} onClick={() => setTab(key)}>{label} ({length})</button>)}</div>
    <section className="jobs-card" role="tabpanel" id="ai-panel" aria-labelledby={`ai-tab-${tab}`}>
      <ul className={`ai-features ${data.enabled ? "" : "stopped"}`}>{rows.map((item) => <li key={item.feature}>
        <div><strong>{item.name}</strong>{item.does && <p>{item.does}</p>}{featureLine(item) && <small>{featureLine(item)}</small>}</div>
        <div><button type="button" className="secondary-button" aria-label={`Chi tiết ${item.name}`} onClick={() => setOpen(item.feature)}>Chi tiết</button>
          <Switch label={item.name} on={item.enabled} busy={saving === item.feature} disabled={Boolean(saving)}
            onChange={() => void request(`/uit/ai/features/${item.feature}`, put({ enabled: !item.enabled, dailyLimitPerUser: item.dailyLimitPerUser }), item.feature)} /></div>
        <DialogError>{error?.key === item.feature && error.message}</DialogError>
      </li>)}</ul>
    </section>
    <p className="ai-privacy">Mỗi lượt gọi AI chỉ ghi thời gian, người dùng, chức năng, thời gian trả lời và số token. Hệ thống không lưu nội dung đã gửi cho AI.</p>
    {row && <FeatureDialog key={open} row={row} data={data} onClose={() => setOpen(null)} onSaved={saved(`Đã lưu hạn mức của ${row.name}.`)} />}
    {open === "off" && <TurnOffDialog count={data.features.length} onClose={() => setOpen(null)} onDone={saved("Đã tắt trợ lý AI.")} />}
    {toast && <div className="toast" role="status"><CheckCircle weight="fill" />{toast}</div>}
  </div>;
}
