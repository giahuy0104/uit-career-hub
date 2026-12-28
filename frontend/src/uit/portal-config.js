import {
  Bell,
  Briefcase,
  Buildings,
  ChartBar,
  ClipboardText,
  FileMagnifyingGlass,
  GraduationCap,
  House,
  Sparkle,
  Tag,
  UserCheck,
} from "@phosphor-icons/react";

export const adminPortalConfig = {
  fallbackIdentity: {
    label: "Bộ phận UIT",
    name: "Trần Hoàng Anh",
    meta: "Phòng Quan hệ Doanh nghiệp",
  },
  notificationRoute: "admin-notifications",
  // Items with a shortLabel sit in the phone tab bar; the rest open from "Thêm".
  navigation: [
    { key: "admin-dashboard", label: "Tổng quan", shortLabel: "Tổng quan", Icon: House },
    { key: "admin-applications", label: "Duyệt hồ sơ sinh viên", shortLabel: "Hồ sơ", group: "Cần xử lý", Icon: UserCheck },
    { key: "admin-jobs", label: "Duyệt tin tuyển dụng", shortLabel: "Duyệt tin", group: "Cần xử lý", Icon: Briefcase },
    { key: "admin-documents", label: "Xác minh tài liệu", group: "Cần xử lý", Icon: FileMagnifyingGlass },
    { key: "admin-placements", label: "Kết quả tuyển dụng", group: "Cần xử lý", Icon: GraduationCap },
    { key: "admin-internships", label: "Quản lý thực tập", shortLabel: "Thực tập", group: "Cần xử lý", Icon: ClipboardText },
    { key: "admin-companies", label: "Doanh nghiệp đối tác", group: "Quản lý", Icon: Buildings },
    { key: "admin-taxonomy", label: "Danh mục & kỹ năng", group: "Quản lý", Icon: Tag },
    { key: "admin-reports", label: "Báo cáo tuyển dụng", group: "Quản lý", Icon: ChartBar },
    { key: "admin-ai", label: "Trợ lý AI", group: "Quản lý", Icon: Sparkle },
    { key: "admin-notifications", label: "Thông báo", group: "Quản lý", Icon: Bell },
  ],
};
