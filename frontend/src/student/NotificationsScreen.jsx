import { ArrowRight, Briefcase, CalendarBlank, Check, CircleNotch, ClipboardText, FileText, ShieldCheck, Warning } from "@phosphor-icons/react";

import { groupByDay, noticeIcon } from "../notifications/notification-view.js";
import { useNotificationInbox } from "../notifications/use-notification-inbox.js";
import { formatDate } from "./labels.js";
import "./jobs.css";
import "./notifications.css";

const icons = { attention: Warning, interview: CalendarBlank, job: Briefcase, document: ShieldCheck, internship: ClipboardText, application: FileText };
const timeFormatter = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

function NotificationRow({ notification, withDate, onOpen }) {
  const icon = noticeIcon(notification);
  const Icon = icons[icon];
  const time = timeFormatter.format(new Date(notification.createdAt));
  return <li><button type="button" className={`notice ${notification.readAt ? "" : "unread"}`} onClick={onOpen}>
    <span className={`notice__icon ${icon === "attention" ? "attention" : ""}`} aria-hidden="true"><Icon size={22} /></span>
    <span className="notice__main"><strong>{notification.title}</strong><span>{notification.body}</span><time dateTime={notification.createdAt}>{withDate ? `${time}, ${formatDate(notification.createdAt)}` : time}</time></span>
    {!notification.readAt && <span className="notice__new">Mới</span>}
    <ArrowRight className="notice__arrow" size={18} />
  </button></li>;
}

const senders = { student: "UIT hoặc doanh nghiệp", company: "UIT hoặc sinh viên", admin: "sinh viên hoặc doanh nghiệp" };

/** The inbox of all three roles; `role` decides where a notification leads. */
export function NotificationsScreen({ role, navigate }) {
  const { items, meta, page, setPage, unreadOnly, showUnreadOnly, unreadCount, loading, busy, error, load, openNotification, markAllRead } =
    useNotificationInbox(role, (notification, destination) => navigate(destination, { notification }));

  return <div className="jobs-screen notices">
    <div className="notices__bar">
      <div role="group" aria-label="Lọc thông báo">
        <button type="button" className="secondary-button" aria-pressed={!unreadOnly} onClick={() => showUnreadOnly(false)}>Tất cả</button>
        <button type="button" className="secondary-button" aria-pressed={unreadOnly} onClick={() => showUnreadOnly(true)}>Chưa đọc{unreadCount > 0 && ` (${unreadCount})`}</button>
      </div>
      {unreadCount > 0 && <button type="button" className="secondary-button" disabled={busy} onClick={() => void markAllRead()}>{busy ? <CircleNotch className="spin" size={18} /> : <Check size={18} />}Đánh dấu đã đọc hết</button>}
    </div>
    {error && <div className="portal-error" role="alert"><Warning size={21} /><span>{error}</span><button type="button" className="secondary-button" onClick={() => void load()}>Thử lại</button></div>}
    {items.length > 0
      ? groupByDay(items).map(([label, entries]) => <section key={label} className="jobs-card" aria-label={label}>
        <h2>{label}</h2>
        <ul>{entries.map((notification) => <NotificationRow key={notification.id} notification={notification} withDate={label === "Trước đó"} onOpen={() => void openNotification(notification)} />)}</ul>
      </section>)
      : loading
        ? <div className="portal-loading" role="status"><CircleNotch className="spin" size={22} />Đang tải thông báo...</div>
        : !error && <div className="jobs-card empty-state"><strong>{unreadOnly ? "Bạn đã đọc hết thông báo" : "Bạn chưa có thông báo"}</strong><span>Có cập nhật mới từ {senders[role]} thì sẽ hiện ở đây.</span>{unreadOnly && <button type="button" className="secondary-button" onClick={() => showUnreadOnly(false)}>Xem tất cả</button>}</div>}
    {meta.totalPages > 1 && <nav className="notices__pages" aria-label="Trang thông báo">
      <button type="button" className="secondary-button" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)}>Mới hơn</button>
      <span>Trang {page}/{meta.totalPages}</span>
      <button type="button" className="secondary-button" disabled={page >= meta.totalPages || loading} onClick={() => setPage(page + 1)}>Cũ hơn</button>
    </nav>}
  </div>;
}
