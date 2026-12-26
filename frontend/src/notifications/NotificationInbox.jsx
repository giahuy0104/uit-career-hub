import {
  ArrowRight,
  Bell,
  Briefcase,
  CalendarCheck,
  CheckCircle,
  CircleNotch,
  FileText,
  ShieldCheck,
  Warning,
} from "@phosphor-icons/react";

import { needsAttention } from "./notification-view.js";
import { useNotificationInbox } from "./use-notification-inbox.js";

const dateFormatter = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "medium",
  timeStyle: "short",
});

function notificationTone(type = "") {
  if (needsAttention(type)) return "warning";
  if (/APPROVED|FORWARDED|ACCEPTED|HIRED|CONFIRMED|PASS/.test(type)) return "success";
  if (/INTERVIEW/.test(type)) return "calendar";
  if (/JOB/.test(type)) return "job";
  if (/APPLICATION|OFFER|PLACEMENT/.test(type)) return "application";
  return "info";
}

function NoticeIcon({ type }) {
  const tone = notificationTone(type);
  if (tone === "warning") return <Warning />;
  if (tone === "success") return <CheckCircle />;
  if (tone === "calendar") return <CalendarCheck />;
  if (tone === "job") return <Briefcase />;
  if (tone === "application") return <FileText />;
  return <ShieldCheck />;
}

export function NotificationInbox({ role, onOpen }) {
  const { items, meta, page, setPage, unreadOnly, showUnreadOnly, unreadCount, loading, busy, error, load, openNotification, markAllRead } = useNotificationInbox(role, onOpen);

  return (
    <section className="portal-panel notification-inbox">
      <header className="notification-inbox-header">
        <div><h2>Hộp thông báo</h2><small>{meta.totalItems} thông báo trong bộ lọc hiện tại</small></div>
        <button className="link-button" disabled={busy || unreadCount === 0} onClick={() => void markAllRead()}>
          {busy ? <CircleNotch className="spin" /> : <CheckCircle />}Đánh dấu tất cả đã đọc
        </button>
      </header>
      <div className="notification-filters" role="group" aria-label="Lọc thông báo">
        <button className={!unreadOnly ? "active" : ""} onClick={() => showUnreadOnly(false)}>Tất cả</button>
        <button className={unreadOnly ? "active" : ""} onClick={() => showUnreadOnly(true)}>Chưa đọc</button>
        <button className="refresh" onClick={() => void load()}>Làm mới</button>
      </div>
      {error && <p className="notification-error"><Warning />{error}</p>}
      {loading ? (
        <div className="portal-loading" role="status"><CircleNotch className="spin" />Đang tải thông báo...</div>
      ) : !items.length ? (
        <div className="notification-empty"><Bell size={34} /><strong>Không có thông báo</strong><p>Các cập nhật mới của quy trình sẽ xuất hiện tại đây.</p></div>
      ) : (
        <div className="notification-list live-notifications">
          {items.map((notification) => {
            const tone = notificationTone(notification.type);
            return <button key={notification.id} className={notification.readAt ? "read" : ""} onClick={() => void openNotification(notification)}>
              <span className={`notice-symbol ${tone}`}><NoticeIcon type={notification.type} /></span>
              <div><strong>{notification.title}</strong><p>{notification.body}</p><small>{dateFormatter.format(new Date(notification.createdAt))}</small></div>
              {!notification.readAt && <i aria-label="Chưa đọc" />}
              <ArrowRight className="notice-arrow" />
            </button>;
          })}
        </div>
      )}
      {meta.totalPages > 1 && <footer className="notification-pagination"><button disabled={page <= 1 || loading} onClick={() => setPage((current) => current - 1)}>Trước</button><span>Trang {page}/{meta.totalPages}</span><button disabled={page >= meta.totalPages || loading} onClick={() => setPage((current) => current + 1)}>Sau</button></footer>}
    </section>
  );
}
