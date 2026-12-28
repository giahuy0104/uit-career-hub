import { useEffect, useRef, useState } from "react";

import { useAuth } from "../auth/AuthContext.jsx";
import { Dialog, DialogActions, DialogError } from "../student/Dialog.jsx";
import "./form-dialog.css";

export const post = (body) => ({ method: "POST", body: body && JSON.stringify(body) });

/** Sends one change. `takenField` gives the field an "already used" error code belongs to. Someone else's change or a changed state can only be fixed with fresh data, so that offers a reload. */
export function useSend(onDone, takenField = () => null) {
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

export function StaleActions({ onReload }) {
  return <DialogActions cancel="Đóng" confirm="Tải lại" onCancel={onReload} onConfirm={onReload} />;
}

/** A dialog with fields: checks them on submit, and asks before throwing typed text away. */
export function FormDialog({ title, className = "", initial, check, confirm, sending, onClose, onReload, onSubmit, children }) {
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
    <form className={`uit-form ${className}`} ref={body} noValidate onSubmit={(event) => { event.preventDefault(); if (!busy) submit(); }}>
      {children({ form, errors, busy, onChange: change })}
      <button type="submit" hidden disabled={busy} />
    </form>
    <DialogError>{!taken && error?.message}</DialogError>
    {stale ? <StaleActions onReload={onReload} />
      : leaving ? <><p role="alert">Bỏ những gì bạn vừa nhập?</p><DialogActions cancel="Viết tiếp" confirm="Bỏ nội dung" danger onCancel={() => setLeaving(false)} onConfirm={onClose} /></>
        : <DialogActions busy={busy} cancel="Hủy" confirm={confirm} onCancel={close} onConfirm={submit} />}
  </Dialog>;
}
