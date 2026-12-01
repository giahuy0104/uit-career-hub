import { useEffect, useRef, useState } from "react";
import { BookOpenText, ChatCircleDots, CircleNotch, PaperPlaneRight, X } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { AiFeedback } from "./AiFeedback.jsx";
import "./help-assistant.css";

const examples = {
  student: ["Làm sao để ứng tuyển một tin?", "Tài liệu bị từ chối thì làm gì?", "Nộp nhật ký tuần như thế nào?"],
  company: ["Làm sao đăng tin tuyển dụng?", "Sao tôi chưa thấy hồ sơ ứng viên?", "Gửi offer cho ứng viên thế nào?"],
  admin: ["Xác nhận nơi thực tập ở đâu?", "Tắt một chức năng AI thế nào?", "Xuất báo cáo tuyển dụng ra Excel?"],
};

/** "Hỏi đáp" in the top bar: questions about using the system, answered only from the help guide, with sources. */
export function HelpAssistant({ role }) {
  const { authorizedRequest } = useAuth();
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);
  useEffect(() => { if (open) inputRef.current?.focus(); }, [open]);

  const ask = async (text) => {
    const value = text.trim();
    if (value.length < 3 || busy) return;
    setBusy(true);
    setQuestion("");
    try {
      const response = await authorizedRequest("/help/ask", { method: "POST", body: JSON.stringify({ question: value }) });
      setItems((current) => [...current, { question: value, data: response.data }]);
    } catch (error) {
      setItems((current) => [...current, { question: value, data: { available: false, message: error?.message || "Không thể kết nối đến hệ thống." } }]);
    } finally {
      setBusy(false);
    }
  };

  return <div className="help-assistant">
    <button type="button" className="icon-button" aria-label="Hỏi đáp cách dùng hệ thống" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
      <ChatCircleDots size={20} />
    </button>
    {open && <section className="help-panel" role="dialog" aria-label="Trợ lý hỏi đáp">
      <header><strong><BookOpenText weight="duotone" />Hỏi đáp cách dùng hệ thống</strong><button type="button" aria-label="Đóng" onClick={() => setOpen(false)}><X /></button></header>
      <div className="help-thread">
        {items.length === 0 && <div className="help-empty">
          <p>Trợ lý chỉ trả lời theo tài liệu hướng dẫn sử dụng UIT Career Hub. Ví dụ:</p>
          {(examples[role] || examples.student).map((text) => <button type="button" key={text} onClick={() => void ask(text)}>{text}</button>)}
        </div>}
        {items.map((item, index) => {
          const answer = item.data.suggestion?.result;
          return <article key={index}>
            <p className="help-question">{item.question}</p>
            {!item.data.available ? <p className="help-note">{item.data.message}</p>
              : !item.data.answered ? <p className="help-note">{item.data.message || item.data.suggestion?.message}</p>
                : <div className="help-answer">
                  <p>{answer.answer}</p>
                  {item.data.sources?.length > 0 && <small>Theo mục: {item.data.sources.join("; ")}</small>}
                  <AiFeedback feature="HELP_ASSISTANT" subjectId={item.data.suggestion.suggestionId} question="Câu trả lời có đúng?" />
                </div>}
          </article>;
        })}
        {busy && <p className="help-note"><CircleNotch className="spin" />Đang tìm trong hướng dẫn...</p>}
      </div>
      <form onSubmit={(event) => { event.preventDefault(); void ask(question); }}>
        <input ref={inputRef} value={question} maxLength={300} onChange={(event) => setQuestion(event.target.value)} placeholder="Hỏi về cách dùng hệ thống..." />
        <button type="submit" aria-label="Gửi câu hỏi" disabled={busy || question.trim().length < 3}><PaperPlaneRight /></button>
      </form>
      <small className="help-disclaimer">Câu trả lời do AI soạn từ hướng dẫn, có thể chưa chính xác; quy định chính thức hỏi bộ phận phụ trách của UIT.</small>
    </section>}
  </div>;
}
