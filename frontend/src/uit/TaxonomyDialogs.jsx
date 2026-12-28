import { useState } from "react";

import { FormField } from "../company/FormField.jsx";
import { Dialog, DialogActions, DialogError } from "../student/Dialog.jsx";
import { FormDialog, StaleActions, post, useSend } from "./FormDialog.jsx";
import { suggestKey, takenTaxonomyField, taxonomyErrors, taxonomyKinds, taxonomyPayload } from "./taxonomy-view.js";

const endpoint = "/uit/taxonomy";

function NameField({ kind, form, errors, busy, onChange }) {
  return <FormField label="Tên hiển thị" error={errors.name}>
    {(props) => <input {...props} name="name" value={form.name} maxLength={120} placeholder={taxonomyKinds[kind].namePlaceholder} autoComplete="off" disabled={busy} onChange={(event) => onChange(event.target.value)} />}
  </FormField>;
}

const empty = { name: "", key: "" };
export function CreateTaxonomyDialog({ kind, onClose, onReload, onDone }) {
  const { noun, keyLabel, maxKey } = taxonomyKinds[kind];
  const sending = useSend((item) => onDone(item, `Đã thêm ${noun} ${item.name}.`), takenTaxonomyField);
  return <FormDialog title={`Thêm ${noun}`} initial={empty} check={(form) => taxonomyErrors(kind, form)} confirm={`Thêm ${noun}`} sending={sending} onClose={onClose} onReload={onReload}
    onSubmit={(form) => sending.send(`${endpoint}/${kind}`, post(taxonomyPayload(kind, form)))}>
    {({ form, errors, busy, onChange }) => <>
      <p>{kind === "skills" ? "Kỹ năng mới dùng được ngay cho tin tuyển dụng và hồ sơ sinh viên." : "Nhóm ngành mới dùng được ngay cho tin tuyển dụng."}</p>
      <NameField {...{ kind, form, errors, busy }} onChange={(name) => {
        if (form.key === suggestKey(kind, form.name)) onChange("key", suggestKey(kind, name)); // until UIT types its own code
        onChange("name", name);
      }} />
      <FormField label={keyLabel} error={errors.key} hint="Tự điền theo tên. Không đổi được sau khi tạo.">
        {(props) => <input {...props} name="key" value={form.key} maxLength={maxKey} autoComplete="off" autoCapitalize="none" spellCheck={false} disabled={busy} onChange={(event) => onChange("key", event.target.value)} />}
      </FormField>
    </>}
  </FormDialog>;
}

export function RenameTaxonomyDialog({ kind, item, onClose, onReload, onDone }) {
  const { noun, key } = taxonomyKinds[kind];
  const sending = useSend((next) => onDone(next, `Đã đổi tên thành ${next.name}.`), takenTaxonomyField);
  const [initial] = useState({ name: item.name });
  const save = ({ name }) => name.trim() === item.name ? onClose() : sending.send(`${endpoint}/${kind}/${item.id}`, { method: "PATCH", body: JSON.stringify({ name: name.trim(), expectedVersion: item.version }) });
  return <FormDialog title={`Đổi tên ${noun}`} initial={initial} check={(form) => taxonomyErrors(kind, form, true)} confirm="Lưu tên mới" sending={sending} onClose={onClose} onReload={onReload} onSubmit={save}>
    {({ form, errors, busy, onChange }) => <>
      <p>Tên mới hiện ở mọi tin đang dùng {noun} này. Mã <strong>{item[key]}</strong> giữ nguyên.</p>
      <NameField {...{ kind, form, errors, busy }} onChange={(name) => onChange("name", name)} />
    </>}
  </FormDialog>;
}

/** Stops or restores one item. An item that open posts still use cannot be stopped, so that only explains why. */
export function TaxonomyStateDialog({ kind, item, reason: suggested = "", onClose, onReload, onDone }) {
  const { noun } = taxonomyKinds[kind];
  const restore = item.status === "INACTIVE";
  const { busy, error, stale, send } = useSend((next) => onDone(next, restore ? `Đã dùng lại ${next.name}.` : `Đã ngừng dùng ${next.name}.`));
  const [reason, setReason] = useState(suggested);
  const [invalid, setInvalid] = useState(false);
  if (!restore && item.openJobCount > 0) return <Dialog title={`Chưa ngừng dùng ${item.name} được`} onClose={onClose}>
    <p>Còn <strong>{item.openJobCount} tin chưa kết thúc</strong> đang dùng {noun} này. Bạn có thể ngừng dùng sau khi các tin đó đóng.</p>
    <footer><button type="button" className="primary-button" onClick={onClose}>Đã hiểu</button></footer>
  </Dialog>;
  const submit = () => {
    if (reason.trim().length < 5) return setInvalid(true);
    send(`${endpoint}/${kind}/${item.id}/${restore ? "reactivate" : "archive"}`, post({ expectedVersion: item.version, reason: reason.trim() }));
  };
  const where = kind === "skills" ? "Tin mới và hồ sơ sinh viên" : "Tin mới";
  return <Dialog title={`${restore ? "Dùng lại" : "Ngừng dùng"} ${item.name}?`} busy={busy} onClose={stale ? onReload : onClose}>
    <p>{restore ? `${where} sẽ chọn lại được ${noun} này.` : `${where} sẽ không chọn được ${noun} này nữa. Dữ liệu cũ vẫn giữ nguyên, bạn có thể dùng lại sau.`}</p>
    <FormField label="Lý do" error={invalid && "Nhập lý do ít nhất 5 ký tự."} hint="Lưu trong nhật ký hệ thống.">
      {(props) => <textarea {...props} rows={3} maxLength={500} value={reason} disabled={busy} onChange={(event) => { setReason(event.target.value); setInvalid(false); }} />}
    </FormField>
    <DialogError>{error?.message}</DialogError>
    {stale ? <StaleActions onReload={onReload} /> : <DialogActions busy={busy} cancel="Hủy" confirm={restore ? "Dùng lại" : "Ngừng dùng"} danger={!restore} onCancel={onClose} onConfirm={submit} />}
  </Dialog>;
}
