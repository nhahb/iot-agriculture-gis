import {
  Map,
  Cpu,
  CalendarClock,
  Bell,
  BarChart3,
  UserCog,
} from "lucide-react";

export const navItems = [
  {
    title: "Bản đồ nông trại",
    url: "/dashboard",
    icon: Map,
  },
  {
    title: "Thiết bị IoT",
    url: "/user/devices",
    icon: Cpu,
  },
  {
    title: "Tự động hóa & Lịch tưới",
    url: "/user/automation",
    icon: CalendarClock,
  },
  {
    title: "Cảnh báo & Sự kiện",
    url: "/user/notifications",
    icon: Bell,
  },
  {
    title: "Báo cáo & Thống kê",
    url: "/user/reports",
    icon: BarChart3,
  },
  {
    title: "Tài khoản & Cài đặt",
    url: "/user/account",
    icon: UserCog,
  },
];
