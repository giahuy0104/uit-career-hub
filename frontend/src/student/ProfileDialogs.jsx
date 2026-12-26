import { useState } from "react";
import { FileText } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { Dialog, DialogActions, DialogError } from "./Dialog.jsx";
import { documentTypeLabels, formatBytes } from "./labels.js";
import { isValidPhone, uploadProblem } from "./profile-view.js";

function useSubmit(action) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (requestError) {
      setError(requestError.message);
      setBusy(false);
    }
  };
  return { busy, error, submit };
}

export function PhoneDialog({ phone, onClose, onSaved }) {
  const { authorizedRequest } = useAuth();
  const [value, setValue] = useState(phone || "");
  const next = value.trim();
  const invalid = next !== "" && !isValidPhone(next);
  const disabled = invalid || next === (phone || "");
  const { busy, error, submit } = useSubmit(async () => {
    const response = await authorizedRequest("/students/me", { method: "PATCH", body: JSON.stringify({ phone: next || null }) });
    onSaved(response.data);
  });

  return <Dialog title="Số điện thoại" busy={busy} onClose={onClose}>
    <p>Dùng để liên hệ với bạn khi cần.</p>
    <label><span>Số điện thoại</span><input type="tel" autoComplete="tel" autoFocus maxLength={30} value={value} placeholder="Ví dụ: 0912 345 678" onChange={(event) => setValue(event.target.value)}
      onKeyDown={(event) => { if (event.key === "Enter" && !disabled) void submit(); }} /></label>
    {invalid && next.length >= 8 && <DialogError>Số điện thoại chỉ gồm chữ số, dấu cách và các ký tự + . ( ) -</DialogError>}
    <DialogError>{error}</DialogError>
    <DialogActions busy={busy} disabled={disabled} cancel="Hủy" confirm="Lưu" onCancel={onClose} onConfirm={() => void submit()} />
  </Dialog>;
}

export function UploadDialog({ initialType, onClose, onUploaded }) {
  const { authorizedRequest } = useAuth();
  const [documentType, setDocumentType] = useState(initialType);
  const [file, setFile] = useState(null);
  const problem = file ? uploadProblem(file) : "";
  const { busy, error, submit } = useSubmit(async () => {
    const { data: intent } = await authorizedRequest("/students/me/documents/uploads", {
      method: "POST",
      body: JSON.stringify({ documentType, fileName: file.name, mimeType: "application/pdf", fileSizeBytes: file.size }),
    });
    const stored = await fetch(intent.uploadUrl, { method: intent.method, headers: intent.headers, body: file })
      .catch(() => { throw new Error("Không gửi được tệp. Bạn kiểm tra mạng rồi thử lại."); });
    if (!stored.ok) throw new Error(`Kho lưu trữ không nhận tệp (${stored.status}). Bạn thử lại sau.`);
    const { data } = await authorizedRequest(`/students/me/documents/uploads/${intent.uploadId}/complete`, { method: "POST" });
    onUploaded(data, file.name);
  });

  return <Dialog title="Thêm tài liệu" busy={busy} onClose={onClose}>
    <label><span>Loại tài liệu</span><select value={documentType} disabled={busy} onChange={(event) => setDocumentType(event.target.value)}>
      {Object.entries(documentTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select></label>
    <label className="profile-file">
      <span>Tệp PDF, tối đa 10 MB</span>
      <input type="file" accept="application/pdf,.pdf" disabled={busy} onChange={(event) => { if (event.target.files?.[0]) setFile(event.target.files[0]); }} />
      <div>
        <FileText size={22} />
        <div>{file ? <><strong>{file.name}</strong><small>{formatBytes(file.size)}</small></> : <small>Chưa chọn tệp</small>}</div>
        <b className="secondary-button">{file ? "Đổi tệp" : "Chọn tệp"}</b>
      </div>
    </label>
    <small>{documentType === "TRANSCRIPT" && "Dùng bảng điểm có xác nhận của trường. "}UIT xác minh xong thì bạn dùng được tệp này để ứng tuyển.</small>
    <DialogError>{problem || error}</DialogError>
    <DialogActions busy={busy} disabled={!file || Boolean(problem)} cancel="Hủy" confirm="Tải lên" onCancel={onClose} onConfirm={() => void submit()} />
  </Dialog>;
}

export function DeleteDocumentDialog({ document, onClose, onDeleted }) {
  const { authorizedRequest } = useAuth();
  const { busy, error, submit } = useSubmit(async () => {
    const { data } = await authorizedRequest(`/students/me/documents/${document.id}`, { method: "DELETE" });
    onDeleted(data, document.fileName);
  });

  return <Dialog title="Xóa tài liệu?" busy={busy} onClose={onClose}>
    <p><strong className="profile-filename">{document.fileName}</strong> sẽ bị xóa hẳn khỏi hồ sơ, không lấy lại được.</p>
    <p>Tài liệu đã dùng trong đơn ứng tuyển thì không xóa được.</p>
    <DialogError>{error}</DialogError>
    <DialogActions danger busy={busy} cancel="Giữ lại" confirm="Xóa tài liệu" onCancel={onClose} onConfirm={() => void submit()} />
  </Dialog>;
}
