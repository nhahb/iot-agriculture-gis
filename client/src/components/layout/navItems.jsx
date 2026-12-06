import { Home, Cpu, Bell, UserCog } from "lucide-react";

export const navItems = [
  {
    title: "Bản đồ nông trại",
    url: "/dashboard",
    icon: Home,
  },
  {
    title: "Thiết bị IoT",
    url: "/user/devices",
    icon: Cpu,
  },
  {
    title: "Thông báo",
    url: "/user/notifications",
    icon: Bell,
  },
  {
    title: "Tài khoản & Cài đặt",
    url: "/user/account",
    icon: UserCog,
  },
];
