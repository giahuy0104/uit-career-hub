import { useId } from "react";

import "./form-field.css";

/** A labelled control; `children` receives the props that tie the label, the hint and the error to it. */
export function FormField({ label, error, hint, children }) {
  const id = useId();
  const described = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(" ");
  return <div className="post-field">
    <label htmlFor={id}>{label}</label>
    {children({ id, "aria-invalid": Boolean(error), "aria-describedby": described || undefined })}
    {error && <small id={`${id}-error`}>{error}</small>}
    {hint && <p id={`${id}-hint`}>{hint}</p>}
  </div>;
}
