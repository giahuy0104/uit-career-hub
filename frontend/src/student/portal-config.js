import {
  Bell,
  Briefcase,
  Buildings,
  CalendarBlank,
  ClipboardText,
  FileText,
  House,
  User,
} from "@phosphor-icons/react";

export const studentPortalConfig = {
  fallbackIdentity: {
    label: "Sinh viên",
    name: "Nguyễn Minh Khoa",
    meta: "MSSV 20521067 · K24",
  },
  notificationRoute: "notifications",
  // Items with a shortLabel sit in the phone tab bar; the rest open from "Thêm".
  navigation: [
    { key: "dashboard", label: "Tổng quan", shortLabel: "Tổng quan", Icon: House },
    { key: "jobs", label: "Việc làm", shortLabel: "Việc làm", Icon: Briefcase },
    { key: "companies", label: "Doanh nghiệp", Icon: Buildings },
    { key: "applications", label: "Đơn ứng tuyển", shortLabel: "Đơn", Icon: FileText },
    { key: "internships", label: "Quá trình thực tập", shortLabel: "Thực tập", Icon: ClipboardText },
    { key: "profile", label: "Hồ sơ & CV", Icon: User },
    { key: "interviews", label: "Lịch phỏng vấn", Icon: CalendarBlank },
    { key: "notifications", label: "Thông báo", Icon: Bell },
  ],
};
