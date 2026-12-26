import { useId } from "react";
import { Warning } from "@phosphor-icons/react";

const dateTimeFormatter = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" });

export const Tag = ({ tag: [label, tone] }) => <span className={`application-tag ${tone}`}>{label}</span>;

/** One field of the plan or log form. `invalid` marks a required field left empty on submit. */
export function Field({ label, name, form, onChange, hint, optional, invalid, maxLength, rows, type = "text", ...rest }) {
  const id = useId();
  const value = form[name] || "";
  const shared = {
    id, name, value, maxLength, required: !optional,
    "aria-invalid": invalid || undefined,
    "aria-describedby": [hint && `${id}-hint`, invalid && `${id}-error`].filter(Boolean).join(" ") || undefined,
    onChange: (event) => onChange(name, event.target.value),
    ...rest,
  };
  return <div className={`internship-field ${rows ? "wide" : ""}`}>
    <div><label htmlFor={id}>{label}{optional && <span> (tùy chọn)</span>}</label>{rows && <small>{value.length}/{maxLength}</small>}</div>
    {hint && <p id={`${id}-hint`}>{hint}</p>}
    {rows ? <textarea rows={rows} {...shared} /> : <input type={type} {...shared} />}
    {invalid && <p className="internship-field__error" id={`${id}-error`}><Warning size={16} />Bạn chưa điền mục này</p>}
  </div>;
}

export function Facts({ items }) {
  return <dl className="internship-facts">{items.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || "—"}</dd></div>)}</dl>;
}

export function History({ title, history, labels }) {
  if (!history?.length) return null;
  return <section><h3>{title}</h3><ol className="application-history">{history.slice().reverse().map((entry) => <li key={entry.id}>
    <strong>{labels[entry.action] || entry.action}</strong>
    <small>{dateTimeFormatter.format(new Date(entry.createdAt))}{entry.actorName && `, ${entry.actorName}`}</small>
    {entry.note && <p>{entry.note}</p>}
  </li>)}</ol></section>;
}

/** Someone else changed the plan or log: only fresh data can fix that, so offer it here. */
export function SaveError({ error, onReload }) {
  if (!error) return null;
  return <p className="student-alert" role="alert"><Warning size={20} /><span>{error.message}{error.status === 409 && <button type="button" className="link-button" onClick={onReload}>Tải lại</button>}</span></p>;
}

export function focusField(container, name) {
  requestAnimationFrame(() => container?.querySelector(`[name="${name}"]`)?.focus());
}
