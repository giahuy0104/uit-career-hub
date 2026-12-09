import { useState } from "react";
import { CircleNotch, CopySimple, Info, MagnifyingGlass, Warning } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { Panel, Status } from "../shared/WorkspaceShell.jsx";

const reasonCopy = { SPELLING: ["Cùng cách viết", "warning"], MEANING: ["Cùng nghĩa", "info"] };

/** UIT: active skills that are probably one skill under two names (SKILL_DUPLICATES). Finding one shows it in the table to archive. */
export function SkillDuplicates({ onFind }) {
  const { authorizedRequest } = useAuth();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const check = async () => {
    setBusy(true);
    setError("");
    try {
      setResult((await authorizedRequest("/uit/taxonomy/skills/duplicates")).data);
    } catch (failure) {
      setError(failure.message || "Không kiểm tra được danh mục kỹ năng.");
    } finally {
      setBusy(false);
    }
  };

  return <Panel title="Kỹ năng có thể bị trùng" className="skill-duplicates-panel"
    action={<button type="button" className="secondary-button small" disabled={busy} onClick={() => void check()}>{busy ? <CircleNotch className="spin" /> : <CopySimple />}Kiểm tra</button>}>
    {error && <div className="portal-error" role="alert"><Warning />{error}</div>}
    {!result ? <p className="skill-duplicates-hint">So tên đã bỏ dấu, khoảng trắng, dấu câu (ReactJS / React.js) và so nghĩa bằng embedding (Machine Learning / Học máy).</p>
      : !result.available ? <p className="skill-duplicates-hint">{result.message}</p>
      : !result.pairs.length ? <p className="skill-duplicates-hint">Không thấy cặp nào trong {result.checked} kỹ năng đang hoạt động.</p>
      : <ul className="skill-duplicates-list">{result.pairs.map((pair) => {
        const [label, tone] = reasonCopy[pair.reason];
        return <li key={`${pair.keep.id}-${pair.other.id}`}>
          <Status tone={tone}>{label}{pair.reason === "MEANING" ? ` ${Math.round(pair.similarity * 100)}%` : ""}</Status>
          <span><strong>{pair.keep.name}</strong> <small>{pair.keep.used} lượt dùng</small></span>
          <span>và <strong>{pair.other.name}</strong> <small>{pair.other.used} lượt dùng</small></span>
          <button type="button" className="link-button" onClick={() => onFind(pair.other.name)}><MagnifyingGlass />Xem "{pair.other.name}"</button>
        </li>;
      })}</ul>}
    {result?.available && !result.byMeaning && <p className="skill-duplicates-hint"><Info />AI chưa sẵn sàng nên chỉ so theo cách viết.</p>}
  </Panel>;
}
