import { useEffect, useRef, useState } from "react";
import { CheckCircle, CircleNotch, MagnifyingGlass, Warning } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { loadAllPages } from "../shared/load-all-pages.js";
import { SkillDuplicates } from "./SkillDuplicates.jsx";
import { CreateTaxonomyDialog, RenameTaxonomyDialog, TaxonomyStateDialog } from "./TaxonomyDialogs.jsx";
import { groupTaxonomy, taxonomyKinds, taxonomyStatuses, usageText } from "./taxonomy-view.js";
import "../student/jobs.css";
import "../student/applications.css";
import "../student/internship.css";
import "./taxonomy.css";

const kinds = Object.keys(taxonomyKinds);

/** Categories and skills. `kind` lives in the portal because the page header's button adds to the open list. */
export function TaxonomyScreen({ kind, onKind, creating, onCreate, onCreateClosed }) {
  const { authorizedRequest } = useAuth();
  const [lists, setLists] = useState(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [dialog, setDialog] = useState(null);
  const [message, setMessage] = useState("");
  const [duplicates, setDuplicates] = useState(null);
  const tabs = useRef(null);

  useEffect(() => {
    let active = true;
    Promise.all(kinds.map((key) => loadAllPages(authorizedRequest, `/uit/taxonomy/${key}`)))
      .then(([categories, skills]) => { if (active) { setLists({ categories, skills }); setError(""); } })
      .catch((requestError) => { if (active) setError(requestError.message); });
    return () => { active = false; };
  }, [authorizedRequest, version]);

  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => setMessage(""), 6000);
    return () => clearTimeout(timer);
  }, [message]);

  const { noun, key: keyField } = taxonomyKinds[kind];
  const clear = () => { setQuery(""); setStatus(""); };
  const closeDialog = () => { setDialog(null); onCreateClosed(); };
  const reload = () => { closeDialog(); setError(""); setVersion((value) => value + 1); };
  const saved = (item, text) => {
    setLists((current) => ({ ...current, [kind]: [...current[kind].filter(({ id }) => id !== item.id), item] }));
    if (creating) clear(); // so the new item is on the list
    closeDialog();
    setMessage(text);
  };
  const changeKind = (next) => { onKind(next); clear(); };
  const moveTab = (event) => {
    if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    const next = kinds.find((key) => key !== kind);
    changeKind(next);
    tabs.current.querySelector(`[data-tab="${next}"]`).focus();
  };

  const row = (item) => {
    const active = item.status === "ACTIVE";
    return <li key={item.id}>
      <div><strong>{item.name}</strong><span>{usageText(item)}</span><small>Mã: {item[keyField]}</small></div>
      <div>
        <button type="button" className="secondary-button" aria-label={`Đổi tên ${item.name}`} onClick={() => setDialog({ Open: RenameTaxonomyDialog, item })}>Đổi tên</button>
        <button type="button" className={`secondary-button ${active ? "danger" : ""}`} aria-label={`${active ? "Ngừng dùng" : "Dùng lại"} ${item.name}`} onClick={() => setDialog({ Open: TaxonomyStateDialog, item })}>{active ? "Ngừng dùng" : "Dùng lại"}</button>
      </div>
    </li>;
  };
  const list = () => {
    const items = lists[kind];
    if (!items.length) return <div className="jobs-card empty-state"><strong>Chưa có {noun} nào</strong><span>Thêm {noun} để doanh nghiệp chọn khi đăng tin.</span><button type="button" className="secondary-button" onClick={onCreate}>Thêm {noun}</button></div>;
    const groups = groupTaxonomy(kind, items, query, status);
    if (!groups.length) return <div className="jobs-card empty-state"><strong>Không tìm thấy {noun}</strong><span>Thử tên hoặc mã khác, hoặc bỏ lọc theo trạng thái.</span><button type="button" className="secondary-button" onClick={clear}>Xóa bộ lọc</button></div>;
    return groups.map((group) => <section className="jobs-card" key={group.key} aria-label={group.label}>
      <header><h2>{group.label}</h2><span>{group.items.length} {noun}</span></header>
      <ul>{group.items.map(row)}</ul>
    </section>);
  };

  return <div className="jobs-screen applications taxonomy">
    {message && <div className="toast" role="status"><CheckCircle weight="fill" />{message}</div>}
    <div className="internship-tabs" role="tablist" aria-label="Loại danh mục" ref={tabs} onKeyDown={moveTab}>{kinds.map((key) =>
      <button key={key} type="button" role="tab" data-tab={key} id={`taxonomy-tab-${key}`} aria-controls="taxonomy-panel" aria-selected={kind === key} tabIndex={kind === key ? 0 : -1} onClick={() => changeKind(key)}>{taxonomyKinds[key].label}{lists && ` (${lists[key].length})`}</button>)}</div>
    <div className="taxonomy-panel" role="tabpanel" id="taxonomy-panel" aria-labelledby={`taxonomy-tab-${kind}`}>
      {error ? <div className="portal-error" role="alert"><Warning size={21} /><span>{error}</span><button type="button" className="secondary-button" onClick={reload}>Thử lại</button></div>
        : !lists ? <div className="jobs-card portal-loading" role="status"><CircleNotch className="spin" size={22} />Đang tải danh mục...</div>
          : <>
            <div className="jobs-search" role="search"><label><MagnifyingGlass size={20} /><input type="search" aria-label={`Tìm ${noun}`} value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Tìm tên hoặc mã ${noun}`} /></label>
              <select aria-label="Lọc theo trạng thái" value={status} onChange={(event) => setStatus(event.target.value)}><option value="">Tất cả trạng thái</option>{Object.entries(taxonomyStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
            </div>
            <div className={`taxonomy-columns ${kind}`}>
              <div className="taxonomy-list">{list()}</div>
              {kind === "skills" && <SkillDuplicates skills={lists.skills} result={duplicates} onResult={setDuplicates} onStop={(id, reason) => setDialog({ Open: TaxonomyStateDialog, item: lists.skills.find((skill) => skill.id === id), reason })} />}
            </div>
          </>}
    </div>
    {creating && <CreateTaxonomyDialog kind={kind} onClose={closeDialog} onReload={reload} onDone={saved} />}
    {dialog && <dialog.Open kind={kind} item={dialog.item} reason={dialog.reason} onClose={closeDialog} onReload={reload} onDone={saved} />}
  </div>;
}
