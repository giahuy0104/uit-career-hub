import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, CheckCircle, CircleNotch, MagnifyingGlass, Warning } from "@phosphor-icons/react";

import { useAuth } from "../auth/AuthContext.jsx";
import { resolveVisibleSelection } from "../student/list-state.js";
import { loadAllPages } from "../shared/load-all-pages.js";
import { groupReviews, reviewTiming } from "./application-review-view.js";
import "../student/jobs.css";
import "../student/applications.css";
import "../student/internship.css";
import "../company/candidates.css";
import "./application-review.css";

/**
 * A queue UIT works through: waiting items by age on the left, the chosen one on the right, one dialog per decision.
 * `filterOf` gives the { id, name } the select filters by; `groupsOf` replaces the grouping by age.
 * A decided item leaves the list, then `onDecided` runs. `Detail` gets { item, openDialog }; each dialog gets { item, onClose, onDone }.
 */
export function ReviewQueue({ endpoint, targetId = null, navigate, copy, filter, sinceOf, filterOf, rowOf, groupsOf = (list) => groupReviews(list, sinceOf), Detail, dialogs, onDecided }) {
  const { authorizedRequest } = useAuth();
  const [items, setItems] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false); // only matters on narrow screens
  const [query, setQuery] = useState("");
  const [filterId, setFilterId] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadVersion, setReloadVersion] = useState(0);
  const [dialog, setDialog] = useState("");
  const [message, setMessage] = useState("");
  const reload = () => setReloadVersion((value) => value + 1);

  useEffect(() => {
    let active = true;
    setLoading(true);
    loadAllPages(authorizedRequest, endpoint).then((data) => {
      if (!active) return;
      setItems(data);
      setLoadError("");
      if (data.some((item) => item.id === targetId)) {
        setSelectedId(targetId);
        setDetailOpen(true);
      }
    }).catch((error) => { if (active) setLoadError(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [authorizedRequest, endpoint, targetId, reloadVersion]);

  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => setMessage(""), 6000);
    return () => clearTimeout(timer);
  }, [message]);

  const options = useMemo(() => [...new Map(items.map((item) => [filterOf(item).id, filterOf(item).name]))].sort((left, right) => left[1].localeCompare(right[1], "vi")), [items, filterOf]);
  const groups = groupsOf(filter(items, query, filterId));
  const selected = resolveVisibleSelection(groups.flatMap((group) => group.items), selectedId);

  const closeDialog = (failed) => {
    setDialog("");
    if (failed) reload(); // a colleague may have handled it already
  };
  const finish = (id, text) => {
    setItems((current) => current.filter((item) => item.id !== id));
    setSelectedId(null);
    setDetailOpen(false);
    setDialog("");
    setMessage(text);
    onDecided?.();
  };
  const ActiveDialog = dialogs[dialog];

  return <div className="jobs-screen applications candidates application-review">
    {message && <div className="toast" role="status"><CheckCircle weight="fill" />{message}</div>}
    {loading ? <div className="jobs-card portal-loading" role="status"><CircleNotch className="spin" size={22} />Đang tải {copy.unit}...</div>
      : loadError ? <div className="portal-error" role="alert"><Warning size={21} /><span>{loadError}</span><button type="button" className="secondary-button" onClick={reload}>Thử lại</button></div>
        : !items.length ? <div className="jobs-card empty-state"><strong>{copy.empty[0]}</strong><span>{copy.empty[1]}</span><button type="button" className="secondary-button" onClick={() => navigate("admin-dashboard")}>Về Tổng quan</button></div>
          : <>
            <div className="jobs-search" role="search">
              <label><MagnifyingGlass size={20} /><input type="search" aria-label={copy.search} value={query} onChange={(event) => setQuery(event.target.value)} placeholder={copy.placeholder} /></label>
              <select aria-label={copy.filterLabel} value={filterId} onChange={(event) => setFilterId(event.target.value)}><option value="">{copy.filterAll}</option>{options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>
            </div>
            {!selected ? <div className="jobs-card empty-state"><strong>Không có {copy.unit} khớp bộ lọc</strong><span>Đổi từ khóa hoặc bộ lọc để xem các {copy.unit} khác.</span><button type="button" className="secondary-button" onClick={() => { setQuery(""); setFilterId(""); }}>Xóa bộ lọc</button></div>
              : <div className="jobs-columns">
                <div className="jobs-column">{groups.map((group) => <section className="jobs-card" key={group.key} aria-label={group.label}>
                  <header><h2>{group.label}</h2><span>{group.items.length} {copy.unit}</span></header>
                  <ul>{group.items.map((item) => {
                    const row = rowOf(item);
                    const timing = row.timing || (row.note ? { label: row.note } : reviewTiming(sinceOf(item)));
                    const active = item.id === selected.id;
                    return <li key={item.id}><button type="button" className={`job-row application-row ${active ? "selected" : ""}`} aria-pressed={active} onClick={() => { setSelectedId(item.id); setDetailOpen(true); }}>
                      <span className={`candidate-mark ${copy.squareMark ? "square" : ""}`} aria-hidden="true">{row.mark}</span>
                      <span className="job-row__main">
                        <strong>{row.title}</strong>
                        <small>{row.text}</small>
                        <span className="application-row__meta">{row.tag && <span className="application-tag active">{row.tag}</span>}<span className={timing.late ? "candidate-late" : ""}>{timing.label}</span></span>
                      </span>
                    </button></li>;
                  })}</ul>
                </section>)}</div>
                <aside className={`job-detail application-detail ${detailOpen ? "open" : ""}`} aria-label={copy.detail} key={`${selected.id}:${selected.version}`}>
                  <button type="button" className="job-detail__close" onClick={() => setDetailOpen(false)}><ArrowLeft size={20} />{copy.back}</button>
                  <Detail item={selected} openDialog={(name) => { setMessage(""); setDialog(name); }} />
                </aside>
              </div>}
          </>}
    {selected && ActiveDialog && <ActiveDialog item={selected} onClose={closeDialog} onDone={finish} />}
  </div>;
}
