import { useEffect, useState } from "react";
import { CheckCircle, CircleNotch, FileMagnifyingGlass, Warning } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { AiFeedback } from "../shared/AiFeedback.jsx";
import "./job-review-assist.css";

const severityCopy = { HIGH: ["Nghiêm trọng", "high"], MEDIUM: ["Nên xem", "medium"], LOW: ["Lưu ý", "low"] };
const typeCopy = { CV: "CV", TRANSCRIPT: "Bảng điểm", STUDENT_CONFIRMATION: "Giấy xác nhận sinh viên", OTHER: "Tài liệu khác" };

/**
 * UIT document verification: what type the PDF looks like and whether it names the student. Read and classified on
 * the server; UIT still opens the PDF and decides.
 */
export function DocumentCheckAssist({ documentId }) {
  const { authorizedRequest } = useAuth();
  const [state, setState] = useState({ data: null, error: "" });
  useEffect(() => {
    let ignore = false;
    authorizedRequest(`/uit/student-documents/${documentId}/check`)
      .then((response) => { if (!ignore) setState({ data: response.data, error: "" }); })
      .catch(() => { if (!ignore) setState({ data: null, error: "Chưa kiểm tra tự động được tài liệu này." }); });
    return () => { ignore = true; };
  }, [authorizedRequest, documentId]);

  const { data, error } = state;
  return <section className="job-review-assist" aria-label="Kiểm tra tài liệu tự động">
    <header><h3><FileMagnifyingGlass /> Kiểm tra tài liệu tự động</h3></header>
    {error && <p className="job-review-note" role="status"><Warning />{error}</p>}
    {!data && !error && <p className="job-review-note" role="status"><CircleNotch className="spin" />Đang đọc tài liệu...</p>}
    {data && !data.available && <p className="job-review-note" role="status"><Warning />{data.message}</p>}
    {data?.available && <>
      {data.predictedType && <p className="profile-review-cv">
        Nội dung giống <strong>{typeCopy[data.predictedType]}</strong> ({Math.round(data.confidence * 100)}%); sinh viên khai là {typeCopy[data.declaredType]}.
      </p>}
      {data.checks.length === 0
        ? <p className="job-review-ok" role="status"><CheckCircle weight="fill" />Loại tài liệu và tên sinh viên khớp. UIT vẫn cần mở PDF để xác minh.</p>
        : <ul className="job-review-checks">{data.checks.map((check) => {
          const [label, tone] = severityCopy[check.severity] || [check.severity, "low"];
          return <li key={check.code} className={tone}><span>{label}</span>{check.message}</li>;
        })}</ul>}
      <p className="profile-review-privacy">Tệp được đọc và phân loại ngay trên máy chủ, không gửi cho dịch vụ AI và không lưu nội dung.</p>
      <AiFeedback feature="DOCUMENT_CHECK" subjectId={documentId} question="Kiểm tra này có đúng?" />
    </>}
  </section>;
}
