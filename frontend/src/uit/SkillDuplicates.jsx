import { useState } from "react";
import { CircleNotch } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { DialogError } from "../student/Dialog.jsx";
import { Tag } from "../student/InternshipParts.jsx";
import { openPairs } from "./taxonomy-view.js";

const reasonTag = ({ reason, similarity }) => reason === "MEANING" ? [`Cùng nghĩa ${Math.round(similarity * 100)}%`, "active"] : ["Cùng cách viết", "action"];

/** Skills in use that are probably one skill under two names (SKILL_DUPLICATES). `onStop` opens the dialog for the less used one. */
export function SkillDuplicates({ skills, result, onResult, onStop }) {
  const { authorizedRequest } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const check = async () => {
    setBusy(true);
    setError("");
    try {
      onResult((await authorizedRequest("/uit/taxonomy/skills/duplicates")).data);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };
  const pairs = result?.available ? openPairs(result.pairs, skills) : [];
  const summary = !result ? "AI tìm những kỹ năng giống nhau nhưng khác tên, ví dụ Machine Learning và Học máy."
    : !result.available ? result.message
      : pairs.length ? `Có ${pairs.length} cặp trong ${result.checked} kỹ năng đang dùng. Mỗi cặp nên giữ tên được dùng nhiều hơn.`
        : result.pairs.length ? "Bạn đã xử lý hết các cặp trùng." : `Không thấy cặp nào trong ${result.checked} kỹ năng đang dùng.`;
  return <section className="jobs-card taxonomy-duplicates" aria-label="Kỹ năng có thể bị trùng" aria-busy={busy}>
    <h2>Kỹ năng có thể bị trùng</h2>
    <p role="status">{summary}</p>
    {result?.available && !result.byMeaning && <p>AI chưa sẵn sàng nên mới so theo cách viết.</p>}
    {pairs.length > 0 && <ul>{pairs.map((pair) => <li key={`${pair.keep.id}-${pair.other.id}`}>
      <Tag tag={reasonTag(pair)} />
      <p><strong>{pair.keep.name}</strong> <span>({pair.keep.used} lượt dùng)</span> và <strong>{pair.other.name}</strong> <span>({pair.other.used} lượt dùng)</span></p>
      <button type="button" className="secondary-button danger" onClick={() => onStop(pair.other.id, `Trùng với kỹ năng ${pair.keep.name}.`)}>Ngừng dùng {pair.other.name}</button>
    </li>)}</ul>}
    <DialogError>{error}</DialogError>
    <button type="button" className="secondary-button" disabled={busy} onClick={() => void check()}>{busy && <CircleNotch className="spin" size={18} />}{busy ? "Đang tìm..." : result ? "Kiểm tra lại" : "Tìm kỹ năng trùng"}</button>
  </section>;
}
