import { useCallback, useEffect, useRef, useState } from "react";

import { useAuth } from "../auth/AuthContext.jsx";
import { useNotifications } from "./NotificationContext.jsx";
import { notificationRoute } from "./notification-view.js";

/** Loading, filtering and read state of the inbox; each role draws its own list. */
export function useNotificationInbox(role, onOpen) {
  const { authorizedRequest } = useAuth();
  const { unreadCount, notificationRevision, markOneReadLocally, markAllReadLocally, refreshUnreadCount } = useNotifications();
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, totalItems: 0 });
  const [page, setPage] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const latestLoad = useRef(0);

  const load = useCallback(async () => {
    const request = ++latestLoad.current; // a slower, older answer must not replace a newer one
    setLoading(true);
    setError("");
    try {
      const response = await authorizedRequest(`/notifications?page=${page}&pageSize=20&unreadOnly=${unreadOnly}`);
      if (request !== latestLoad.current) return;
      setItems(response.data);
      setMeta(response.meta);
    } catch (requestError) {
      if (request === latestLoad.current) setError(requestError.message);
    } finally {
      if (request === latestLoad.current) setLoading(false);
    }
  }, [authorizedRequest, page, unreadOnly]);

  useEffect(() => {
    void load();
  }, [load, notificationRevision]);

  const showUnreadOnly = (value) => {
    if (value === unreadOnly) return;
    setItems([]);
    setLoading(true);
    setPage(1);
    setUnreadOnly(value);
  };

  const openNotification = async (notification) => {
    setError("");
    if (!notification.readAt) {
      try {
        await authorizedRequest(`/notifications/${notification.id}/read`, { method: "POST" });
        setItems((current) => unreadOnly
          ? current.filter((item) => item.id !== notification.id)
          : current.map((item) => item.id === notification.id ? { ...item, readAt: new Date().toISOString() } : item));
        if (unreadOnly) setMeta((current) => ({ ...current, totalItems: Math.max(0, current.totalItems - 1) }));
        markOneReadLocally();
      } catch (requestError) {
        setError(requestError.message);
        return;
      }
    }
    onOpen?.(notification, notificationRoute(role, notification));
  };

  const markAllRead = async () => {
    setBusy(true);
    setError("");
    try {
      await authorizedRequest("/notifications/read-all", { method: "POST" });
      setItems((current) => current.map((item) => ({ ...item, readAt: item.readAt || new Date().toISOString() })));
      markAllReadLocally();
      if (unreadOnly) await load();
    } catch (requestError) {
      setError(requestError.message);
      await refreshUnreadCount();
    } finally {
      setBusy(false);
    }
  };

  return { items, meta, page, setPage, unreadOnly, showUnreadOnly, unreadCount, loading, busy, error, load, openNotification, markAllRead };
}
