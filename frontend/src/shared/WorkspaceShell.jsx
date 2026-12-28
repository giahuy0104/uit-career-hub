import { Fragment, useEffect, useId, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Info,
  List,
  MagnifyingGlass,
  SignOut,
} from "@phosphor-icons/react";

import { useNotifications } from "../notifications/NotificationContext.jsx";
import { findQuickNavigationTarget, getWorkspaceConfig } from "./workspace-config.js";
import { HelpAssistant } from "./HelpAssistant.jsx";

function Brand({ label }) {
  return <div className="portal-brand"><span>UIT</span><div><strong>Career Hub</strong><small>{label}</small></div></div>;
}

export function userInitials(name = "") {
  return name.split(/\s+/).filter(Boolean).slice(-2).map((part) => part[0]).join("").toUpperCase() || "UIT";
}

export function WorkspaceShell({ role, route, navigate, children, title, description, actions, back, user, onLogout }) {
  const { unreadCount } = useNotifications();
  const { fallbackIdentity, navigation, notificationRoute } = getWorkspaceConfig(role);
  const [quickQuery, setQuickQuery] = useState("");
  const [quickMessage, setQuickMessage] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  const quickListId = useId();
  const contentRef = useRef(null);
  const navigationRef = useRef(null);
  const identity = {
    ...fallbackIdentity,
    name: user?.displayName || fallbackIdentity.name,
    meta: user?.organization || user?.email || fallbackIdentity.meta,
    initials: userInitials(user?.displayName || fallbackIdentity.name),
  };
  // These overviews render their own heading.
  const hasOwnHeader = (role === "student" && route === "dashboard") || ["company-dashboard", "admin-dashboard"].includes(route);
  const moreItems = navigation.filter((item) => !item.shortLabel);

  useEffect(() => {
    setMoreOpen(false);
    setQuickMessage("");
    contentRef.current?.focus({ preventScroll: true });
    const scrollFrame = window.requestAnimationFrame(() => {
      if (!window.matchMedia("(max-width: 900px)").matches) return;
      const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      navigationRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({
        behavior: prefersReducedMotion ? "auto" : "smooth",
        block: "nearest",
        inline: "center",
      });
    });
    return () => window.cancelAnimationFrame(scrollFrame);
  }, [route]);

  useEffect(() => {
    if (!moreOpen) return undefined;
    const closeOnEscape = (event) => { if (event.key === "Escape") setMoreOpen(false); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [moreOpen]);

  const submitQuickNavigation = (event) => {
    event.preventDefault();
    const target = findQuickNavigationTarget(role, quickQuery);
    if (!target) {
      setQuickMessage("Không tìm thấy màn hình phù hợp.");
      return;
    }
    setQuickQuery("");
    setQuickMessage("");
    navigate(target.key);
  };

  return (
    <div className={`workspace-shell role-${role} route-${route} new-shell`}>
      <a className="skip-link" href="#workspace-content">Bỏ qua điều hướng</a>
      <aside className="workspace-sidebar">
        <Brand label={identity.label} />
        <nav ref={navigationRef} aria-label={`Điều hướng ${identity.label.toLocaleLowerCase("vi-VN")}`}>{navigation.map(({ key, label, shortLabel, group, Icon, count }, index) => { const displayCount = key === notificationRoute ? unreadCount : count; return <Fragment key={key}>{group && group !== navigation[index - 1]?.group && <span className="nav-group">{group}</span>}<button aria-current={route === key ? "page" : undefined} className={`${route === key ? "active" : ""}${!shortLabel ? " nav-secondary" : ""}`.trim()} aria-label={shortLabel && shortLabel !== label ? label : undefined} onClick={() => navigate(key)}><Icon size={20} /><span className={shortLabel && shortLabel !== label ? "nav-full" : undefined}>{label}</span>{shortLabel && shortLabel !== label && <span className="nav-short">{shortLabel}</span>}{displayCount ? <i>{displayCount > 99 ? "99+" : displayCount}</i> : null}</button></Fragment>; })}
          <button type="button" className={`nav-more${moreItems.some(({ key }) => key === route) ? " active" : ""}`} aria-expanded={moreOpen} onClick={() => setMoreOpen((open) => !open)}><List size={20} /><span>Thêm</span></button>
        </nav>
        {moreOpen && <div className="workspace-more" role="group" aria-label="Mục khác">
          {moreItems.map(({ key, label, Icon }) => <button type="button" key={key} aria-current={route === key ? "page" : undefined} onClick={() => { setMoreOpen(false); navigate(key); }}><Icon size={20} />{label}{key === notificationRoute && unreadCount > 0 && <i>{unreadCount > 99 ? "99+" : unreadCount}</i>}</button>)}
          <button type="button" onClick={onLogout}><SignOut size={20} />Đăng xuất</button>
        </div>}
        <div className="workspace-identity"><span>{identity.initials}</span><div><strong>{identity.name}</strong><small>{identity.meta}</small></div><button aria-label="Đăng xuất" onClick={onLogout}><SignOut size={19} /></button></div>
      </aside>
      <main className="workspace-main" id="workspace-content" ref={contentRef} tabIndex="-1">
        <header className="workspace-topbar">
          <Brand label={identity.label} />
          <div className="workspace-top-actions">
            <form className="workspace-quick-nav" onSubmit={submitQuickNavigation}>
              <MagnifyingGlass size={18} />
              <input aria-label="Đi nhanh đến màn hình" list={quickListId} value={quickQuery} onChange={(event) => setQuickQuery(event.target.value)} placeholder="Đi đến màn hình..." />
              <datalist id={quickListId}>{navigation.map(({ key, label }) => <option key={key} value={label} />)}</datalist>
              <button type="submit" aria-label="Mở màn hình đã nhập"><ArrowRight size={16} /></button>
            </form>
            <HelpAssistant role={role} />
            <button className="icon-button notification-bell" aria-label={`Thông báo${unreadCount ? `, ${unreadCount} chưa đọc` : ""}`} onClick={() => navigate(notificationRoute)}><Bell size={20} />{unreadCount > 0 && <span>{unreadCount > 99 ? "99+" : unreadCount}</span>}</button>
          </div>
          {quickMessage && <p className="workspace-quick-message" role="status">{quickMessage}</p>}
        </header>
        {!hasOwnHeader && <section className="workspace-page-header"><div>{back && <button type="button" className="link-button page-back" onClick={back.onClick}><ArrowLeft size={18} />{back.label}</button>}<h1>{title}</h1>{description && <p>{description}</p>}</div>{actions && <div className="page-actions">{actions}</div>}</section>}
        <div className="workspace-page">{children}</div>
      </main>
    </div>
  );
}

export function MetricCard({ label, value, helper, Icon, tone = "blue" }) {
  return <article className={`metric-card ${tone}`}><span className="metric-icon"><Icon size={22} weight="duotone" /></span><div><small>{label}</small><strong>{value}</strong><p>{helper}</p></div></article>;
}

export function Status({ children, tone = "neutral" }) {
  return <span className={`portal-status ${tone}`}>{children}</span>;
}

export function Panel({ title, action, children, className = "" }) {
  return <section className={`portal-panel ${className}`}><header><h2>{title}</h2>{action}</header>{children}</section>;
}

export function EmptyHint({ icon: Icon = Info, title, text }) {
  return <div className="empty-hint"><Icon size={30} /><strong>{title}</strong><p>{text}</p></div>;
}
