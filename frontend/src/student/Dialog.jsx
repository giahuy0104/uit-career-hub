import { useEffect, useRef } from "react";
import { X } from "@phosphor-icons/react";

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
