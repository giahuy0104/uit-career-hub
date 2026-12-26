import { useEffect, useRef } from "react";
import { CircleNotch, Warning, X } from "@phosphor-icons/react";

import "./dialog.css";

/** Native modal dialog: the browser keeps focus inside it and closes it on Escape. */
export function Dialog({ title, busy = false, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  const close = () => { if (!busy) onClose(); };
  return <dialog ref={ref} className="student-dialog" aria-label={title} onCancel={(event) => { event.preventDefault(); close(); }} onMouseDown={(event) => { if (event.target === ref.current) close(); }}>
    <div>
      <header><h2>{title}</h2><button type="button" aria-label="Đóng" disabled={busy} onClick={close}><X size={20} /></button></header>
      {children}
    </div>
  </dialog>;
}

export function DialogError({ children }) {
  return children ? <p className="student-alert" role="alert"><Warning size={20} /><span>{children}</span></p> : null;
}

export function DialogActions({ busy, disabled, cancel, confirm, danger, onCancel, onConfirm }) {
  return <footer>
    <button type="button" className="secondary-button" disabled={busy} onClick={onCancel}>{cancel}</button>
    <button type="button" className={`primary-button ${danger ? "danger-fill" : ""}`} disabled={busy || disabled} onClick={onConfirm}>{busy && <CircleNotch className="spin" size={18} />}{confirm}</button>
  </footer>;
}
