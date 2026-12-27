import { useEffect, useId, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Info,
  List,
  MagnifyingGlass,
  SealCheck,
  SignOut,
} from "@phosphor-icons/react";

import { useNotifications } from "../notifications/NotificationContext.jsx";
import { findQuickNavigationTarget, getWorkspaceConfig } from "./workspace-config.js";
import { HelpAssistant } from "./HelpAssistant.jsx";

function Brand({ inverse = false, label }) {
  if (label) return <div className="portal-brand"><span>UIT</span><div><strong>Career Hub</strong><small>{label}</small></div></div>;
  return <div className={`portal-brand ${inverse ? "inverse" : ""}`}><span><SealCheck size={27} weight="duotone" /></span><div><strong>UIT Career Hub</strong><small>Kết nối tri thức · Dẫn lối sự nghiệp</small></div></div>;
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
  const [accountOpen, setAccountOpen] = useState(false);
  const quickListId = useId();
  const accountMenuId = useId();
  const accountButtonRef = useRef(null);
  const contentRef = useRef(null);
  const navigationRef = useRef(null);
  const identity = {
    ...fallbackIdentity,
    name: user?.displayName || fallbackIdentity.name,
    meta: user?.organization || user?.email || fallbackIdentity.meta,
    initials: userInitials(user?.displayName || fallbackIdentity.name),
  };
  // The redesigned frame; the UIT portal follows once its screens are approved.
  const redesigned = role !== "admin";
  // These overviews render their own heading.
  const hasOwnHeader = (role === "student" && route === "dashboard") || (role === "company" && route === "company-dashboard");
  const moreItems = redesigned ? navigation.filter((item) => !item.shortLabel) : [];

  useEffect(() => {
    setAccountOpen(false);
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
    if (!accountOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key !== "Escape") return;
      setAccountOpen(false);
      accountButtonRef.current?.focus();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [accountOpen]);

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
    <div className={`workspace-shell role-${role} route-${route}${redesigned ? " new-shell" : ""}`}>
      <a className="skip-link" href="#workspace-content">Bỏ qua điều hướng</a>
      <aside className="workspace-sidebar">
        <Brand inverse={!redesigned} label={redesigned ? identity.label : undefined} />
        {!redesigned && <div className="workspace-role"><small>KHÔNG GIAN LÀM VIỆC</small><strong>{identity.label}</strong></div>}
        <nav ref={navigationRef} aria-label={`Điều hướng ${identity.label.toLocaleLowerCase("vi-VN")}`}>{navigation.map(({ key, label, shortLabel, Icon, count }) => { const displayCount = key === notificationRoute ? unreadCount : count; return <button key={key} aria-current={route === key ? "page" : undefined} className={`${route === key ? "active" : ""}${redesigned && !shortLabel ? " nav-secondary" : ""}`.trim()} aria-label={shortLabel && shortLabel !== label ? label : undefined} onClick={() => navigate(key)}><Icon size={20} /><span className={shortLabel && shortLabel !== label ? "nav-full" : undefined}>{label}</span>{shortLabel && shortLabel !== label && <span className="nav-short">{shortLabel}</span>}{displayCount ? <i>{displayCount > 99 ? "99+" : displayCount}</i> : null}</button>; })}
          {redesigned && <button type="button" className={`nav-more${moreItems.some(({ key }) => key === route) ? " active" : ""}`} aria-expanded={moreOpen} onClick={() => setMoreOpen((open) => !open)}><List size={20} /><span>Thêm</span></button>}
        </nav>
        {redesigned && moreOpen && <div className="workspace-more" role="group" aria-label="Mục khác">
          {moreItems.map(({ key, label, Icon }) => <button type="button" key={key} aria-current={route === key ? "page" : undefined} onClick={() => { setMoreOpen(false); navigate(key); }}><Icon size={20} />{label}{key === notificationRoute && unreadCount > 0 && <i>{unreadCount > 99 ? "99+" : unreadCount}</i>}</button>)}
          <button type="button" onClick={onLogout}><SignOut size={20} />Đăng xuất</button>
        </div>}
        <div className="workspace-identity"><span>{identity.initials}</span><div><strong>{identity.name}</strong><small>{identity.meta}</small></div><button aria-label="Đăng xuất" onClick={onLogout}><SignOut size={19} /></button></div>
      </aside>
      <main className="workspace-main" id="workspace-content" ref={contentRef} tabIndex="-1">
        <header className="workspace-topbar">
          {redesigned
            ? <Brand label={identity.label} />
            : <div aria-label="Đường dẫn hiện tại"><span>UIT Career Hub</span><ArrowRight size={13} /><strong>{title}</strong></div>}
          <div className="workspace-top-actions">
            <form className="workspace-quick-nav" onSubmit={submitQuickNavigation}>
              <MagnifyingGlass size={18} />
              <input aria-label="Đi nhanh đến màn hình" list={quickListId} value={quickQuery} onChange={(event) => setQuickQuery(event.target.value)} placeholder="Đi đến màn hình..." />
              <datalist id={quickListId}>{navigation.map(({ key, label }) => <option key={key} value={label} />)}</datalist>
              <button type="submit" aria-label="Mở màn hình đã nhập"><ArrowRight size={16} /></button>
            </form>
            <HelpAssistant role={role} />
            <button className="icon-button notification-bell" aria-label={`Thông báo${unreadCount ? `, ${unreadCount} chưa đọc` : ""}`} onClick={() => navigate(notificationRoute)}><Bell size={20} />{unreadCount > 0 && <span>{unreadCount > 99 ? "99+" : unreadCount}</span>}</button>
            {!redesigned && <div className="workspace-account">
              <button ref={accountButtonRef} className="workspace-avatar" aria-label="Mở menu tài khoản" aria-expanded={accountOpen} aria-controls={accountMenuId} onClick={() => setAccountOpen((open) => !open)}>{identity.initials}</button>
              {accountOpen && <div className="workspace-account-menu" id={accountMenuId} role="menu"><strong>{identity.name}</strong><small>{user?.email || identity.meta}</small><button role="menuitem" onClick={onLogout}><SignOut size={16} />Đăng xuất</button></div>}
            </div>}
          </div>
          {quickMessage && <p className="workspace-quick-message" role="status">{quickMessage}</p>}
        </header>
        {!hasOwnHeader && <section className="workspace-page-header"><div>{!redesigned && <p className="eyebrow">{identity.label.toUpperCase()}</p>}{back && <button type="button" className="link-button page-back" onClick={back.onClick}><ArrowLeft size={18} />{back.label}</button>}<h1>{title}</h1>{description && <p>{description}</p>}</div>{actions && <div className="page-actions">{actions}</div>}</section>}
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
