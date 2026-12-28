import { useEffect, useState } from "react";
import { CircleNotch, Warning } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { AiResultFrame } from "../internships/AiAssistant.jsx";
import { describeSimilar } from "./job-review-view.js";
import { ReviewChecks } from "./ProfileReviewAssist.jsx";

const issueCopy = {
  VAGUE: "Mô tả chung chung",
  SCAM_SIGNAL: "Dấu hiệu lừa đảo",
  MISLEADING: "Không khớp nội dung",
  DISCRIMINATION: "Yêu cầu phân biệt",
  INCONSISTENT: "Mâu thuẫn",
  MISSING_INFO: "Thiếu thông tin",
};
const riskCopy = { LOW: ["Rủi ro thấp", "good"], MEDIUM: ["Cần hỏi lại doanh nghiệp", "action"], HIGH: ["Rủi ro cao", "bad"] };

/** Rule checks of the post (no AI). `setItems` takes the fresher list that comes with an AI answer. */
export function useJobChecks(jobId) {
  const { authorizedRequest } = useAuth();
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let ignore = false;
    authorizedRequest(`/uit/jobs/${jobId}/checks`)
      .then((response) => { if (!ignore) setItems(response.data.checks); })
      .catch(() => { if (!ignore) setError("Chưa kiểm tra tự động được tin này."); });
    return () => { ignore = true; };
  }, [authorizedRequest, jobId]);
  return { items, error, setItems };
}

function SimilarJobs({ data }) {
  if (!data) return null;
  if (!data.available) return <p className="review-assist__note" role="status"><Warning size={20} />{data.message}</p>;
  return <div className="review-similar" role="status">
    <h4>{data.items.length ? `${data.items.length} tin gần như trùng` : "Không có tin nào gần như trùng"}</h4>
    {data.items.length > 0 && <ul>{data.items.map((item) => <li key={item.jobId}><strong>{item.title}</strong><small>{describeSimilar(item)}</small></li>)}</ul>}
    <p>{data.compared < data.candidates ? `Mới so được ${data.compared}/${data.candidates} tin. Bấm Tìm tin tương tự lần nữa để so tiếp.` : `Đã so với ${data.compared} tin trong 12 tháng qua.`}</p>
  </div>;
}

/** Everything here only advises; the reviewer decides. Mount it with a key per post so answers never mix. */
export function JobReviewAssist({ jobId, items, error, setItems }) {
  const { authorizedRequest } = useAuth();
  const [ai, setAi] = useState({ suggestion: null, error: "" });
  const [similar, setSimilar] = useState(null);
  const [busy, setBusy] = useState("");
  const result = ai.suggestion?.result;

  const askAi = async () => {
    setBusy("ai");
    setAi({ suggestion: null, error: "" });
    try {
      const response = await authorizedRequest(`/uit/jobs/${jobId}/ai-review`, { method: "POST" });
      setItems(response.data.checks);
      setAi({ suggestion: response.data.ai, error: "" });
    } catch (requestError) {
      setAi({ suggestion: null, error: requestError.message });
    } finally {
      setBusy("");
    }
  };
  const findSimilar = async () => {
    setBusy("similar");
    try {
      const response = await authorizedRequest(`/uit/jobs/${jobId}/similar`, { method: "POST" });
      setSimilar(response.data);
    } catch (requestError) {
      setSimilar({ available: false, message: requestError.message });
    } finally {
      setBusy("");
    }
  };

  return <section className="review-assist" aria-label="Kiểm tra tự động">
    <h3>Kiểm tra tự động</h3>
    {items ? <ReviewChecks checks={items} okText="Không thấy vấn đề theo quy tắc kiểm tra." />
      : <p className="review-assist__note" role="status">{error ? <><Warning size={20} />{error}</> : <><CircleNotch className="spin" size={20} />Đang kiểm tra...</>}</p>}
    <p>Kết quả chỉ để tham khảo, UIT vẫn cần đọc nội dung tin.</p>
    <div className="review-assist__buttons">
      <button type="button" className="secondary-button" disabled={Boolean(busy)} onClick={() => void askAi()}>{busy === "ai" ? <><CircleNotch className="spin" size={18} />AI đang đọc...</> : "Nhờ AI đọc tin"}</button>
      <button type="button" className="secondary-button" disabled={Boolean(busy)} onClick={() => void findSimilar()}>{busy === "similar" ? <><CircleNotch className="spin" size={18} />Đang so...</> : "Tìm tin tương tự"}</button>
    </div>
    <AiResultFrame suggestion={ai.suggestion} error={ai.error} stale={false} onDismiss={() => setAi({ suggestion: null, error: "" })}>
      {result && <>
        <span className={`application-tag review-risk ${(riskCopy[result.riskLevel] || riskCopy.MEDIUM)[1]}`}>{(riskCopy[result.riskLevel] || riskCopy.MEDIUM)[0]}</span>
        <p>{result.summary}</p>
        {result.issues.length > 0 && <div className="ai-block"><h4>Điểm cần xem</h4><ul>{result.issues.map((issue, index) => <li key={index}><strong>{issueCopy[issue.type] || issue.type}:</strong> {issue.detail}{issue.quote && <> <q>{issue.quote}</q></>}</li>)}</ul></div>}
        {result.questions.length > 0 && <div className="ai-block"><h4>Câu hỏi có thể gửi doanh nghiệp</h4><ul>{result.questions.map((question, index) => <li key={index}>{question}</li>)}</ul></div>}
      </>}
    </AiResultFrame>
    <SimilarJobs data={similar} />
  </section>;
}
