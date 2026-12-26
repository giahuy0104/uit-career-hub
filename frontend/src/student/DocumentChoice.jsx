import { formatBytes } from "./labels.js";
import "./document-choice.css";

/** One document as a radio or checkbox card. */
export function DocumentChoice({ type, document, checked, disabled = false, onChange, detail, tag, tone }) {
  return <label className={`apply-choice ${checked ? "checked" : ""} ${disabled ? "disabled" : ""}`}>
    <input type={type} name={type === "radio" ? "cv" : undefined} checked={checked} disabled={disabled} onChange={onChange} />
    <span><strong>{document.fileName}</strong><small>{detail}, {formatBytes(document.fileSizeBytes)}</small></span>
    {tag && <span className={`job-tag ${tone}`}>{tag}</span>}
  </label>;
}
