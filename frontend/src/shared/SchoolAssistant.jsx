import { useEffect, useRef, useState } from "react";
import { ArrowSquareOut, Chat, CircleNotch, GraduationCap, PaperPlaneRight, ProhibitInset, X } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { AiFeedback } from "./AiFeedback.jsx";
import "./school-assistant.css";

const SCHOOL_SITE = "https://www.uit.edu.vn/";

const examples = {
  company: ["Thông tin tuyển sinh năm nay của UIT?", "UIT có những ngành đào tạo nào?", "Liên hệ phòng ban của UIT thế nào?"],
  admin: ["Thông báo mới nhất về học phí?", "Quy chế đào tạo đại học chính quy?", "Lịch và thông báo gần đây của trường?"],
};

/** Only links that stay on the school's own site are shown as links. */
export function isSchoolLink(url) {
  return typeof url === "string" && url.startsWith(SCHOOL_SITE);
}

/**
 * Floating chat bubble for companies and UIT staff: asks about the school (answered from uit.edu.vn, with links).
 * Questions that are not about the school are refused by the server and shown as a notice.
 */
export function SchoolAssistant({ role }) {
  const { authorizedRequest } = useAuth();
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);
  const threadRef = useRef(null);

  useEffect(() => { if (open) inputRef.current?.focus(); }, [open]);
  useEffect(() => { threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight }); }, [items, busy]);
  useEffect(() => {
    if (!open) return undefined;
    const closeOnEscape = (event) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  const ask = async (text) => {
    const value = text.trim();
    if (value.length < 3 || busy) return;
    setBusy(true);
    setQuestion("");
    try {
      const response = await authorizedRequest("/school/ask", { method: "POST", body: JSON.stringify({ question: value }) });
      setItems((current) => [...current, { question: value, data: response.data }]);
    } catch (error) {
      setItems((current) => [...current, { question: value, data: { available: false, message: error?.message || "Không thể kết nối đến hệ thống." } }]);
    } finally {
      setBusy(false);
    }
  };

  return <div className="school-assistant">
    {open && <section className="school-panel" role="dialog" aria-label="Trợ lý thông tin nhà trường">
      <header>
        <strong><GraduationCap weight="duotone" size={20} />Thông tin nhà trường</strong>
        <button type="button" aria-label="Đóng" onClick={() => setOpen(false)}><X size={18} /></button>
      </header>
      <div className="school-thread" ref={threadRef}>
        {items.length === 0 && <div className="school-empty">
          <p>Hỏi về Trường ĐH Công nghệ Thông tin: tuyển sinh, đào tạo, học phí, thông báo, quy chế... Trợ lý lấy thông tin từ <a href={SCHOOL_SITE} target="_blank" rel="noopener noreferrer">uit.edu.vn</a> và không trả lời các chủ đề khác.</p>
          {(examples[role] || examples.company).map((text) => <button type="button" key={text} onClick={() => void ask(text)}>{text}</button>)}
        </div>}
        {items.map((item, index) => {
          const { data } = item;
          const answer = data.suggestion?.result?.answer;
          return <article key={index}>
            <p className="school-question">{item.question}</p>
            {data.answered && answer
              ? <div className="school-answer">
                <p>{answer}</p>
                {data.sources?.filter((source) => isSchoolLink(source.url)).map((source) => <a key={source.url} href={source.url} target="_blank" rel="noopener noreferrer"><ArrowSquareOut size={14} /><span>{source.title}</span></a>)}
                <AiFeedback feature="SCHOOL_ASSISTANT" subjectId={data.suggestion.suggestionId} question="Câu trả lời có đúng?" />
              </div>
              : <p className={`school-note${data.refused ? " refused" : ""}`}>{data.refused && <ProhibitInset size={18} weight="bold" />}<span>{data.message || data.suggestion?.message}</span></p>}
          </article>;
        })}
        {busy && <p className="school-note"><CircleNotch className="spin" />Đang tìm trên uit.edu.vn...</p>}
      </div>
      <form onSubmit={(event) => { event.preventDefault(); void ask(question); }}>
        <input ref={inputRef} value={question} maxLength={300} onChange={(event) => setQuestion(event.target.value)} placeholder="Hỏi về Trường UIT..." aria-label="Câu hỏi về nhà trường" />
        <button type="submit" aria-label="Gửi câu hỏi" disabled={busy || question.trim().length < 3}><PaperPlaneRight size={18} /></button>
      </form>
      <small className="school-disclaimer">Câu trả lời do AI tóm tắt từ uit.edu.vn, có thể chưa đầy đủ; vui lòng xem trang gốc hoặc liên hệ UIT để biết chính thức.</small>
    </section>}
    <button type="button" className="school-bubble" aria-label={open ? "Đóng trợ lý thông tin nhà trường" : "Mở trợ lý thông tin nhà trường"} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
      {open ? <X size={26} weight="bold" /> : <Chat size={28} />}
      <i aria-hidden="true" />
    </button>
  </div>;
}
